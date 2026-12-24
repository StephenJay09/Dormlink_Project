import { Router } from 'express';
import { z } from 'zod';
import { db, normalizeRow, normalizeRows } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { createNotification, isValidDateStr, logActivity } from '../utils.js';

const router = Router();

// ==================== VISITORS (FR-43, FR-44, BR-11) ====================

// FR-44: View visitor log filtered by date
router.get('/visitors', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const { date } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (date && typeof date === 'string' && date.trim()) {
    conditions.push('v.visit_date = ?');
    params.push(date.trim());
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const visitors = normalizeRows(
    db
      .prepare(
        `SELECT v.*,
                u.full_name AS resident_name, u.student_id_number,
                r.building, r.room_number,
                rec.full_name AS recorded_by_name
         FROM visitors v
         JOIN users u ON u.id = v.resident_id
         LEFT JOIN rooms r ON r.id = v.room_id
         JOIN users rec ON rec.id = v.recorded_by
         ${where}
         ORDER BY v.visit_date DESC, v.time_in DESC, v.id DESC`
      )
      .all(...params) as any[]
  );

  res.json({ visitors });
});

// FR-43 & BR-11: Record visitor entry (ONLY for a resident who is currently checked in!)
router.post('/visitors', requireAuth, requireRole('manager'), (req, res) => {
  const schema = z.object({
    visitor_name: z.string().trim().min(2, "Visitor's name is required"),
    resident_id: z.coerce.number().int().positive('Select the resident being visited'),
    visit_date: z.string().refine(isValidDateStr, 'Valid date (YYYY-MM-DD) is required'),
    time_in: z.string().trim().min(3, 'Time in is required'),
    time_out: z.string().trim().optional(),
    purpose: z.string().trim().optional(),
    contact_number: z.string().trim().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid visitor data.' });
    return;
  }

  // BR-11: Verify resident is CURRENTLY checked in
  const activeOcc = normalizeRow(
    db
      .prepare(
        `SELECT o.id, o.room_id, u.full_name
         FROM occupancies o
         JOIN users u ON u.id = o.student_id
         WHERE o.student_id = ? AND o.status = 'Checked In'
         LIMIT 1`
      )
      .get(parsed.data.resident_id) as any
  );

  if (!activeOcc) {
    res.status(400).json({
      error: 'A visitor entry can only be recorded for a resident who is currently checked in (BR-11).',
    });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO visitors (visitor_name, purpose, contact_number, resident_id, room_id, visit_date, time_in, time_out, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      parsed.data.visitor_name,
      parsed.data.purpose || null,
      parsed.data.contact_number || null,
      parsed.data.resident_id,
      activeOcc.room_id,
      parsed.data.visit_date,
      parsed.data.time_in,
      parsed.data.time_out || null,
      req.user!.id
    );

  const id = Number(result.lastInsertRowid);
  logActivity({
    user: req.user,
    action: 'LOG_VISITOR',
    entityType: 'visitor',
    entityId: id,
    details: `Logged visitor "${parsed.data.visitor_name}" visiting ${activeOcc.full_name} (${parsed.data.visit_date} ${parsed.data.time_in}).`,
  });

  res.status(201).json({ message: 'Visitor entry recorded.', id });
});

// Record visitor time-out
router.patch('/visitors/:id/timeout', requireAuth, requireRole('manager'), (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({ time_out: z.string().trim().min(3, 'Time out is required') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid time out.' });
    return;
  }

  const existing = db.prepare(`SELECT id, visitor_name FROM visitors WHERE id = ?`).get(id) as
    | { id: number; visitor_name: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Visitor record not found.' });
    return;
  }

  db.prepare(`UPDATE visitors SET time_out = ? WHERE id = ?`).run(parsed.data.time_out, id);
  logActivity({
    user: req.user,
    action: 'VISITOR_TIME_OUT',
    entityType: 'visitor',
    entityId: id,
    details: `Recorded time out (${parsed.data.time_out}) for visitor "${existing.visitor_name}".`,
  });

  res.json({ message: 'Visitor time out recorded.' });
});

// ==================== ANNOUNCEMENTS (FR-45, FR-46) ====================

// FR-46: View posted announcements (all logged-in users; primarily Student & Manager)
router.get('/announcements', requireAuth, (_req, res) => {
  const announcements = normalizeRows(
    db
      .prepare(
        `SELECT a.*, u.full_name AS posted_by_name, u.role AS posted_by_role
         FROM announcements a
         JOIN users u ON u.id = a.posted_by
         ORDER BY a.is_pinned DESC, a.id DESC`
      )
      .all() as any[]
  );
  res.json({ announcements });
});

// FR-45: Dorm Manager posts an announcement with title and message
router.post('/announcements', requireAuth, requireRole('manager'), (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(3, 'Title is required'),
    message: z.string().trim().min(5, 'Message is required'),
    category: z.enum(['General', 'Maintenance', 'Billing', 'Policy', 'Event']).optional(),
    is_pinned: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid announcement.' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO announcements (title, message, category, is_pinned, posted_by)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(
      parsed.data.title,
      parsed.data.message,
      parsed.data.category ?? 'General',
      parsed.data.is_pinned ? 1 : 0,
      req.user!.id
    );

  const id = Number(result.lastInsertRowid);
  logActivity({
    user: req.user,
    action: 'POST_ANNOUNCEMENT',
    entityType: 'announcement',
    entityId: id,
    details: `Posted announcement: "${parsed.data.title}".`,
  });

  res.status(201).json({ message: 'Announcement posted successfully.', id });
});

// Delete announcement (manager convenience)
router.delete('/announcements/:id', requireAuth, requireRole('manager'), (req, res) => {
  const id = Number(req.params.id);
  db.prepare(`DELETE FROM announcements WHERE id = ?`).run(id);
  logActivity({
    user: req.user,
    action: 'DELETE_ANNOUNCEMENT',
    entityType: 'announcement',
    entityId: id,
    details: `Removed announcement #${id}.`,
  });
  res.json({ message: 'Announcement deleted.' });
});

// ==================== RULE VIOLATIONS (FR-47 - Could) ====================

router.get('/violations', requireAuth, requireRole('admin', 'manager', 'student'), (req, res) => {
  const conditions: string[] = [];
  const params: any[] = [];
  if (req.user!.role === 'student') {
    conditions.push('rv.resident_id = ?');
    params.push(req.user!.id);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const violations = normalizeRows(
    db
      .prepare(
        `SELECT rv.*,
                u.full_name AS resident_name, u.student_id_number,
                rec.full_name AS recorded_by_name
         FROM rule_violations rv
         JOIN users u ON u.id = rv.resident_id
         JOIN users rec ON rec.id = rv.recorded_by
         ${where}
         ORDER BY rv.violation_date DESC, rv.id DESC`
      )
      .all(...params) as any[]
  );

  res.json({ violations });
});

// FR-47: Dorm Manager records a dormitory rule violation of a resident with date and description
router.post('/violations', requireAuth, requireRole('manager'), (req, res) => {
  const schema = z.object({
    resident_id: z.coerce.number().int().positive('Select a resident'),
    violation_date: z.string().refine(isValidDateStr, 'Valid date (YYYY-MM-DD) is required'),
    category: z.string().trim().min(2).optional(),
    severity: z.enum(['Warning', 'Minor', 'Major']).optional(),
    description: z.string().trim().min(5, 'Description of the violation is required'),
    action_taken: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid violation data.' });
    return;
  }

  const resident = db
    .prepare(`SELECT id, full_name FROM users WHERE id = ? AND role = 'student'`)
    .get(parsed.data.resident_id) as { id: number; full_name: string } | undefined;
  if (!resident) {
    res.status(404).json({ error: 'Resident not found.' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO rule_violations (resident_id, violation_date, category, severity, description, action_taken, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      resident.id,
      parsed.data.violation_date,
      parsed.data.category ?? 'General Conduct',
      parsed.data.severity ?? 'Warning',
      parsed.data.description,
      parsed.data.action_taken || null,
      req.user!.id
    );

  createNotification({
    userId: resident.id,
    title: 'Dormitory Rule Violation Notice',
    message: `A ${parsed.data.severity ?? 'Warning'} violation (${parsed.data.category ?? 'General Conduct'}) was recorded on ${parsed.data.violation_date}.`,
    type: 'warning',
    link: '/violations',
  });

  logActivity({
    user: req.user,
    action: 'RECORD_VIOLATION',
    entityType: 'violation',
    entityId: Number(result.lastInsertRowid),
    details: `Recorded ${parsed.data.severity ?? 'Warning'} violation for ${resident.full_name} on ${parsed.data.violation_date}.`,
  });

  res.status(201).json({ message: 'Rule violation recorded.' });
});

// ==================== NOTIFICATIONS (FR-24, FR-42) ====================

router.get('/notifications', requireAuth, (req, res) => {
  const notifications = normalizeRows(
    db
      .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30`)
      .all(req.user!.id) as any[]
  );
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  res.json({ notifications, unread_count: unreadCount });
});

router.patch('/notifications/:id/read', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(
    id,
    req.user!.id
  );
  res.json({ ok: true });
});

router.post('/notifications/read-all', requireAuth, (req, res) => {
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(req.user!.id);
  res.json({ ok: true });
});

export default router;

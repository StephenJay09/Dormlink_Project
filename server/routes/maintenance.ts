import path from 'node:path';
import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import { db, UPLOADS_DIR, normalizeRow, normalizeRows } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { createNotification, createUploader, logActivity } from '../utils.js';

const router = Router();
const uploadPhoto = createUploader('maintenance');

// FR-41 & Maintenance staff view: list maintenance requests scoped by role
router.get('/', requireAuth, requireRole('admin', 'manager', 'student', 'maintenance'), (req, res) => {
  const { status } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (req.user!.role === 'student') {
    conditions.push('m.student_id = ?');
    params.push(req.user!.id);
  } else if (req.user!.role === 'maintenance') {
    // Part B: Maintenance Staff only views requests assigned to them
    conditions.push('m.assigned_to = ?');
    params.push(req.user!.id);
  }

  if (status && typeof status === 'string' && status !== 'all') {
    conditions.push('m.status = ?');
    params.push(status);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const requests = normalizeRows(
    db
      .prepare(
        `SELECT m.*,
                u.full_name AS student_name, u.student_id_number,
                r.building, r.room_number,
                st.full_name AS assigned_to_name,
                ab.full_name AS assigned_by_name
         FROM maintenance_requests m
         JOIN users u ON u.id = m.student_id
         LEFT JOIN rooms r ON r.id = m.room_id
         LEFT JOIN users st ON st.id = m.assigned_to
         LEFT JOIN users ab ON ab.id = m.assigned_by
         ${where}
         ORDER BY
           CASE m.status WHEN 'Open' THEN 1 WHEN 'Assigned' THEN 2 WHEN 'In Progress' THEN 3 ELSE 4 END,
           m.id DESC`
      )
      .all(...params) as any[]
  );

  res.json({ requests });
});

// Secure download/preview for maintenance photo attachment
router.get('/files/:filename', requireAuth, (req, res) => {
  const safeName = path.basename(req.params.filename);
  const record = normalizeRow(
    db.prepare(`SELECT student_id, assigned_to FROM maintenance_requests WHERE photo_file = ?`).get(safeName) as any
  );
  if (!record) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  if (req.user!.role === 'student' && record.student_id !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }
  if (req.user!.role === 'maintenance' && record.assigned_to !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const filePath = path.join(UPLOADS_DIR, 'maintenance', safeName);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.sendFile(filePath);
});

// FR-38: Student submits a maintenance request with category, description, and optional photo
router.post(
  '/',
  requireAuth,
  requireRole('student'),
  (req, res, next) => {
    uploadPhoto.single('photo')(req, res, (err: any) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Photo upload failed.' });
        return;
      }
      next();
    });
  },
  (req, res) => {
    const schema = z.object({
      category: z.enum([
        'Electrical',
        'Plumbing',
        'Furniture',
        'Appliance',
        'Air Conditioning',
        'Internet/Wi-Fi',
        'Safety/Lock',
        'Other',
      ]),
      description: z.string().trim().min(5, 'Please provide a description (at least 5 characters).'),
      priority: z.enum(['Low', 'Normal', 'High', 'Urgent']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request.' });
      return;
    }

    // Automatically link student's active room if present
    const occ = db
      .prepare(
        `SELECT room_id FROM occupancies WHERE student_id = ? AND status IN ('Checked In', 'Assigned') ORDER BY id DESC LIMIT 1`
      )
      .get(req.user!.id) as { room_id: number } | undefined;

    const result = db
      .prepare(
        `INSERT INTO maintenance_requests (student_id, room_id, category, description, photo_file, photo_name, priority, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Open')`
      )
      .run(
        req.user!.id,
        occ?.room_id ?? null,
        parsed.data.category,
        parsed.data.description,
        req.file?.filename ?? null,
        req.file?.originalname ?? null,
        parsed.data.priority ?? 'Normal'
      );

    const id = Number(result.lastInsertRowid);
    logActivity({
      user: req.user,
      action: 'SUBMIT_MAINTENANCE_REQUEST',
      entityType: 'maintenance',
      entityId: id,
      details: `Submitted ${parsed.data.category} maintenance request #${id}.`,
    });

    res.status(201).json({
      message: 'Maintenance request submitted successfully.',
      id,
    });
  }
);

// FR-39: Dorm Manager assigns a maintenance request to a Maintenance Staff member
router.post('/:id/assign', requireAuth, requireRole('manager'), (req, res) => {
  const reqId = Number(req.params.id);
  const schema = z.object({
    staff_id: z.coerce.number().int().positive('Select a Maintenance Staff member'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid staff selection.' });
    return;
  }

  const request = normalizeRow(
    db.prepare(`SELECT * FROM maintenance_requests WHERE id = ?`).get(reqId) as any
  );
  if (!request) {
    res.status(404).json({ error: 'Maintenance request not found.' });
    return;
  }
  if (request.status === 'Completed') {
    res.status(400).json({ error: 'Cannot reassign a completed maintenance request.' });
    return;
  }

  const staff = normalizeRow(
    db
      .prepare(`SELECT id, full_name FROM users WHERE id = ? AND role = 'maintenance' AND status = 'active'`)
      .get(parsed.data.staff_id) as any
  );
  if (!staff) {
    res.status(404).json({ error: 'Selected Maintenance Staff member not found or inactive.' });
    return;
  }

  const nextStatus = request.status === 'In Progress' ? 'In Progress' : 'Assigned';
  db.prepare(
    `UPDATE maintenance_requests
     SET assigned_to = ?, assigned_by = ?, assigned_at = datetime('now'), status = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(staff.id, req.user!.id, nextStatus, reqId);

  createNotification({
    userId: staff.id,
    title: 'New Maintenance Assignment',
    message: `You have been assigned maintenance request #${reqId} (${request.category}).`,
    type: 'info',
    link: '/maintenance',
  });

  logActivity({
    user: req.user,
    action: 'ASSIGN_MAINTENANCE',
    entityType: 'maintenance',
    entityId: reqId,
    details: `Assigned maintenance request #${reqId} to ${staff.full_name}.`,
  });

  res.json({ message: `Maintenance request assigned to ${staff.full_name}.` });
});

// FR-40, FR-42, BR-10: ONLY assigned Maintenance Staff can update status to In Progress or Completed
router.patch('/:id/status', requireAuth, requireRole('maintenance'), (req, res) => {
  const reqId = Number(req.params.id);
  const schema = z.object({
    status: z.enum(['In Progress', 'Completed']),
    staff_notes: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Status must be In Progress or Completed.' });
    return;
  }

  const request = normalizeRow(
    db
      .prepare(
        `SELECT m.*, r.building, r.room_number
         FROM maintenance_requests m
         LEFT JOIN rooms r ON r.id = m.room_id
         WHERE m.id = ?`
      )
      .get(reqId) as any
  );
  if (!request) {
    res.status(404).json({ error: 'Maintenance request not found.' });
    return;
  }

  // BR-10: Only the Maintenance Staff member assigned to a request can mark it Completed (or In Progress)
  if (request.assigned_to !== req.user!.id) {
    res.status(403).json({
      error: 'Only the Maintenance Staff member assigned to this request can update or complete it (BR-10).',
    });
    return;
  }

  const completedAt = parsed.data.status === 'Completed' ? new Date().toISOString() : request.completed_at;
  db.prepare(
    `UPDATE maintenance_requests
     SET status = ?, staff_notes = COALESCE(?, staff_notes), completed_at = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(parsed.data.status, parsed.data.staff_notes || null, completedAt, reqId);

  // FR-42: Notify student when status changes to Completed
  if (parsed.data.status === 'Completed') {
    const roomLabel = request.building ? ` in ${request.building} - Room ${request.room_number}` : '';
    createNotification({
      userId: request.student_id,
      title: 'Maintenance Request Completed',
      message: `Your ${request.category} maintenance request (#${reqId})${roomLabel} has been marked Completed.${parsed.data.staff_notes ? ` Notes: ${parsed.data.staff_notes}` : ''}`,
      type: 'success',
      link: '/maintenance',
    });
  }

  logActivity({
    user: req.user,
    action: 'UPDATE_MAINTENANCE_STATUS',
    entityType: 'maintenance',
    entityId: reqId,
    details: `Marked maintenance request #${reqId} as "${parsed.data.status}".`,
  });

  res.json({ message: `Maintenance request updated to ${parsed.data.status}.` });
});

export default router;

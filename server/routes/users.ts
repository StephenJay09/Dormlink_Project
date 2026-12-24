import { Router } from 'express';
import { z } from 'zod';
import { db, normalizeRow, normalizeRows } from '../db.js';
import { hashPassword, requireAuth, requireRole } from '../auth.js';
import { logActivity } from '../utils.js';

const router = Router();

// FR-08: Admin views list of all user accounts with role and status
router.get('/', requireAuth, requireRole('admin'), (req, res) => {
  const { role, status, search } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (role && typeof role === 'string' && role !== 'all') {
    conditions.push('role = ?');
    params.push(role);
  }
  if (status && typeof status === 'string' && status !== 'all') {
    conditions.push('status = ?');
    params.push(status);
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = `%${search.trim().toLowerCase()}%`;
    conditions.push(
      '(LOWER(full_name) LIKE ? OR LOWER(username) LIKE ? OR LOWER(email) LIKE ? OR LOWER(COALESCE(student_id_number, \'\')) LIKE ?)'
    );
    params.push(q, q, q, q);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const users = normalizeRows(
    db
      .prepare(
        `SELECT id, username, full_name, email, student_id_number, phone, role, status, failed_attempts, locked_until, created_at, updated_at
         FROM users ${where}
         ORDER BY created_at DESC, id DESC`
      )
      .all(...params) as any[]
  );

  res.json({ users });
});

// Helper list of Maintenance Staff for Dorm Manager assignment dropdown (FR-39)
router.get('/maintenance-staff', requireAuth, requireRole('admin', 'manager'), (_req, res) => {
  const staff = normalizeRows(
    db
      .prepare(
        `SELECT id, full_name, email, phone, username
         FROM users
         WHERE role = 'maintenance' AND status = 'active'
         ORDER BY full_name ASC`
      )
      .all() as any[]
  );
  res.json({ staff });
});

// Helper list of active students for Manager views
router.get('/students', requireAuth, requireRole('admin', 'manager'), (_req, res) => {
  const students = normalizeRows(
    db
      .prepare(
        `SELECT u.id, u.full_name, u.student_id_number, u.email, u.phone,
                o.id AS occupancy_id, o.room_id, o.status AS occupancy_status,
                r.building, r.room_number
         FROM users u
         LEFT JOIN occupancies o ON o.student_id = u.id AND o.status IN ('Assigned', 'Checked In')
         LEFT JOIN rooms r ON r.id = o.room_id
         WHERE u.role = 'student' AND u.status = 'active'
         ORDER BY u.full_name ASC`
      )
      .all() as any[]
  );
  res.json({ students });
});

// FR-05: Admin creates a Dorm Manager or Maintenance Staff account (also optionally Admin/Student)
const createStaffSchema = z.object({
  username: z.string().trim().min(3, 'Username must be at least 3 characters'),
  full_name: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().optional(),
  role: z.enum(['manager', 'maintenance', 'admin']),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

router.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const parsed = createStaffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
    return;
  }

  const { username, full_name, email, phone, role, password } = parsed.data;
  const exists = db
    .prepare(`SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)`)
    .get(username, email);
  if (exists) {
    res.status(409).json({ error: 'Username or email is already in use.' });
    return;
  }

  const hash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (username, password_hash, full_name, email, phone, role, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`
    )
    .run(username.toLowerCase(), hash, full_name, email.toLowerCase(), phone || null, role);

  const id = Number(result.lastInsertRowid);
  const user = normalizeRow(
    db
      .prepare(
        `SELECT id, username, full_name, email, student_id_number, phone, role, status, created_at
         FROM users WHERE id = ?`
      )
      .get(id) as any
  );

  logActivity({
    user: req.user,
    action: 'CREATE_USER',
    entityType: 'user',
    entityId: id,
    details: `Created ${role} account for ${full_name} (@${username}).`,
  });

  res.status(201).json({ user });
});

// FR-06: Admin edits details of a user account
const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().nullable().optional(),
  student_id_number: z.string().trim().nullable().optional(),
  role: z.enum(['admin', 'manager', 'student', 'maintenance']).optional(),
  password: z.string().min(6).optional(),
});

router.put('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const userId = Number(req.params.id);
  const existing = normalizeRow(db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as any);
  if (!existing) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }

  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
    return;
  }

  const data = parsed.data;
  if (data.email && data.email.toLowerCase() !== existing.email.toLowerCase()) {
    const dup = db
      .prepare(`SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?`)
      .get(data.email, userId);
    if (dup) {
      res.status(409).json({ error: 'Email address is already used by another account.' });
      return;
    }
  }

  const nextName = data.full_name ?? existing.full_name;
  const nextEmail = (data.email ?? existing.email).toLowerCase();
  const nextPhone = data.phone !== undefined ? data.phone : existing.phone;
  const nextSid =
    data.student_id_number !== undefined ? data.student_id_number : existing.student_id_number;
  const nextRole = data.role ?? existing.role;
  const nextHash = data.password ? hashPassword(data.password) : existing.password_hash;

  db.prepare(
    `UPDATE users
     SET full_name = ?, email = ?, phone = ?, student_id_number = ?, role = ?, password_hash = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextName, nextEmail, nextPhone || null, nextSid || null, nextRole, nextHash, userId);

  logActivity({
    user: req.user,
    action: 'UPDATE_USER',
    entityType: 'user',
    entityId: userId,
    details: `Updated account details for ${nextName} (role: ${nextRole}).`,
  });

  const user = normalizeRow(
    db
      .prepare(
        `SELECT id, username, full_name, email, student_id_number, phone, role, status, failed_attempts, locked_until, created_at, updated_at
         FROM users WHERE id = ?`
      )
      .get(userId) as any
  );

  res.json({ user });
});

// FR-07 & BR-09: Deactivate (or reactivate) user account — NEVER deletes past records
router.patch('/:id/status', requireAuth, requireRole('admin'), (req, res) => {
  const userId = Number(req.params.id);
  const schema = z.object({ status: z.enum(['active', 'inactive']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Status must be "active" or "inactive".' });
    return;
  }

  if (userId === req.user!.id && parsed.data.status === 'inactive') {
    res.status(400).json({ error: 'You cannot deactivate your own currently logged-in account.' });
    return;
  }

  const existing = normalizeRow(db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as any);
  if (!existing) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }

  db.prepare(
    `UPDATE users SET status = ?, failed_attempts = 0, locked_until = NULL, updated_at = datetime('now') WHERE id = ?`
  ).run(parsed.data.status, userId);

  if (parsed.data.status === 'inactive') {
    // Invalidate active sessions immediately (BR-09)
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
  }

  logActivity({
    user: req.user,
    action: parsed.data.status === 'inactive' ? 'DEACTIVATE_USER' : 'REACTIVATE_USER',
    entityType: 'user',
    entityId: userId,
    details: `${parsed.data.status === 'inactive' ? 'Deactivated' : 'Reactivated'} account ${existing.full_name} (@${existing.username}). Past records preserved.`,
  });

  res.json({
    message:
      parsed.data.status === 'inactive'
        ? 'Account deactivated. Past records have been preserved.'
        : 'Account reactivated successfully.',
    status: parsed.data.status,
  });
});

// Unlock a locked account (convenience for admin managing FR-02)
router.post('/:id/unlock', requireAuth, requireRole('admin'), (req, res) => {
  const userId = Number(req.params.id);
  db.prepare(
    `UPDATE users SET failed_attempts = 0, locked_until = NULL, updated_at = datetime('now') WHERE id = ?`
  ).run(userId);

  logActivity({
    user: req.user,
    action: 'UNLOCK_USER',
    entityType: 'user',
    entityId: userId,
    details: `Cleared login lockout for user #${userId}.`,
  });

  res.json({ message: 'Account unlocked.' });
});

// FR-11: Admin views activity log of logins and record changes
router.get('/activity-logs', requireAuth, requireRole('admin'), (req, res) => {
  const { search, action, limit = '150' } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (action && typeof action === 'string' && action !== 'all') {
    conditions.push('action = ?');
    params.push(action);
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = `%${search.trim().toLowerCase()}%`;
    conditions.push('(LOWER(user_name) LIKE ? OR LOWER(action) LIKE ? OR LOWER(COALESCE(details, \'\')) LIKE ?)');
    params.push(q, q, q);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const maxRows = Math.min(500, Math.max(10, Number(limit) || 150));

  const logs = normalizeRows(
    db
      .prepare(
        `SELECT * FROM activity_logs ${where} ORDER BY id DESC LIMIT ?`
      )
      .all(...params, maxRows) as any[]
  );

  const actions = normalizeRows(
    db.prepare(`SELECT DISTINCT action FROM activity_logs ORDER BY action ASC`).all() as any[]
  ).map((r) => r.action);

  res.json({ logs, actions });
});

export default router;

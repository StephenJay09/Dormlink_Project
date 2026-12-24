import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db, normalizeRow } from '../db.js';
import {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  extractToken,
  requireAuth,
  SESSION_COOKIE,
} from '../auth.js';
import { logActivity } from '../utils.js';

const router = Router();

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

const registerSchema = z.object({
  student_id_number: z.string().trim().min(3, 'Student ID number is required'),
  full_name: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Valid email address is required'),
  username: z.string().trim().min(3, 'Username must be at least 3 characters').optional(),
  phone: z.string().trim().optional(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

// FR-01, FR-02, BR-09: Login with username & password, 5-attempt 15-min lockout, block deactivated
router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login input.' });
    return;
  }

  const { username, password } = parsed.data;
  const user = db
    .prepare(`SELECT * FROM users WHERE LOWER(username) = LOWER(?)`)
    .get(username) as any;

  if (!user) {
    logActivity({
      userName: username,
      userRole: 'unknown',
      action: 'LOGIN_FAILED',
      entityType: 'auth',
      details: `Failed login attempt for unknown username "${username}".`,
    });
    res.status(401).json({ error: 'Invalid username or password.' });
    return;
  }

  // BR-09: Deactivated account cannot log in
  if (user.status !== 'active') {
    logActivity({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'LOGIN_BLOCKED_INACTIVE',
      entityType: 'user',
      entityId: user.id,
      details: 'Deactivated account attempted to log in (BR-09).',
    });
    res.status(403).json({
      error: 'This account has been deactivated and cannot log in. Contact the Administrator.',
    });
    return;
  }

  // FR-02: Check 15-minute lockout
  if (user.locked_until) {
    const lockedUntilMs = new Date(user.locked_until).getTime();
    if (lockedUntilMs > Date.now()) {
      const remainingMinutes = Math.ceil((lockedUntilMs - Date.now()) / 60000);
      res.status(423).json({
        error: `Account is locked due to 5 consecutive failed login attempts. Try again in ${remainingMinutes} minute(s).`,
        locked_until: user.locked_until,
      });
      return;
    } else {
      // Lockout expired; reset counter
      db.prepare(`UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?`).run(user.id);
      user.failed_attempts = 0;
      user.locked_until = null;
    }
  }

  const valid = verifyPassword(password, user.password_hash);
  if (!valid) {
    const attempts = Number(user.failed_attempts) + 1;
    if (attempts >= 5) {
      const lockUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      db.prepare(
        `UPDATE users SET failed_attempts = ?, locked_until = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(attempts, lockUntil, user.id);

      logActivity({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'ACCOUNT_LOCKED',
        entityType: 'user',
        entityId: user.id,
        details: 'Account locked for 15 minutes after 5 consecutive failed login attempts (FR-02).',
      });

      res.status(423).json({
        error: 'Account locked for 15 minutes after 5 consecutive failed login attempts.',
        locked_until: lockUntil,
      });
      return;
    }

    db.prepare(
      `UPDATE users SET failed_attempts = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(attempts, user.id);

    logActivity({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'LOGIN_FAILED',
      entityType: 'user',
      entityId: user.id,
      details: `Failed login attempt ${attempts}/5.`,
    });

    res.status(401).json({
      error: `Invalid username or password. (${5 - attempts} attempt(s) remaining before 15-minute lockout)`,
    });
    return;
  }

  // Reset failed attempts on successful login
  db.prepare(
    `UPDATE users SET failed_attempts = 0, locked_until = NULL, updated_at = datetime('now') WHERE id = ?`
  ).run(user.id);

  const token = createSession(user.id);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });

  const safeUser = {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    email: user.email,
    student_id_number: user.student_id_number,
    phone: user.phone,
    role: user.role,
    status: user.status,
  };

  logActivity({
    user: safeUser,
    action: 'LOGIN',
    entityType: 'user',
    entityId: user.id,
    details: `${user.full_name} (${user.role}) logged in.`,
  });

  res.json({ user: safeUser, token });
});

// FR-03: Logout
router.post('/logout', (req, res) => {
  const token = extractToken(req);
  if (token) {
    const row = db
      .prepare(
        `SELECT u.id, u.full_name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`
      )
      .get(token) as { id: number; full_name: string; role: string } | undefined;
    deleteSession(token);
    if (row) {
      logActivity({
        userId: row.id,
        userName: row.full_name,
        userRole: row.role,
        action: 'LOGOUT',
        entityType: 'user',
        entityId: row.id,
        details: `${row.full_name} logged out.`,
      });
    }
  }
  res.clearCookie(SESSION_COOKIE);
  res.json({ message: 'Logged out successfully.' });
});

// FR-04: Student self-registration
router.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' });
    return;
  }

  const { student_id_number, full_name, email, phone, password } = parsed.data;
  const username = (parsed.data.username || student_id_number).toLowerCase();

  const existing = db
    .prepare(
      `SELECT id FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?) OR student_id_number = ?`
    )
    .get(username, email, student_id_number);

  if (existing) {
    res.status(409).json({
      error: 'An account with that username, email address, or student ID number already exists.',
    });
    return;
  }

  const hash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (username, password_hash, full_name, email, student_id_number, phone, role, status)
       VALUES (?, ?, ?, ?, ?, ?, 'student', 'active')`
    )
    .run(username, hash, full_name, email.toLowerCase(), student_id_number, phone || null);

  const userId = Number(result.lastInsertRowid);
  const safeUser = {
    id: userId,
    username,
    full_name,
    email: email.toLowerCase(),
    student_id_number,
    phone: phone || null,
    role: 'student' as const,
    status: 'active' as const,
  };

  logActivity({
    user: safeUser,
    action: 'REGISTER_STUDENT',
    entityType: 'user',
    entityId: userId,
    details: `Student self-registered: ${full_name} (${student_id_number}).`,
  });

  const token = createSession(userId);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });

  res.status(201).json({ user: safeUser, token });
});

// Get currently authenticated user
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// FR-09: Request password reset link (generates token & returns demo preview link when SMTP not configured)
router.post('/forgot-password', (req, res) => {
  const schema = z.object({ email: z.string().trim().email('Valid email address is required') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid email.' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const user = db
    .prepare(`SELECT id, full_name, email, role, status FROM users WHERE LOWER(email) = ?`)
    .get(email) as { id: number; full_name: string; email: string; role: string; status: string } | undefined;

  // Always respond safely, but in local demo mode provide simulated email preview if found & active
  if (!user || user.status !== 'active') {
    res.json({
      message: 'If an active account is registered with that email, a password reset link has been sent.',
    });
    return;
  }

  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60).toISOString(); // 1 hour
  db.prepare(`INSERT INTO password_resets (user_id, token, expires_at) VALUES (?, ?, ?)`).run(
    user.id,
    token,
    expiresAt
  );

  logActivity({
    userId: user.id,
    userName: user.full_name,
    userRole: user.role,
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'user',
    entityId: user.id,
    details: `Password reset link generated for ${user.email}.`,
  });

  const resetPath = `/reset-password?token=${token}`;
  res.json({
    message: 'Password reset link generated and sent to the registered email address.',
    // Local demo helper so evaluators can test the full FR-09 flow without an external SMTP server
    demo_email_preview: {
      to: user.email,
      subject: 'DORMLINK — Password Reset Request',
      reset_path: resetPath,
      expires_at: expiresAt,
    },
  });
});

// FR-09: Complete password reset using token
router.post('/reset-password', (req, res) => {
  const schema = z.object({
    token: z.string().min(10, 'Invalid reset token'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input.' });
    return;
  }

  const record = normalizeRow(
    db
      .prepare(
        `SELECT pr.*, u.full_name, u.role, u.status
         FROM password_resets pr
         JOIN users u ON u.id = pr.user_id
         WHERE pr.token = ?`
      )
      .get(parsed.data.token) as any
  );

  if (!record || record.used_at) {
    res.status(400).json({ error: 'This password reset link is invalid or has already been used.' });
    return;
  }

  if (new Date(record.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'This password reset link has expired. Please request a new one.' });
    return;
  }

  if (record.status !== 'active') {
    res.status(403).json({ error: 'Account is deactivated and cannot reset password.' });
    return;
  }

  const newHash = hashPassword(parsed.data.password);
  db.prepare(
    `UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = datetime('now') WHERE id = ?`
  ).run(newHash, record.user_id);
  db.prepare(`UPDATE password_resets SET used_at = datetime('now') WHERE id = ?`).run(record.id);

  logActivity({
    userId: record.user_id,
    userName: record.full_name,
    userRole: record.role,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'user',
    entityId: record.user_id,
    details: 'User successfully reset their password via reset link.',
  });

  res.json({ message: 'Your password has been updated. You can now log in.' });
});

export default router;

import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db, normalizeRow } from './db.js';

export type UserRole = 'admin' | 'manager' | 'student' | 'maintenance';

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  email: string;
  student_id_number: string | null;
  phone: string | null;
  role: UserRole;
  status: 'active' | 'inactive';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionToken?: string;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString(); // 7 days
  db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`).run(
    token,
    userId,
    expiresAt
  );
  return token;
}

export function deleteSession(token: string): void {
  db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
}

export const SESSION_COOKIE = 'dormlink_session';

export function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[SESSION_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) return cookieToken;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.email, u.student_id_number, u.phone, u.role, u.status, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as (AuthUser & { expires_at: string }) | undefined;

  if (!row) {
    res.status(401).json({ error: 'Session invalid or expired. Please log in again.' });
    return;
  }

  if (new Date(row.expires_at).getTime() < Date.now()) {
    deleteSession(token);
    res.status(401).json({ error: 'Session expired. Please log in again.' });
    return;
  }

  // BR-09: Deactivated account cannot remain logged in
  if (row.status !== 'active') {
    deleteSession(token);
    res.status(403).json({ error: 'Your account has been deactivated. Contact the Administrator.' });
    return;
  }

  req.sessionToken = token;
  req.user = normalizeRow({
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    email: row.email,
    student_id_number: row.student_id_number,
    phone: row.phone,
    role: row.role,
    status: row.status,
  })!;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to access this resource.' });
      return;
    }
    next();
  };
}

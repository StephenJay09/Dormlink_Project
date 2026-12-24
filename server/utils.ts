import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import multer from 'multer';
import type { Request } from 'express';
import { db, UPLOADS_DIR } from './db.js';
import type { AuthUser } from './auth.js';

export function logActivity(params: {
  user?: AuthUser | null;
  userId?: number | null;
  userName?: string;
  userRole?: string | null;
  action: string;
  entityType?: string;
  entityId?: number;
  details?: string;
}): void {
  const userId = params.user?.id ?? params.userId ?? null;
  const userName = params.user?.full_name ?? params.userName ?? 'System';
  const userRole = params.user?.role ?? params.userRole ?? 'system';

  db.prepare(
    `INSERT INTO activity_logs (user_id, user_name, user_role, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    userName,
    userRole,
    params.action,
    params.entityType ?? null,
    params.entityId ?? null,
    params.details ?? null
  );
}

export function createNotification(params: {
  userId: number;
  title: string;
  message: string;
  type?: 'info' | 'success' | 'warning' | 'error';
  link?: string;
}): void {
  db.prepare(
    `INSERT INTO notifications (user_id, title, message, type, link)
     VALUES (?, ?, ?, ?, ?)`
  ).run(params.userId, params.title, params.message, params.type ?? 'info', params.link ?? null);
}

// Allowed upload extensions & MIME types (FR-18, FR-32, FR-38: max 5 MB, PDF/JPG/PNG)
const ALLOWED_EXT = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const ALLOWED_MIME = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/jpg']);

export function createUploader(subdir: 'applications' | 'payments' | 'maintenance') {
  const targetDir = path.join(UPLOADS_DIR, subdir);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, targetDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, unique);
    },
  });

  return multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max (FR-18)
    fileFilter: (_req: Request, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
        cb(new Error('Only PDF, JPG, and PNG files (max 5 MB) are allowed.'));
        return;
      }
      cb(null, true);
    },
  });
}

export function formatCurrency(amount: number): string {
  return `PHP ${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function isValidDateStr(str: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(str);
}

export function isValidMonthStr(str: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(str);
}

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(PROJECT_ROOT, 'data');
export const UPLOADS_DIR = path.join(PROJECT_ROOT, 'uploads');

for (const dir of [DATA_DIR, UPLOADS_DIR, path.join(UPLOADS_DIR, 'applications'), path.join(UPLOADS_DIR, 'payments'), path.join(UPLOADS_DIR, 'maintenance')]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const DB_PATH = process.env.DORMLINK_DB_PATH || path.join(DATA_DIR, 'dormlink.db');

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema(): void {
  db.exec(`
    -- Users table (FR-01 to FR-08, BR-09)
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      student_id_number TEXT UNIQUE,
      phone TEXT,
      role TEXT NOT NULL CHECK (role IN ('admin', 'manager', 'student', 'maintenance')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Server-side sessions (FR-01, FR-03)
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    -- Password resets (FR-09)
    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    -- System activity / audit logs (FR-11)
    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_name TEXT NOT NULL,
      user_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    -- Rooms (FR-12 to FR-16, BR-01, BR-04)
    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      building TEXT NOT NULL,
      room_number TEXT NOT NULL,
      room_type TEXT NOT NULL CHECK (room_type IN ('Single', 'Double', 'Quad', 'Dormitory')),
      bed_capacity INTEGER NOT NULL CHECK (bed_capacity >= 1),
      monthly_rate REAL NOT NULL CHECK (monthly_rate >= 0),
      status TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Full', 'Under Maintenance')),
      floor TEXT,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(building, room_number)
    );

    -- Dorm applications (FR-17 to FR-24, BR-01 to BR-05)
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      preferred_room_type TEXT NOT NULL CHECK (preferred_room_type IN ('Single', 'Double', 'Quad', 'Dormitory')),
      intended_start_date TEXT NOT NULL,
      intended_end_date TEXT NOT NULL,
      notes TEXT,
      school_id_file TEXT,
      school_id_name TEXT,
      coe_file TEXT,
      coe_name TEXT,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
      assigned_room_id INTEGER,
      rejection_reason TEXT,
      reviewed_by INTEGER,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (assigned_room_id) REFERENCES rooms(id),
      FOREIGN KEY (reviewed_by) REFERENCES users(id)
    );

    -- Occupancy records (FR-25 to FR-29, BR-01, BR-05, BR-08)
    CREATE TABLE IF NOT EXISTS occupancies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      application_id INTEGER NOT NULL,
      room_id INTEGER NOT NULL,
      check_in_date TEXT,
      check_out_date TEXT,
      status TEXT NOT NULL DEFAULT 'Assigned' CHECK (status IN ('Assigned', 'Checked In', 'Checked Out')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (application_id) REFERENCES applications(id),
      FOREIGN KEY (room_id) REFERENCES rooms(id)
    );

    -- Monthly bills (FR-30, FR-31, FR-36, BR-06, BR-07, BR-08)
    CREATE TABLE IF NOT EXISTS bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      occupancy_id INTEGER,
      room_id INTEGER NOT NULL,
      billing_month TEXT NOT NULL, -- YYYY-MM
      amount_due REAL NOT NULL CHECK (amount_due >= 0),
      due_date TEXT NOT NULL,      -- YYYY-MM-DD
      status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (status IN ('Unpaid', 'Partial', 'Paid', 'Overdue')),
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, billing_month),
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (occupancy_id) REFERENCES occupancies(id),
      FOREIGN KEY (room_id) REFERENCES rooms(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    -- Payment proofs uploaded by student (FR-32, FR-33)
    CREATE TABLE IF NOT EXISTS payment_proofs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      file_path TEXT NOT NULL,
      original_name TEXT NOT NULL,
      reference_note TEXT,
      claimed_amount REAL,
      payment_method TEXT,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Verified', 'Rejected')),
      review_note TEXT,
      reviewed_by INTEGER,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (bill_id) REFERENCES bills(id),
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (reviewed_by) REFERENCES users(id)
    );

    -- Verified/recorded payments with immutable unique receipt numbers (FR-34, FR-35, FR-37, BR-07, BR-12)
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      proof_id INTEGER,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_date TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      receipt_number TEXT NOT NULL UNIQUE,
      reference_number TEXT,
      notes TEXT,
      recorded_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (bill_id) REFERENCES bills(id),
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (proof_id) REFERENCES payment_proofs(id),
      FOREIGN KEY (recorded_by) REFERENCES users(id)
    );

    -- BR-12: Enforce immutability of receipt numbers at the database layer
    CREATE TRIGGER IF NOT EXISTS trg_payments_immutable_receipt
    BEFORE UPDATE OF receipt_number ON payments
    BEGIN
      SELECT RAISE(ABORT, 'BR-12: Receipt numbers cannot be edited after generation.');
    END;

    CREATE TRIGGER IF NOT EXISTS trg_payments_no_delete
    BEFORE DELETE ON payments
    BEGIN
      SELECT RAISE(ABORT, 'BR-12: Recorded payments and receipt numbers cannot be deleted.');
    END;

    -- Maintenance requests (FR-38 to FR-42, BR-10)
    CREATE TABLE IF NOT EXISTS maintenance_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      room_id INTEGER,
      category TEXT NOT NULL CHECK (category IN ('Electrical', 'Plumbing', 'Furniture', 'Appliance', 'Air Conditioning', 'Internet/Wi-Fi', 'Safety/Lock', 'Other')),
      description TEXT NOT NULL,
      photo_file TEXT,
      photo_name TEXT,
      priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Low', 'Normal', 'High', 'Urgent')),
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Assigned', 'In Progress', 'Completed')),
      assigned_to INTEGER,
      assigned_by INTEGER,
      assigned_at TEXT,
      staff_notes TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (room_id) REFERENCES rooms(id),
      FOREIGN KEY (assigned_to) REFERENCES users(id),
      FOREIGN KEY (assigned_by) REFERENCES users(id)
    );

    -- Visitors log (FR-43, FR-44, BR-11)
    CREATE TABLE IF NOT EXISTS visitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_name TEXT NOT NULL,
      purpose TEXT,
      contact_number TEXT,
      resident_id INTEGER NOT NULL,
      room_id INTEGER,
      visit_date TEXT NOT NULL,
      time_in TEXT NOT NULL,
      time_out TEXT,
      recorded_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (resident_id) REFERENCES users(id),
      FOREIGN KEY (room_id) REFERENCES rooms(id),
      FOREIGN KEY (recorded_by) REFERENCES users(id)
    );

    -- Announcements (FR-45, FR-46)
    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      posted_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (posted_by) REFERENCES users(id)
    );

    -- Dormitory rule violations (FR-47)
    CREATE TABLE IF NOT EXISTS rule_violations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resident_id INTEGER NOT NULL,
      violation_date TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General Conduct',
      severity TEXT NOT NULL DEFAULT 'Warning' CHECK (severity IN ('Warning', 'Minor', 'Major')),
      description TEXT NOT NULL,
      action_taken TEXT,
      recorded_by INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (resident_id) REFERENCES users(id),
      FOREIGN KEY (recorded_by) REFERENCES users(id)
    );

    -- Notifications (FR-24, FR-42)
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      link TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);
}

// Helper: execute inside an immediate SQLite transaction
export function runTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Helper: count active beds reserved/occupied in a room (BR-01)
export function getRoomOccupiedBeds(roomId: number): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM occupancies
       WHERE room_id = ? AND status IN ('Assigned', 'Checked In')`
    )
    .get(roomId) as { count: number };
  return Number(row?.count ?? 0);
}

// Helper: count currently checked-in residents in a room
export function getRoomCheckedInBeds(roomId: number): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM occupancies
       WHERE room_id = ? AND status = 'Checked In'`
    )
    .get(roomId) as { count: number };
  return Number(row?.count ?? 0);
}

// Helper: automatically synchronize Available/Full status (preserves Under Maintenance)
export function syncRoomStatus(roomId: number): void {
  const room = db
    .prepare('SELECT id, bed_capacity, status FROM rooms WHERE id = ?')
    .get(roomId) as { id: number; bed_capacity: number; status: string } | undefined;
  if (!room) return;
  if (room.status === 'Under Maintenance') return;

  const occupied = getRoomOccupiedBeds(roomId);
  const nextStatus = occupied >= room.bed_capacity ? 'Full' : 'Available';
  if (room.status !== nextStatus) {
    db.prepare(`UPDATE rooms SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      nextStatus,
      roomId
    );
  }
}

// Helper: compute bill total paid and remaining balance (BR-07)
export function recalculateBillStatus(billId: number): {
  status: string;
  paid_amount: number;
  remaining_balance: number;
} {
  const bill = db
    .prepare('SELECT id, amount_due, due_date, status FROM bills WHERE id = ?')
    .get(billId) as { id: number; amount_due: number; due_date: string; status: string } | undefined;

  if (!bill) throw new Error('Bill not found');

  const payRow = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE bill_id = ?')
    .get(billId) as { total: number };
  const paid = Math.round(Number(payRow.total) * 100) / 100;
  const amountDue = Math.round(Number(bill.amount_due) * 100) / 100;
  const remaining = Math.max(0, Math.round((amountDue - paid) * 100) / 100);

  let nextStatus: 'Unpaid' | 'Partial' | 'Paid' | 'Overdue';
  if (paid >= amountDue && amountDue >= 0) {
    nextStatus = 'Paid';
  } else {
    const due = new Date(`${bill.due_date}T00:00:00`);
    const cutoff = new Date(due);
    cutoff.setDate(cutoff.getDate() + 7);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (today >= cutoff) {
      nextStatus = 'Overdue';
    } else if (paid > 0) {
      nextStatus = 'Partial';
    } else {
      nextStatus = 'Unpaid';
    }
  }

  if (nextStatus !== bill.status) {
    db.prepare(`UPDATE bills SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      nextStatus,
      billId
    );
  }

  return { status: nextStatus, paid_amount: paid, remaining_balance: remaining };
}

// FR-36: Mark all bills unpaid 7+ days past due date as Overdue
export function refreshOverdueBills(): number {
  const rows = db
    .prepare(`SELECT id, status FROM bills WHERE status IN ('Unpaid', 'Partial')`)
    .all() as Array<{ id: number; status: string }>;

  let updated = 0;
  for (const row of rows) {
    const result = recalculateBillStatus(row.id);
    if (result.status === 'Overdue' && row.status !== 'Overdue') {
      updated++;
    }
  }
  return updated;
}

// Generate unique sequential immutable receipt number (FR-35, BR-12)
export function generateReceiptNumber(): string {
  const year = new Date().getFullYear();
  const prefix = `RCP-${year}-`;
  const row = db
    .prepare(
      `SELECT receipt_number FROM payments
       WHERE receipt_number LIKE ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(`${prefix}%`) as { receipt_number: string } | undefined;

  let seq = 1;
  if (row?.receipt_number) {
    const parts = row.receipt_number.split('-');
    const lastNum = parseInt(parts[2] ?? '0', 10);
    if (!Number.isNaN(lastNum)) seq = lastNum + 1;
  }
  return `${prefix}${String(seq).padStart(5, '0')}`;
}

export function normalizeRow<T extends Record<string, any>>(row: T | undefined): T | undefined {
  return row ? ({ ...row } as T) : undefined;
}

export function normalizeRows<T extends Record<string, any>>(rows: T[]): T[] {
  return rows.map((r) => ({ ...r } as T));
}

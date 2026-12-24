import path from 'node:path';
import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import {
  db,
  UPLOADS_DIR,
  getRoomOccupiedBeds,
  normalizeRow,
  normalizeRows,
  runTransaction,
  syncRoomStatus,
} from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { createNotification, createUploader, isValidDateStr, logActivity } from '../utils.js';

const router = Router();
const uploadDocs = createUploader('applications');

// FR-19 & FR-22: List applications (Manager/Admin sees all; Student sees own)
router.get('/', requireAuth, requireRole('admin', 'manager', 'student'), (req, res) => {
  const { status } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (req.user!.role === 'student') {
    conditions.push('a.student_id = ?');
    params.push(req.user!.id);
  }
  if (status && typeof status === 'string' && status !== 'all') {
    conditions.push('a.status = ?');
    params.push(status);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const applications = normalizeRows(
    db
      .prepare(
        `SELECT a.*,
                u.full_name AS student_name, u.student_id_number, u.email AS student_email, u.phone AS student_phone,
                r.building AS assigned_building, r.room_number AS assigned_room_number, r.room_type AS assigned_room_type,
                rv.full_name AS reviewed_by_name,
                o.status AS occupancy_status, o.check_in_date
         FROM applications a
         JOIN users u ON u.id = a.student_id
         LEFT JOIN rooms r ON r.id = a.assigned_room_id
         LEFT JOIN users rv ON rv.id = a.reviewed_by
         LEFT JOIN occupancies o ON o.application_id = a.id
         ${where}
         ORDER BY a.id DESC`
      )
      .all(...params) as any[]
  );

  res.json({ applications });
});

// Secure file download/preview for uploaded school ID / COE (FR-18, FR-19)
router.get('/files/:filename', requireAuth, requireRole('admin', 'manager', 'student'), (req, res) => {
  const safeName = path.basename(req.params.filename);
  // Students can only view their own uploaded files
  if (req.user!.role === 'student') {
    const owned = db
      .prepare(
        `SELECT id FROM applications WHERE student_id = ? AND (school_id_file = ? OR coe_file = ?)`
      )
      .get(req.user!.id, safeName, safeName);
    if (!owned) {
      res.status(403).json({ error: 'Access denied to this document.' });
      return;
    }
  }

  const filePath = path.join(UPLOADS_DIR, 'applications', safeName);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.sendFile(filePath);
});

// FR-17 & FR-18: Student submits dorm application with School ID and COE uploads
router.post(
  '/',
  requireAuth,
  requireRole('student'),
  (req, res, next) => {
    uploadDocs.fields([
      { name: 'school_id', maxCount: 1 },
      { name: 'coe', maxCount: 1 },
    ])(req, res, (err: any) => {
      if (err) {
        res.status(400).json({ error: err.message || 'File upload failed.' });
        return;
      }
      next();
    });
  },
  (req, res) => {
    const schema = z.object({
      preferred_room_type: z.enum(['Single', 'Double', 'Quad', 'Dormitory']),
      intended_start_date: z.string().refine(isValidDateStr, 'Valid start date (YYYY-MM-DD) is required'),
      intended_end_date: z.string().refine(isValidDateStr, 'Valid end date (YYYY-MM-DD) is required'),
      notes: z.string().trim().optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid application data.' });
      return;
    }

    const { preferred_room_type, intended_start_date, intended_end_date, notes } = parsed.data;
    if (intended_end_date <= intended_start_date) {
      res.status(400).json({ error: 'Intended end date must be after the start date.' });
      return;
    }

    // BR-02: Student shall have only ONE active application or room assignment at a time
    const activeApp = db
      .prepare(
        `SELECT id, status FROM applications WHERE student_id = ? AND status IN ('Pending', 'Approved') LIMIT 1`
      )
      .get(req.user!.id) as { id: number; status: string } | undefined;

    const activeOcc = db
      .prepare(
        `SELECT id, status FROM occupancies WHERE student_id = ? AND status IN ('Assigned', 'Checked In') LIMIT 1`
      )
      .get(req.user!.id) as { id: number; status: string } | undefined;

    if (activeOcc) {
      res.status(409).json({
        error: 'You already have an active room assignment (BR-02). You cannot submit a new application while assigned or checked in.',
      });
      return;
    }
    if (activeApp) {
      res.status(409).json({
        error: `You already have an active ${activeApp.status} application (#${activeApp.id}) (BR-02).`,
      });
      return;
    }

    const files = req.files as { [fieldname: string]: Express.Multer.File[] } | undefined;
    const schoolIdFile = files?.school_id?.[0];
    const coeFile = files?.coe?.[0];

    if (!schoolIdFile || !coeFile) {
      res.status(400).json({
        error: 'Both School ID and Certificate of Enrollment (PDF, JPG, or PNG, max 5 MB each) are required (FR-18).',
      });
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO applications (
          student_id, preferred_room_type, intended_start_date, intended_end_date, notes,
          school_id_file, school_id_name, coe_file, coe_name, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`
      )
      .run(
        req.user!.id,
        preferred_room_type,
        intended_start_date,
        intended_end_date,
        notes || null,
        schoolIdFile.filename,
        schoolIdFile.originalname,
        coeFile.filename,
        coeFile.originalname
      );

    const appId = Number(result.lastInsertRowid);
    logActivity({
      user: req.user,
      action: 'SUBMIT_APPLICATION',
      entityType: 'application',
      entityId: appId,
      details: `Submitted dorm application #${appId} (preferred: ${preferred_room_type}, ${intended_start_date} to ${intended_end_date}).`,
    });

    res.status(201).json({
      message: 'Dormitory application submitted successfully.',
      application: normalizeRow(db.prepare(`SELECT * FROM applications WHERE id = ?`).get(appId) as any),
    });
  }
);

// FR-20, FR-24, BR-01, BR-02, BR-04: Dorm Manager approves pending application & assigns available room
router.post('/:id/approve', requireAuth, requireRole('manager'), (req, res) => {
  const appId = Number(req.params.id);
  const schema = z.object({
    room_id: z.coerce.number().int().positive('Please select a room to assign'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid room selection.' });
    return;
  }

  try {
    const result = runTransaction(() => {
      const app = normalizeRow(db.prepare(`SELECT * FROM applications WHERE id = ?`).get(appId) as any);
      if (!app) throw Object.assign(new Error('Application not found.'), { statusCode: 404 });
      if (app.status !== 'Pending') {
        throw Object.assign(new Error(`Only Pending applications can be approved (current: ${app.status}).`), { statusCode: 400 });
      }

      // BR-02: Student must not already have an active room assignment
      const activeOcc = db
        .prepare(`SELECT id FROM occupancies WHERE student_id = ? AND status IN ('Assigned', 'Checked In')`)
        .get(app.student_id);
      if (activeOcc) {
        throw Object.assign(
          new Error('This student already has an active room assignment (BR-02).'),
          { statusCode: 409 }
        );
      }

      const room = normalizeRow(db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(parsed.data.room_id) as any);
      if (!room) throw Object.assign(new Error('Selected room not found.'), { statusCode: 404 });

      // BR-04: Room Under Maintenance or Full cannot be assigned
      if (room.status === 'Under Maintenance' || room.status === 'Full') {
        throw Object.assign(
          new Error(`${room.building} Room ${room.room_number} is currently "${room.status}" and cannot be assigned (BR-04).`),
          { statusCode: 400 }
        );
      }

      // BR-01: Room shall not be assigned more residents than its bed capacity
      const occupied = getRoomOccupiedBeds(room.id);
      if (occupied >= room.bed_capacity) {
        throw Object.assign(
          new Error(`${room.building} Room ${room.room_number} has no vacant beds left (${occupied}/${room.bed_capacity}) (BR-01).`),
          { statusCode: 400 }
        );
      }

      db.prepare(
        `UPDATE applications
         SET status = 'Approved', assigned_room_id = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ?`
      ).run(room.id, req.user!.id, appId);

      const occRes = db
        .prepare(
          `INSERT INTO occupancies (student_id, application_id, room_id, status)
           VALUES (?, ?, ?, 'Assigned')`
        )
        .run(app.student_id, appId, room.id);

      syncRoomStatus(room.id);

      // FR-24: Notify student
      createNotification({
        userId: app.student_id,
        title: 'Application Approved',
        message: `Your dormitory application #${appId} has been approved! You are assigned to ${room.building} - Room ${room.room_number}. Please visit the dorm office to check in.`,
        type: 'success',
        link: '/applications',
      });

      logActivity({
        user: req.user,
        action: 'APPROVE_APPLICATION',
        entityType: 'application',
        entityId: appId,
        details: `Approved application #${appId} and assigned ${room.building} Room ${room.room_number}.`,
      });

      return { occupancy_id: Number(occRes.lastInsertRowid), room };
    });

    res.json({
      message: `Application approved and assigned to ${result.room.building} Room ${result.room.room_number}.`,
      ...result,
    });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to approve application.' });
  }
});

// FR-21, FR-24, BR-03: Dorm Manager rejects pending application with required reason
router.post('/:id/reject', requireAuth, requireRole('manager'), (req, res) => {
  const appId = Number(req.params.id);
  const schema = z.object({
    reason: z.string().trim().min(3, 'A reason for rejection is required (BR-03).'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Rejection reason is required.' });
    return;
  }

  const app = normalizeRow(db.prepare(`SELECT * FROM applications WHERE id = ?`).get(appId) as any);
  if (!app) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  if (app.status !== 'Pending') {
    res.status(400).json({ error: `Only Pending applications can be rejected (current: ${app.status}).` });
    return;
  }

  db.prepare(
    `UPDATE applications
     SET status = 'Rejected', rejection_reason = ?, reviewed_by = ?, reviewed_at = datetime('now'), updated_at = datetime('now')
     WHERE id = ?`
  ).run(parsed.data.reason, req.user!.id, appId);

  // FR-24: Notify student
  createNotification({
    userId: app.student_id,
    title: 'Application Rejected',
    message: `Your dormitory application #${appId} was rejected. Reason: ${parsed.data.reason}`,
    type: 'error',
    link: '/applications',
  });

  logActivity({
    user: req.user,
    action: 'REJECT_APPLICATION',
    entityType: 'application',
    entityId: appId,
    details: `Rejected application #${appId}. Reason: ${parsed.data.reason}`,
  });

  res.json({ message: 'Application rejected with reason recorded.' });
});

// FR-23: Student cancels their own application while status is Pending
router.post('/:id/cancel', requireAuth, requireRole('student'), (req, res) => {
  const appId = Number(req.params.id);
  const app = normalizeRow(db.prepare(`SELECT * FROM applications WHERE id = ?`).get(appId) as any);
  if (!app) {
    res.status(404).json({ error: 'Application not found.' });
    return;
  }
  if (app.student_id !== req.user!.id) {
    res.status(403).json({ error: 'You can only cancel your own application.' });
    return;
  }
  if (app.status !== 'Pending') {
    res.status(400).json({ error: `Only Pending applications can be cancelled (current: ${app.status}).` });
    return;
  }

  db.prepare(`UPDATE applications SET status = 'Cancelled', updated_at = datetime('now') WHERE id = ?`).run(appId);

  logActivity({
    user: req.user,
    action: 'CANCEL_APPLICATION',
    entityType: 'application',
    entityId: appId,
    details: `Student cancelled pending application #${appId}.`,
  });

  res.json({ message: 'Application cancelled successfully.' });
});

export default router;

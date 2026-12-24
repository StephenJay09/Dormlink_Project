import { Router } from 'express';
import { z } from 'zod';
import {
  db,
  getRoomOccupiedBeds,
  normalizeRow,
  normalizeRows,
  refreshOverdueBills,
  runTransaction,
  syncRoomStatus,
} from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { createNotification, isValidDateStr, logActivity } from '../utils.js';

const router = Router();

// FR-28: Manager/Admin lists all occupancies (filterable by room_id & status)
router.get('/', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const { room_id, status } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (room_id && typeof room_id === 'string' && room_id !== 'all') {
    conditions.push('o.room_id = ?');
    params.push(Number(room_id));
  }
  if (status && typeof status === 'string' && status !== 'all') {
    conditions.push('o.status = ?');
    params.push(status);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const occupancies = normalizeRows(
    db
      .prepare(
        `SELECT o.*,
                u.full_name AS student_name, u.student_id_number, u.email AS student_email, u.phone AS student_phone,
                r.building, r.room_number, r.room_type, r.monthly_rate, r.bed_capacity,
                a.status AS application_status,
                COALESCE((
                  SELECT COUNT(*) FROM bills b
                  WHERE b.student_id = o.student_id AND b.status IN ('Unpaid', 'Partial', 'Overdue')
                ), 0) AS unpaid_bills_count
         FROM occupancies o
         JOIN users u ON u.id = o.student_id
         JOIN rooms r ON r.id = o.room_id
         JOIN applications a ON a.id = o.application_id
         ${where}
         ORDER BY
           CASE o.status WHEN 'Assigned' THEN 1 WHEN 'Checked In' THEN 2 ELSE 3 END,
           o.updated_at DESC`
      )
      .all(...params) as any[]
  );

  res.json({ occupancies });
});

// Helper: Currently checked-in residents (used by Visitor form BR-11 & Violation form FR-47)
router.get('/active-residents', requireAuth, requireRole('admin', 'manager'), (_req, res) => {
  const residents = normalizeRows(
    db
      .prepare(
        `SELECT o.id AS occupancy_id, o.student_id, o.room_id, o.check_in_date,
                u.full_name, u.student_id_number,
                r.building, r.room_number
         FROM occupancies o
         JOIN users u ON u.id = o.student_id
         JOIN rooms r ON r.id = o.room_id
         WHERE o.status = 'Checked In' AND u.status = 'active'
         ORDER BY u.full_name ASC`
      )
      .all() as any[]
  );
  res.json({ residents });
});

// FR-29: Student views their assigned room, building, and check-in date
router.get('/my-room', requireAuth, requireRole('student'), (req, res) => {
  const current = normalizeRow(
    db
      .prepare(
        `SELECT o.*, r.building, r.room_number, r.room_type, r.monthly_rate, r.bed_capacity, r.floor, r.description,
                a.intended_start_date, a.intended_end_date
         FROM occupancies o
         JOIN rooms r ON r.id = o.room_id
         JOIN applications a ON a.id = o.application_id
         WHERE o.student_id = ? AND o.status IN ('Assigned', 'Checked In')
         ORDER BY o.id DESC LIMIT 1`
      )
      .get(req.user!.id) as any
  );

  let roommates: any[] = [];
  if (current) {
    roommates = normalizeRows(
      db
        .prepare(
          `SELECT u.full_name, u.student_id_number, o.check_in_date, o.status
           FROM occupancies o
           JOIN users u ON u.id = o.student_id
           WHERE o.room_id = ? AND o.status IN ('Assigned', 'Checked In') AND o.student_id != ?`
        )
        .all(current.room_id, req.user!.id) as any[]
    );
  }

  const history = normalizeRows(
    db
      .prepare(
        `SELECT o.*, r.building, r.room_number, r.room_type
         FROM occupancies o
         JOIN rooms r ON r.id = o.room_id
         WHERE o.student_id = ? AND o.status = 'Checked Out'
         ORDER BY o.check_out_date DESC`
      )
      .all(req.user!.id) as any[]
  );

  res.json({ current: current ?? null, roommates, history });
});

// FR-25 & BR-05 & BR-01: Record check-in date for an approved & assigned student
router.post('/:id/check-in', requireAuth, requireRole('manager'), (req, res) => {
  const occId = Number(req.params.id);
  const schema = z.object({
    check_in_date: z.string().refine(isValidDateStr, 'Valid check-in date (YYYY-MM-DD) is required'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid check-in date.' });
    return;
  }

  try {
    runTransaction(() => {
      const occ = normalizeRow(
        db
          .prepare(
            `SELECT o.*, a.status AS app_status, r.building, r.room_number, r.bed_capacity, u.full_name AS student_name
             FROM occupancies o
             JOIN applications a ON a.id = o.application_id
             JOIN rooms r ON r.id = o.room_id
             JOIN users u ON u.id = o.student_id
             WHERE o.id = ?`
          )
          .get(occId) as any
      );
      if (!occ) throw Object.assign(new Error('Occupancy record not found.'), { statusCode: 404 });

      // BR-05: Student can be checked in only after application approved & room assigned
      if (occ.app_status !== 'Approved' || !occ.room_id) {
        throw Object.assign(
          new Error('Student can only be checked in after their application is Approved and a room is assigned (BR-05).'),
          { statusCode: 400 }
        );
      }
      if (occ.status !== 'Assigned') {
        throw Object.assign(
          new Error(`Cannot check in record with status "${occ.status}".`),
          { statusCode: 400 }
        );
      }

      // BR-01 safety check (current record is already counted as Assigned)
      const occupied = getRoomOccupiedBeds(occ.room_id);
      if (occupied > occ.bed_capacity) {
        throw Object.assign(
          new Error('Room capacity exceeded (BR-01). Cannot check in.'),
          { statusCode: 400 }
        );
      }

      db.prepare(
        `UPDATE occupancies SET status = 'Checked In', check_in_date = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(parsed.data.check_in_date, occId);

      syncRoomStatus(occ.room_id);

      createNotification({
        userId: occ.student_id,
        title: 'Checked In',
        message: `You have been officially checked in to ${occ.building} - Room ${occ.room_number} on ${parsed.data.check_in_date}.`,
        type: 'success',
        link: '/occupancy',
      });

      logActivity({
        user: req.user,
        action: 'CHECK_IN_RESIDENT',
        entityType: 'occupancy',
        entityId: occId,
        details: `Checked in ${occ.student_name} to ${occ.building} Room ${occ.room_number} on ${parsed.data.check_in_date}.`,
      });
    });

    res.json({ message: 'Resident checked in successfully.' });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Check-in failed.' });
  }
});

// FR-26 & BR-08: Record check-out date (blocked if unpaid/partial/overdue bills exist!)
router.post('/:id/check-out', requireAuth, requireRole('manager'), (req, res) => {
  const occId = Number(req.params.id);
  const schema = z.object({
    check_out_date: z.string().refine(isValidDateStr, 'Valid check-out date (YYYY-MM-DD) is required'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid check-out date.' });
    return;
  }

  refreshOverdueBills();

  try {
    runTransaction(() => {
      const occ = normalizeRow(
        db
          .prepare(
            `SELECT o.*, r.building, r.room_number, u.full_name AS student_name
             FROM occupancies o
             JOIN rooms r ON r.id = o.room_id
             JOIN users u ON u.id = o.student_id
             WHERE o.id = ?`
          )
          .get(occId) as any
      );
      if (!occ) throw Object.assign(new Error('Occupancy record not found.'), { statusCode: 404 });
      if (occ.status !== 'Checked In') {
        throw Object.assign(
          new Error('Only currently Checked In residents can be checked out.'),
          { statusCode: 400 }
        );
      }

      // BR-08: Block check-out if student has any unpaid, partial, or overdue bill
      const unpaidBills = normalizeRows(
        db
          .prepare(
            `SELECT billing_month, amount_due, status FROM bills
             WHERE student_id = ? AND status IN ('Unpaid', 'Partial', 'Overdue')`
          )
          .all(occ.student_id) as any[]
      );

      if (unpaidBills.length > 0) {
        const months = unpaidBills.map((b) => `${b.billing_month} (${b.status})`).join(', ');
        throw Object.assign(
          new Error(`Cannot check out ${occ.student_name}: account has unpaid or overdue bill(s) for ${months}. (BR-08)`),
          { statusCode: 400 }
        );
      }

      db.prepare(
        `UPDATE occupancies SET status = 'Checked Out', check_out_date = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(parsed.data.check_out_date, occId);

      syncRoomStatus(occ.room_id);

      createNotification({
        userId: occ.student_id,
        title: 'Checked Out',
        message: `You have been checked out from ${occ.building} - Room ${occ.room_number} on ${parsed.data.check_out_date}.`,
        type: 'info',
        link: '/occupancy',
      });

      logActivity({
        user: req.user,
        action: 'CHECK_OUT_RESIDENT',
        entityType: 'occupancy',
        entityId: occId,
        details: `Checked out ${occ.student_name} from ${occ.building} Room ${occ.room_number} on ${parsed.data.check_out_date}.`,
      });
    });

    res.json({ message: 'Resident checked out successfully and bed released.' });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Check-out failed.' });
  }
});

// FR-27, BR-01, BR-04: Transfer resident to another available room
router.post('/:id/transfer', requireAuth, requireRole('manager'), (req, res) => {
  const occId = Number(req.params.id);
  const schema = z.object({
    new_room_id: z.coerce.number().int().positive('Select a destination room'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid destination room.' });
    return;
  }

  try {
    const out = runTransaction(() => {
      const occ = normalizeRow(
        db
          .prepare(
            `SELECT o.*, r.building AS old_building, r.room_number AS old_room_number, u.full_name AS student_name
             FROM occupancies o
             JOIN rooms r ON r.id = o.room_id
             JOIN users u ON u.id = o.student_id
             WHERE o.id = ?`
          )
          .get(occId) as any
      );
      if (!occ) throw Object.assign(new Error('Occupancy record not found.'), { statusCode: 404 });
      if (occ.status !== 'Checked In' && occ.status !== 'Assigned') {
        throw Object.assign(new Error('Only active residents can be transferred.'), { statusCode: 400 });
      }
      if (occ.room_id === parsed.data.new_room_id) {
        throw Object.assign(new Error('Resident is already assigned to that room.'), { statusCode: 400 });
      }

      const newRoom = normalizeRow(
        db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(parsed.data.new_room_id) as any
      );
      if (!newRoom) throw Object.assign(new Error('Destination room not found.'), { statusCode: 404 });

      // BR-04: Under Maintenance or Full rooms cannot be assigned
      if (newRoom.status === 'Under Maintenance' || newRoom.status === 'Full') {
        throw Object.assign(
          new Error(`Destination room ${newRoom.building} Room ${newRoom.room_number} is "${newRoom.status}" and cannot be assigned (BR-04).`),
          { statusCode: 400 }
        );
      }

      // BR-01: Capacity check
      const occupied = getRoomOccupiedBeds(newRoom.id);
      if (occupied >= newRoom.bed_capacity) {
        throw Object.assign(
          new Error(`Destination room ${newRoom.building} Room ${newRoom.room_number} is already full (BR-01).`),
          { statusCode: 400 }
        );
      }

      const oldRoomId = occ.room_id;
      db.prepare(`UPDATE occupancies SET room_id = ?, updated_at = datetime('now') WHERE id = ?`).run(
        newRoom.id,
        occId
      );
      db.prepare(`UPDATE applications SET assigned_room_id = ?, updated_at = datetime('now') WHERE id = ?`).run(
        newRoom.id,
        occ.application_id
      );

      syncRoomStatus(oldRoomId);
      syncRoomStatus(newRoom.id);

      createNotification({
        userId: occ.student_id,
        title: 'Room Transferred',
        message: `Your room assignment has been transferred from ${occ.old_building} Room ${occ.old_room_number} to ${newRoom.building} Room ${newRoom.room_number}.`,
        type: 'info',
        link: '/occupancy',
      });

      logActivity({
        user: req.user,
        action: 'TRANSFER_RESIDENT',
        entityType: 'occupancy',
        entityId: occId,
        details: `Transferred ${occ.student_name} from ${occ.old_building} Room ${occ.old_room_number} to ${newRoom.building} Room ${newRoom.room_number}.`,
      });

      return newRoom;
    });

    res.json({ message: `Resident transferred to ${out.building} Room ${out.room_number}.` });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Transfer failed.' });
  }
});

export default router;

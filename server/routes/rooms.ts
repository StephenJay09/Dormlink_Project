import { Router } from 'express';
import { z } from 'zod';
import { db, getRoomOccupiedBeds, normalizeRow, normalizeRows, syncRoomStatus } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { logActivity } from '../utils.js';

const router = Router();

const roomSchema = z.object({
  building: z.string().trim().min(1, 'Building is required'),
  room_number: z.string().trim().min(1, 'Room number is required'),
  room_type: z.enum(['Single', 'Double', 'Quad', 'Dormitory']),
  bed_capacity: z.coerce.number().int().min(1, 'Bed capacity must be at least 1').max(20),
  monthly_rate: z.coerce.number().min(0, 'Monthly rate cannot be negative'),
  floor: z.string().trim().optional(),
  description: z.string().trim().optional(),
});

// FR-15 & FR-16: List rooms filtered by building, room type, and status, with vacant beds count
router.get('/', requireAuth, requireRole('admin', 'manager', 'student'), (req, res) => {
  const { building, room_type, status, available_only } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (building && typeof building === 'string' && building !== 'all') {
    conditions.push('r.building = ?');
    params.push(building);
  }
  if (room_type && typeof room_type === 'string' && room_type !== 'all') {
    conditions.push('r.room_type = ?');
    params.push(room_type);
  }
  if (status && typeof status === 'string' && status !== 'all') {
    conditions.push('r.status = ?');
    params.push(status);
  }
  if (available_only === 'true') {
    conditions.push(`r.status = 'Available'`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = normalizeRows(
    db
      .prepare(
        `SELECT r.*,
                COALESCE(SUM(CASE WHEN o.status IN ('Assigned', 'Checked In') THEN 1 ELSE 0 END), 0) AS occupied_beds,
                COALESCE(SUM(CASE WHEN o.status = 'Checked In' THEN 1 ELSE 0 END), 0) AS checked_in_count
         FROM rooms r
         LEFT JOIN occupancies o ON o.room_id = r.id
         ${where}
         GROUP BY r.id
         ORDER BY r.building ASC, r.room_number ASC`
      )
      .all(...params) as any[]
  );

  const rooms = rows
    .map((r) => ({
      ...r,
      occupied_beds: Number(r.occupied_beds),
      checked_in_count: Number(r.checked_in_count),
      vacant_beds: Math.max(0, Number(r.bed_capacity) - Number(r.occupied_beds)),
    }))
    .filter((r) => (available_only === 'true' ? r.vacant_beds > 0 && r.status === 'Available' : true));

  const buildings = normalizeRows(
    db.prepare(`SELECT DISTINCT building FROM rooms ORDER BY building ASC`).all() as any[]
  ).map((b) => b.building);

  res.json({ rooms, buildings });
});

// FR-12: Dorm Manager adds a room
router.post('/', requireAuth, requireRole('manager'), (req, res) => {
  const parsed = roomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid room details.' });
    return;
  }

  const { building, room_number, room_type, bed_capacity, monthly_rate, floor, description } = parsed.data;
  const dup = db
    .prepare(`SELECT id FROM rooms WHERE LOWER(building) = LOWER(?) AND LOWER(room_number) = LOWER(?)`)
    .get(building, room_number);
  if (dup) {
    res.status(409).json({ error: `Room ${room_number} already exists in ${building}.` });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO rooms (building, room_number, room_type, bed_capacity, monthly_rate, status, floor, description)
       VALUES (?, ?, ?, ?, ?, 'Available', ?, ?)`
    )
    .run(building, room_number, room_type, bed_capacity, monthly_rate, floor || null, description || null);

  const id = Number(result.lastInsertRowid);
  const room = normalizeRow(db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(id) as any);

  logActivity({
    user: req.user,
    action: 'ADD_ROOM',
    entityType: 'room',
    entityId: id,
    details: `Added ${building} Room ${room_number} (${room_type}, ${bed_capacity} beds, PHP ${monthly_rate}/mo).`,
  });

  res.status(201).json({ room: { ...room, occupied_beds: 0, vacant_beds: bed_capacity } });
});

// FR-13: Dorm Manager edits room details
router.put('/:id', requireAuth, requireRole('manager'), (req, res) => {
  const roomId = Number(req.params.id);
  const existing = normalizeRow(db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(roomId) as any);
  if (!existing) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }

  const parsed = roomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid room details.' });
    return;
  }

  const { building, room_number, room_type, bed_capacity, monthly_rate, floor, description } = parsed.data;
  const occupied = getRoomOccupiedBeds(roomId);
  if (bed_capacity < occupied) {
    res.status(400).json({
      error: `Bed capacity cannot be reduced below current assigned/checked-in count (${occupied}). (BR-01)`,
    });
    return;
  }

  const dup = db
    .prepare(`SELECT id FROM rooms WHERE LOWER(building) = LOWER(?) AND LOWER(room_number) = LOWER(?) AND id != ?`)
    .get(building, room_number, roomId);
  if (dup) {
    res.status(409).json({ error: `Room ${room_number} already exists in ${building}.` });
    return;
  }

  db.prepare(
    `UPDATE rooms
     SET building = ?, room_number = ?, room_type = ?, bed_capacity = ?, monthly_rate = ?, floor = ?, description = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(building, room_number, room_type, bed_capacity, monthly_rate, floor || null, description || null, roomId);

  syncRoomStatus(roomId);

  const updated = normalizeRow(db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(roomId) as any)!;

  logActivity({
    user: req.user,
    action: 'EDIT_ROOM',
    entityType: 'room',
    entityId: roomId,
    details: `Updated ${building} Room ${room_number} (${room_type}, capacity ${bed_capacity}, PHP ${monthly_rate}/mo).`,
  });

  res.json({
    room: {
      ...updated,
      occupied_beds: occupied,
      vacant_beds: Math.max(0, bed_capacity - occupied),
    },
  });
});

// FR-14: Dorm Manager sets room status to Available, Full, or Under Maintenance
router.patch('/:id/status', requireAuth, requireRole('manager'), (req, res) => {
  const roomId = Number(req.params.id);
  const schema = z.object({
    status: z.enum(['Available', 'Full', 'Under Maintenance']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status. Use Available, Full, or Under Maintenance.' });
    return;
  }

  const room = normalizeRow(db.prepare(`SELECT * FROM rooms WHERE id = ?`).get(roomId) as any);
  if (!room) {
    res.status(404).json({ error: 'Room not found.' });
    return;
  }

  const occupied = getRoomOccupiedBeds(roomId);
  if (parsed.data.status === 'Available' && occupied >= room.bed_capacity) {
    res.status(400).json({
      error: `Cannot set room to Available because all ${room.bed_capacity} bed(s) are occupied or reserved (BR-01).`,
    });
    return;
  }

  db.prepare(`UPDATE rooms SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    parsed.data.status,
    roomId
  );

  logActivity({
    user: req.user,
    action: 'UPDATE_ROOM_STATUS',
    entityType: 'room',
    entityId: roomId,
    details: `Set ${room.building} Room ${room.room_number} status to "${parsed.data.status}".`,
  });

  res.json({
    message: `Room status updated to ${parsed.data.status}.`,
    status: parsed.data.status,
  });
});

export default router;

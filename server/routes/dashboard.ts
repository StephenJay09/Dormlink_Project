import { Router } from 'express';
import { db, normalizeRow, normalizeRows, refreshOverdueBills } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  refreshOverdueBills();
  const role = req.user!.role;

  if (role === 'admin') {
    const userStats = normalizeRow(
      db
        .prepare(
          `SELECT
             COUNT(*) AS total_users,
             SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_users,
             SUM(CASE WHEN role = 'student' THEN 1 ELSE 0 END) AS students,
             SUM(CASE WHEN role = 'manager' THEN 1 ELSE 0 END) AS managers,
             SUM(CASE WHEN role = 'maintenance' THEN 1 ELSE 0 END) AS maintenance_staff
           FROM users`
        )
        .get() as any
    );
    const bedStats = normalizeRow(
      db
        .prepare(
          `SELECT
             (SELECT COALESCE(SUM(bed_capacity), 0) FROM rooms) AS total_beds,
             (SELECT COUNT(*) FROM occupancies WHERE status IN ('Assigned', 'Checked In')) AS occupied_beds`
        )
        .get() as any
    );
    const revenueRow = db
      .prepare(`SELECT COALESCE(SUM(amount), 0) AS total_collected FROM payments`)
      .get() as { total_collected: number };
    const recentLogs = normalizeRows(
      db.prepare(`SELECT * FROM activity_logs ORDER BY id DESC LIMIT 8`).all() as any[]
    );
    const openMaint = (
      db
        .prepare(`SELECT COUNT(*) AS count FROM maintenance_requests WHERE status != 'Completed'`)
        .get() as { count: number }
    ).count;

    res.json({
      role,
      stats: {
        ...userStats,
        total_beds: Number(bedStats?.total_beds ?? 0),
        occupied_beds: Number(bedStats?.occupied_beds ?? 0),
        total_collected: Number(revenueRow.total_collected),
        open_maintenance: openMaint,
      },
      recent_logs: recentLogs,
    });
    return;
  }

  if (role === 'manager') {
    const bedStats = normalizeRow(
      db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM rooms) AS total_rooms,
             (SELECT COALESCE(SUM(bed_capacity), 0) FROM rooms) AS total_beds,
             (SELECT COUNT(*) FROM occupancies WHERE status = 'Checked In') AS checked_in_residents,
             (SELECT COUNT(*) FROM occupancies WHERE status = 'Assigned') AS awaiting_checkin,
             (SELECT COUNT(*) FROM rooms WHERE status = 'Under Maintenance') AS maintenance_rooms`
        )
        .get() as any
    );
    const pendingApps = (
      db.prepare(`SELECT COUNT(*) AS count FROM applications WHERE status = 'Pending'`).get() as {
        count: number;
      }
    ).count;
    const pendingProofs = (
      db.prepare(`SELECT COUNT(*) AS count FROM payment_proofs WHERE status = 'Pending'`).get() as {
        count: number;
      }
    ).count;
    const overdueBills = (
      db.prepare(`SELECT COUNT(*) AS count FROM bills WHERE status = 'Overdue'`).get() as {
        count: number;
      }
    ).count;
    const openMaint = (
      db
        .prepare(`SELECT COUNT(*) AS count FROM maintenance_requests WHERE status IN ('Open', 'Assigned', 'In Progress')`)
        .get() as { count: number }
    ).count;
    const thisMonth = new Date().toISOString().slice(0, 7);
    const monthCollected = Number(
      (
        db
          .prepare(`SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE payment_date LIKE ?`)
          .get(`${thisMonth}%`) as { total: number }
      ).total
    );

    const byBuilding = normalizeRows(
      db
        .prepare(
          `SELECT r.building,
                  SUM(r.bed_capacity) AS total_beds,
                  (SELECT COUNT(*) FROM occupancies o JOIN rooms rr ON rr.id = o.room_id WHERE rr.building = r.building AND o.status IN ('Assigned', 'Checked In')) AS occupied_beds
           FROM rooms r
           GROUP BY r.building
           ORDER BY r.building ASC`
        )
        .all() as any[]
    ).map((b) => ({
      building: b.building,
      total_beds: Number(b.total_beds),
      occupied_beds: Number(b.occupied_beds),
      vacant_beds: Math.max(0, Number(b.total_beds) - Number(b.occupied_beds)),
    }));

    const pendingAppsList = normalizeRows(
      db
        .prepare(
          `SELECT a.id, a.preferred_room_type, a.intended_start_date, a.created_at, u.full_name AS student_name, u.student_id_number
           FROM applications a JOIN users u ON u.id = a.student_id
           WHERE a.status = 'Pending' ORDER BY a.id DESC LIMIT 5`
        )
        .all() as any[]
    );

    res.json({
      role,
      stats: {
        total_rooms: Number(bedStats?.total_rooms ?? 0),
        total_beds: Number(bedStats?.total_beds ?? 0),
        checked_in_residents: Number(bedStats?.checked_in_residents ?? 0),
        awaiting_checkin: Number(bedStats?.awaiting_checkin ?? 0),
        maintenance_rooms: Number(bedStats?.maintenance_rooms ?? 0),
        pending_applications: pendingApps,
        pending_proofs: pendingProofs,
        overdue_bills: overdueBills,
        open_maintenance: openMaint,
        month_collected: monthCollected,
      },
      occupancy_by_building: byBuilding,
      pending_applications: pendingAppsList,
    });
    return;
  }

  if (role === 'student') {
    const myRoom = normalizeRow(
      db
        .prepare(
          `SELECT o.status, o.check_in_date, r.building, r.room_number, r.room_type, r.monthly_rate
           FROM occupancies o JOIN rooms r ON r.id = o.room_id
           WHERE o.student_id = ? AND o.status IN ('Assigned', 'Checked In')
           ORDER BY o.id DESC LIMIT 1`
        )
        .get(req.user!.id) as any
    );
    const latestApp = normalizeRow(
      db
        .prepare(
          `SELECT id, status, preferred_room_type, created_at FROM applications WHERE student_id = ? ORDER BY id DESC LIMIT 1`
        )
        .get(req.user!.id) as any
    );
    const balanceRow = db
      .prepare(
        `SELECT COALESCE(SUM(b.amount_due), 0) - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.student_id = ?), 0) AS balance,
                SUM(CASE WHEN b.status = 'Overdue' THEN 1 ELSE 0 END) AS overdue_count
         FROM bills b WHERE b.student_id = ?`
      )
      .get(req.user!.id, req.user!.id) as { balance: number; overdue_count: number };
    const openMaint = (
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM maintenance_requests WHERE student_id = ? AND status != 'Completed'`
        )
        .get(req.user!.id) as { count: number }
    ).count;
    const announcements = normalizeRows(
      db
        .prepare(
          `SELECT a.*, u.full_name AS posted_by_name
           FROM announcements a JOIN users u ON u.id = a.posted_by
           ORDER BY a.is_pinned DESC, a.id DESC LIMIT 4`
        )
        .all() as any[]
    );

    res.json({
      role,
      my_room: myRoom ?? null,
      latest_application: latestApp ?? null,
      balance_due: Math.max(0, Math.round(Number(balanceRow?.balance ?? 0) * 100) / 100),
      overdue_count: Number(balanceRow?.overdue_count ?? 0),
      open_maintenance: openMaint,
      announcements,
    });
    return;
  }

  // Maintenance staff
  const counts = normalizeRow(
    db
      .prepare(
        `SELECT
           COUNT(*) AS total_assigned,
           SUM(CASE WHEN status = 'Assigned' THEN 1 ELSE 0 END) AS assigned,
           SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
           SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed
         FROM maintenance_requests
         WHERE assigned_to = ?`
      )
      .get(req.user!.id) as any
  );
  const myQueue = normalizeRows(
    db
      .prepare(
        `SELECT m.*, r.building, r.room_number, u.full_name AS student_name
         FROM maintenance_requests m
         JOIN users u ON u.id = m.student_id
         LEFT JOIN rooms r ON r.id = m.room_id
         WHERE m.assigned_to = ? AND m.status != 'Completed'
         ORDER BY CASE m.priority WHEN 'Urgent' THEN 1 WHEN 'High' THEN 2 WHEN 'Normal' THEN 3 ELSE 4 END, m.id ASC`
      )
      .all(req.user!.id) as any[]
  );

  res.json({
    role,
    stats: {
      total_assigned: Number(counts?.total_assigned ?? 0),
      assigned: Number(counts?.assigned ?? 0),
      in_progress: Number(counts?.in_progress ?? 0),
      completed: Number(counts?.completed ?? 0),
    },
    queue: myQueue,
  });
});

export default router;

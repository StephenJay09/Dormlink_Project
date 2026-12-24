import { Router } from 'express';
import PDFDocument from 'pdfkit';
import { db, normalizeRows } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { formatCurrency, logActivity } from '../utils.js';

const router = Router();

// FR-52: ALL report endpoints strictly restricted to Administrator and Dorm Manager
router.use(requireAuth, requireRole('admin', 'manager'));

function buildOccupancyReport(date: string) {
  // Count beds occupied as of selected date (checked in on or before date, and not checked out before date)
  // Also include currently Assigned beds if date >= today
  const buildings = normalizeRows(
    db
      .prepare(
        `SELECT r.building,
                COUNT(DISTINCT r.id) AS total_rooms,
                SUM(r.bed_capacity) AS total_beds
         FROM rooms r
         GROUP BY r.building
         ORDER BY r.building ASC`
      )
      .all() as any[]
  );

  const summary = buildings.map((b) => {
    const occRow = db
      .prepare(
        `SELECT COUNT(*) AS occupied_beds
         FROM occupancies o
         JOIN rooms r ON r.id = o.room_id
         WHERE r.building = ?
           AND (
             (o.status IN ('Checked In', 'Checked Out') AND o.check_in_date IS NOT NULL AND o.check_in_date <= ? AND (o.check_out_date IS NULL OR o.check_out_date >= ?))
             OR (o.status = 'Assigned' AND date('now') <= ?)
           )`
      )
      .get(b.building, date, date, date) as { occupied_beds: number };

    const totalBeds = Number(b.total_beds);
    const occupied = Math.min(totalBeds, Number(occRow?.occupied_beds ?? 0));
    const vacant = Math.max(0, totalBeds - occupied);
    const occupancyRate = totalBeds > 0 ? Math.round((occupied / totalBeds) * 1000) / 10 : 0;

    return {
      building: b.building,
      total_rooms: Number(b.total_rooms),
      total_beds: totalBeds,
      occupied_beds: occupied,
      vacant_beds: vacant,
      occupancy_rate: occupancyRate,
    };
  });

  const totals = summary.reduce(
    (acc, row) => ({
      total_rooms: acc.total_rooms + row.total_rooms,
      total_beds: acc.total_beds + row.total_beds,
      occupied_beds: acc.occupied_beds + row.occupied_beds,
      vacant_beds: acc.vacant_beds + row.vacant_beds,
    }),
    { total_rooms: 0, total_beds: 0, occupied_beds: 0, vacant_beds: 0 }
  );

  return {
    type: 'occupancy',
    title: 'Dormitory Occupancy Report',
    date,
    generated_at: new Date().toISOString(),
    rows: summary,
    totals: {
      ...totals,
      occupancy_rate:
        totals.total_beds > 0
          ? Math.round((totals.occupied_beds / totals.total_beds) * 1000) / 10
          : 0,
    },
  };
}

function buildPaymentsReport(startDate: string, endDate: string) {
  const rows = normalizeRows(
    db
      .prepare(
        `SELECT p.receipt_number, p.payment_date, p.amount, p.payment_method, p.reference_number,
                u.full_name AS student_name, u.student_id_number,
                r.building, r.room_number,
                b.billing_month
         FROM payments p
         JOIN bills b ON b.id = p.bill_id
         JOIN users u ON u.id = p.student_id
         JOIN rooms r ON r.id = b.room_id
         WHERE p.payment_date >= ? AND p.payment_date <= ?
         ORDER BY p.payment_date ASC, p.id ASC`
      )
      .all(startDate, endDate) as any[]
  );

  const byMethodMap = new Map<string, number>();
  let totalCollected = 0;
  for (const r of rows) {
    totalCollected += Number(r.amount);
    byMethodMap.set(r.payment_method, (byMethodMap.get(r.payment_method) ?? 0) + Number(r.amount));
  }

  return {
    type: 'payments',
    title: 'Payment Collection Report',
    start_date: startDate,
    end_date: endDate,
    generated_at: new Date().toISOString(),
    rows,
    by_method: Array.from(byMethodMap.entries()).map(([method, total]) => ({ method, total })),
    totals: {
      transaction_count: rows.length,
      total_collected: Math.round(totalCollected * 100) / 100,
    },
  };
}

function buildMaintenanceReport(startDate: string, endDate: string) {
  const statuses = ['Open', 'Assigned', 'In Progress', 'Completed'];
  const statusRows = normalizeRows(
    db
      .prepare(
        `SELECT status, COUNT(*) AS count
         FROM maintenance_requests
         WHERE date(created_at) >= ? AND date(created_at) <= ?
         GROUP BY status`
      )
      .all(startDate, endDate) as any[]
  );
  const countMap = new Map(statusRows.map((r) => [r.status, Number(r.count)]));
  const byStatus = statuses.map((status) => ({ status, count: countMap.get(status) ?? 0 }));

  const categoryRows = normalizeRows(
    db
      .prepare(
        `SELECT category, COUNT(*) AS count
         FROM maintenance_requests
         WHERE date(created_at) >= ? AND date(created_at) <= ?
         GROUP BY category
         ORDER BY count DESC`
      )
      .all(startDate, endDate) as any[]
  );

  const details = normalizeRows(
    db
      .prepare(
        `SELECT m.id, date(m.created_at) AS created_date, m.category, m.priority, m.status, m.description,
                u.full_name AS student_name, r.building, r.room_number, st.full_name AS assigned_to_name
         FROM maintenance_requests m
         JOIN users u ON u.id = m.student_id
         LEFT JOIN rooms r ON r.id = m.room_id
         LEFT JOIN users st ON st.id = m.assigned_to
         WHERE date(m.created_at) >= ? AND date(m.created_at) <= ?
         ORDER BY m.created_at DESC`
      )
      .all(startDate, endDate) as any[]
  );

  return {
    type: 'maintenance',
    title: 'Maintenance Requests Report',
    start_date: startDate,
    end_date: endDate,
    generated_at: new Date().toISOString(),
    by_status: byStatus,
    by_category: categoryRows.map((c) => ({ category: c.category, count: Number(c.count) })),
    rows: details,
    totals: {
      total_requests: details.length,
      completed: countMap.get('Completed') ?? 0,
    },
  };
}

// FR-48: Occupancy report
router.get('/occupancy', (req, res) => {
  const date =
    typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date().toISOString().slice(0, 10);
  res.json(buildOccupancyReport(date));
});

// FR-49: Payment collection report
router.get('/payments', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  const startDate =
    typeof req.query.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.start_date)
      ? req.query.start_date
      : firstOfMonth;
  const endDate =
    typeof req.query.end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.end_date)
      ? req.query.end_date
      : today;
  res.json(buildPaymentsReport(startDate, endDate));
});

// FR-50: Maintenance request report
router.get('/maintenance', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const defaultStart = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const startDate =
    typeof req.query.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.start_date)
      ? req.query.start_date
      : defaultStart;
  const endDate =
    typeof req.query.end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.end_date)
      ? req.query.end_date
      : today;
  res.json(buildMaintenanceReport(startDate, endDate));
});

// FR-51: Export generated report as real PDF file
router.get('/:type/pdf', (req, res) => {
  const type = req.params.type;
  const today = new Date().toISOString().slice(0, 10);
  const date = typeof req.query.date === 'string' ? req.query.date : today;
  const startDate =
    typeof req.query.start_date === 'string'
      ? req.query.start_date
      : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const endDate = typeof req.query.end_date === 'string' ? req.query.end_date : today;

  let reportData: any;
  let filename = 'dormlink-report.pdf';

  if (type === 'occupancy') {
    reportData = buildOccupancyReport(date);
    filename = `DORMLINK-Occupancy-Report-${date}.pdf`;
  } else if (type === 'payments') {
    reportData = buildPaymentsReport(startDate, endDate);
    filename = `DORMLINK-Payment-Report-${startDate}_to_${endDate}.pdf`;
  } else if (type === 'maintenance') {
    reportData = buildMaintenanceReport(startDate, endDate);
    filename = `DORMLINK-Maintenance-Report-${startDate}_to_${endDate}.pdf`;
  } else {
    res.status(400).json({ error: 'Unknown report type. Use occupancy, payments, or maintenance.' });
    return;
  }

  logActivity({
    user: req.user,
    action: 'EXPORT_REPORT_PDF',
    entityType: 'report',
    details: `Exported ${reportData.title} PDF (${filename}).`,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const doc = new PDFDocument({ margin: 48, size: 'A4' });
  doc.pipe(res);

  // Header band
  doc.rect(0, 0, doc.page.width, 82).fill('#1E3A5F');
  doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text('DORMLINK', 48, 24);
  doc
    .fontSize(9.5)
    .font('Helvetica')
    .fillColor('#CBD5E1')
    .text('Integrated Dormitory Management and Student Accommodation System', 48, 49);

  doc
    .fillColor('#0F172A')
    .fontSize(16)
    .font('Helvetica-Bold')
    .text(reportData.title, 48, 104);

  const rangeText =
    type === 'occupancy'
      ? `As of Date: ${date}`
      : `Date Range: ${startDate} to ${endDate}`;

  doc
    .fontSize(9.5)
    .font('Helvetica')
    .fillColor('#475569')
    .text(`${rangeText}   |   Generated by: ${req.user!.full_name}   |   ${new Date().toLocaleString()}`, 48, 126);

  doc.moveTo(48, 146).lineTo(doc.page.width - 48, 146).strokeColor('#E2E8F0').stroke();

  let y = 166;
  const pageRight = doc.page.width - 48;

  const ensureSpace = (needed = 28) => {
    if (y + needed > doc.page.height - 60) {
      doc.addPage();
      y = 50;
    }
  };

  if (type === 'occupancy') {
    // Summary line
    doc
      .fontSize(10)
      .font('Helvetica-Bold')
      .fillColor('#1E3A5F')
      .text(
        `Summary: ${reportData.totals.total_rooms} Rooms  |  ${reportData.totals.total_beds} Total Beds  |  ${reportData.totals.occupied_beds} Occupied  |  ${reportData.totals.vacant_beds} Vacant  |  ${reportData.totals.occupancy_rate}% Occupancy`,
        48,
        y
      );
    y += 28;

    // Table header
    doc.rect(48, y, pageRight - 48, 22).fill('#F1F5F9');
    doc.fillColor('#334155').fontSize(9).font('Helvetica-Bold');
    doc.text('Building', 56, y + 6);
    doc.text('Rooms', 210, y + 6, { width: 55, align: 'right' });
    doc.text('Total Beds', 275, y + 6, { width: 65, align: 'right' });
    doc.text('Occupied', 350, y + 6, { width: 60, align: 'right' });
    doc.text('Vacant', 418, y + 6, { width: 55, align: 'right' });
    doc.text('Rate', 480, y + 6, { width: 60, align: 'right' });
    y += 24;

    doc.font('Helvetica').fontSize(9.5).fillColor('#0F172A');
    for (const row of reportData.rows) {
      ensureSpace();
      doc.text(row.building, 56, y + 5);
      doc.text(String(row.total_rooms), 210, y + 5, { width: 55, align: 'right' });
      doc.text(String(row.total_beds), 275, y + 5, { width: 65, align: 'right' });
      doc.text(String(row.occupied_beds), 350, y + 5, { width: 60, align: 'right' });
      doc.text(String(row.vacant_beds), 418, y + 5, { width: 55, align: 'right' });
      doc.text(`${row.occupancy_rate}%`, 480, y + 5, { width: 60, align: 'right' });
      y += 22;
      doc.moveTo(48, y).lineTo(pageRight, y).strokeColor('#E2E8F0').stroke();
    }
  } else if (type === 'payments') {
    doc
      .fontSize(10)
      .font('Helvetica-Bold')
      .fillColor('#1E3A5F')
      .text(
        `Summary: ${reportData.totals.transaction_count} Payment(s)  |  Total Collected: ${formatCurrency(reportData.totals.total_collected)}`,
        48,
        y
      );
    y += 28;

    doc.rect(48, y, pageRight - 48, 22).fill('#F1F5F9');
    doc.fillColor('#334155').fontSize(8.5).font('Helvetica-Bold');
    doc.text('Receipt #', 54, y + 6);
    doc.text('Date', 142, y + 6);
    doc.text('Resident', 208, y + 6);
    doc.text('Room', 330, y + 6);
    doc.text('Method', 392, y + 6);
    doc.text('Amount', 462, y + 6, { width: 78, align: 'right' });
    y += 24;

    doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
    if (reportData.rows.length === 0) {
      doc.text('No payments recorded in this date range.', 56, y + 8);
    }
    for (const row of reportData.rows) {
      ensureSpace();
      doc.text(row.receipt_number, 54, y + 5);
      doc.text(row.payment_date, 142, y + 5);
      doc.text(row.student_name, 208, y + 5, { width: 118, ellipsis: true });
      doc.text(`${row.building.split(' ')[0]} ${row.room_number}`, 330, y + 5, { width: 60 });
      doc.text(row.payment_method, 392, y + 5, { width: 68 });
      doc.text(formatCurrency(row.amount), 462, y + 5, { width: 78, align: 'right' });
      y += 22;
      doc.moveTo(48, y).lineTo(pageRight, y).strokeColor('#E2E8F0').stroke();
    }
  } else if (type === 'maintenance') {
    doc
      .fontSize(10)
      .font('Helvetica-Bold')
      .fillColor('#1E3A5F')
      .text(
        `Summary: ${reportData.totals.total_requests} Request(s)  |  Completed: ${reportData.totals.completed}`,
        48,
        y
      );
    y += 24;

    // Status counts grid
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#334155').text('Requests by Status:', 48, y);
    y += 16;
    doc.font('Helvetica').fillColor('#0F172A');
    doc.text(
      reportData.by_status.map((s: any) => `${s.status}: ${s.count}`).join('     |     '),
      48,
      y
    );
    y += 26;

    doc.rect(48, y, pageRight - 48, 22).fill('#F1F5F9');
    doc.fillColor('#334155').fontSize(8.5).font('Helvetica-Bold');
    doc.text('ID', 54, y + 6);
    doc.text('Date', 82, y + 6);
    doc.text('Category', 142, y + 6);
    doc.text('Room', 228, y + 6);
    doc.text('Assigned To', 308, y + 6);
    doc.text('Priority', 408, y + 6);
    doc.text('Status', 468, y + 6);
    y += 24;

    doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A');
    if (reportData.rows.length === 0) {
      doc.text('No maintenance requests in this date range.', 56, y + 8);
    }
    for (const row of reportData.rows) {
      ensureSpace();
      doc.text(`#${row.id}`, 54, y + 5);
      doc.text(row.created_date, 82, y + 5);
      doc.text(row.category, 142, y + 5, { width: 82, ellipsis: true });
      doc.text(row.building ? `${row.building.split(' ')[0]} ${row.room_number}` : 'N/A', 228, y + 5, { width: 76 });
      doc.text(row.assigned_to_name || 'Unassigned', 308, y + 5, { width: 96, ellipsis: true });
      doc.text(row.priority, 408, y + 5);
      doc.text(row.status, 468, y + 5);
      y += 22;
      doc.moveTo(48, y).lineTo(pageRight, y).strokeColor('#E2E8F0').stroke();
    }
  }

  // Footer
  doc
    .fontSize(8)
    .fillColor('#94A3B8')
    .text(
      'DORMLINK · IT353A BSIT 3C · Group 1 - DYNAMITE',
      48,
      doc.page.height - 40,
      { align: 'center', width: pageRight - 48 }
    );

  doc.end();
});

export default router;

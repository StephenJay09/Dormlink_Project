import fs from 'node:fs';
import path from 'node:path';
import { db, initSchema, UPLOADS_DIR, syncRoomStatus, refreshOverdueBills } from './db.js';
import { hashPassword } from './auth.js';

function createSampleSvgPngFallback(targetPath: string, title: string, lines: string[]): void {
  if (fs.existsSync(targetPath)) return;
  // Create a clean minimal PDF file so browser preview works natively with application/pdf
  const safeText = (s: string) => s.replace(/[()\\]/g, '\\$&');
  const contentLines = [
    'BT',
    '/F1 18 Tf',
    '50 740 Td',
    `(${safeText(title)}) Tj`,
    '/F1 11 Tf',
    '0 -28 Td',
    ...lines.flatMap((line) => [`(${safeText(line)}) Tj`, '0 -18 Td']),
    'ET',
  ].join('\n');

  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj
4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
5 0 obj << /Length ${Buffer.byteLength(contentLines)} >> stream
${contentLines}
endstream endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000311 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
${365 + Buffer.byteLength(contentLines)}
%%EOF
`;
  fs.writeFileSync(targetPath, pdf);
}

export function seedDatabase(forceReset = false): void {
  initSchema();

  const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (existing.count > 0 && !forceReset) {
    refreshOverdueBills();
    return;
  }

  if (forceReset) {
    db.exec(`
      DROP TRIGGER IF EXISTS trg_payments_immutable_receipt;
      DROP TRIGGER IF EXISTS trg_payments_no_delete;
      DELETE FROM notifications;
      DELETE FROM rule_violations;
      DELETE FROM announcements;
      DELETE FROM visitors;
      DELETE FROM maintenance_requests;
      DELETE FROM payments;
      DELETE FROM payment_proofs;
      DELETE FROM bills;
      DELETE FROM occupancies;
      DELETE FROM applications;
      DELETE FROM rooms;
      DELETE FROM activity_logs;
      DELETE FROM password_resets;
      DELETE FROM sessions;
      DELETE FROM users;
    `);
    initSchema();
  }

  // Create realistic sample documents for previews
  createSampleSvgPngFallback(
    path.join(UPLOADS_DIR, 'applications', 'sample-school-id.pdf'),
    'UNIVERSITY SCHOOL ID (SAMPLE)',
    [
      'Name: Sample Student Applicant',
      'Program: BS Information Technology (BSIT)',
      'ID Number: 2024-00101',
      'Validity: AY 2026 - 2027',
      'Status: Officially Enrolled',
    ]
  );
  createSampleSvgPngFallback(
    path.join(UPLOADS_DIR, 'applications', 'sample-coe.pdf'),
    'CERTIFICATE OF ENROLLMENT (SAMPLE)',
    [
      'University Registrar Office',
      'Semester: 1st Semester, AY 2026-2027',
      'Course: BSIT - 3rd Year',
      'Units Enrolled: 21 Units',
      'This document certifies active student enrollment.',
    ]
  );
  createSampleSvgPngFallback(
    path.join(UPLOADS_DIR, 'payments', 'sample-proof-gcash.pdf'),
    'GCASH PAYMENT RECEIPT (SAMPLE)',
    [
      'Merchant: DORMLINK University Housing',
      'Reference No.: GC-9081273645',
      'Amount Paid: PHP 3,500.00',
      'Date: Recent Billing Cycle',
      'Status: Completed',
    ]
  );

  // Seed Users (FR-01 to FR-08)
  const insertUser = db.prepare(`
    INSERT INTO users (username, password_hash, full_name, email, student_id_number, phone, role, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const adminId = Number(insertUser.run('admin', hashPassword('admin123'), 'System Administrator', 'admin@dormlink.edu.ph', null, '0917-000-0001', 'admin', 'active').lastInsertRowid);
  const managerId = Number(insertUser.run('manager', hashPassword('manager123'), 'Rowena M. Dynaque', 'manager@dormlink.edu.ph', null, '0917-100-2001', 'manager', 'active').lastInsertRowid);
  const maint1Id = Number(insertUser.run('maintenance', hashPassword('maint123'), 'Ramon Villanueva', 'ramon.maint@dormlink.edu.ph', null, '0918-200-3001', 'maintenance', 'active').lastInsertRowid);
  const maint2Id = Number(insertUser.run('maint_elena', hashPassword('maint123'), 'Elena Mendoza', 'elena.maint@dormlink.edu.ph', null, '0918-200-3002', 'maintenance', 'active').lastInsertRowid);

  // Students
  const s1Id = Number(insertUser.run('student', hashPassword('student123'), 'Stephen Jay D. Manigos', 'stephen.manigos@dormlink.edu.ph', '2024-00101', '0919-301-1001', 'student', 'active').lastInsertRowid);
  const s2Id = Number(insertUser.run('niko', hashPassword('student123'), 'Niko Castro', 'niko.castro@dormlink.edu.ph', '2024-00102', '0919-301-1002', 'student', 'active').lastInsertRowid);
  const s3Id = Number(insertUser.run('feliciano', hashPassword('student123'), 'Feliciano Mallari', 'feliciano.mallari@dormlink.edu.ph', '2024-00103', '0919-301-1003', 'student', 'active').lastInsertRowid);
  const s4Id = Number(insertUser.run('jofel', hashPassword('student123'), 'Jofel Manangot', 'jofel.manangot@dormlink.edu.ph', '2024-00104', '0919-301-1004', 'student', 'active').lastInsertRowid);
  const s5Id = Number(insertUser.run('claire', hashPassword('student123'), 'Claire Santos', 'claire.santos@dormlink.edu.ph', '2024-00105', '0919-301-1005', 'student', 'active').lastInsertRowid);
  const s6Id = Number(insertUser.run('paolo', hashPassword('student123'), 'Paolo Reyes', 'paolo.reyes@dormlink.edu.ph', '2024-00106', '0919-301-1006', 'student', 'active').lastInsertRowid);
  // Deactivated student account to demonstrate BR-09
  insertUser.run('former_student', hashPassword('student123'), 'Mark Lim (Alumni)', 'mark.lim@dormlink.edu.ph', '2021-00988', '0919-301-9999', 'student', 'inactive');

  // Seed Rooms (FR-12 to FR-16)
  const insertRoom = db.prepare(`
    INSERT INTO rooms (building, room_number, room_type, bed_capacity, monthly_rate, status, floor, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const r101 = Number(insertRoom.run('Acacia Hall', '101', 'Single', 1, 5500, 'Available', '1st Floor', 'Quiet private room with study desk, AC, and private bath.').lastInsertRowid);
  const r102 = Number(insertRoom.run('Acacia Hall', '102', 'Double', 2, 3500, 'Available', '1st Floor', 'Twin-sharing room with lockers, AC, and ceiling fan.').lastInsertRowid);
  const r201 = Number(insertRoom.run('Acacia Hall', '201', 'Double', 2, 3500, 'Available', '2nd Floor', 'Corner double room overlooking the courtyard.').lastInsertRowid);
  const r202 = Number(insertRoom.run('Acacia Hall', '202', 'Quad', 4, 2400, 'Available', '2nd Floor', 'Four-bed student room with shared study area.').lastInsertRowid);
  const m101 = Number(insertRoom.run('Molave Residence', '101', 'Double', 2, 3800, 'Available', '1st Floor', 'Newly renovated double room near the study lounge.').lastInsertRowid);
  const m102 = Number(insertRoom.run('Molave Residence', '102', 'Quad', 4, 2500, 'Available', '1st Floor', 'Spacious quad room with individual reading lamps.').lastInsertRowid);
  const m201 = Number(insertRoom.run('Molave Residence', '201', 'Dormitory', 6, 1800, 'Available', '2nd Floor', 'Six-bed dormitory room with locker cabinets.').lastInsertRowid);
  insertRoom.run('Narra Wing', '301', 'Double', 2, 3200, 'Under Maintenance', '3rd Floor', 'Undergoing plumbing and repainting maintenance.');
  const n302 = Number(insertRoom.run('Narra Wing', '302', 'Single', 1, 5200, 'Available', '3rd Floor', 'Top-floor single suite with balcony.').lastInsertRowid);

  // Dates relative to today so Overdue/Current checks always look realistic
  const today = new Date();
  const fmtDate = (d: Date) => d.toISOString().slice(0, 10);
  const addDays = (days: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() + days);
    return fmtDate(d);
  };
  const currentMonth = fmtDate(today).slice(0, 7);
  const prevDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevMonth = fmtDate(prevDate).slice(0, 7);
  const twoMonthsAgoDate = new Date(today.getFullYear(), today.getMonth() - 2, 1);
  const twoMonthsAgo = fmtDate(twoMonthsAgoDate).slice(0, 7);

  // Seed Applications (FR-17 to FR-24)
  const insertApp = db.prepare(`
    INSERT INTO applications (
      student_id, preferred_room_type, intended_start_date, intended_end_date, notes,
      school_id_file, school_id_name, coe_file, coe_name,
      status, assigned_room_id, rejection_reason, reviewed_by, reviewed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const app1 = Number(insertApp.run(
    s1Id, 'Double', addDays(-75), addDays(180), 'Prefers quiet roommate for BSIT capstone work.',
    'sample-school-id.pdf', 'stephen_school_id.pdf', 'sample-coe.pdf', 'stephen_coe.pdf',
    'Approved', r102, null, managerId, addDays(-70), addDays(-75)
  ).lastInsertRowid);

  const app2 = Number(insertApp.run(
    s2Id, 'Double', addDays(-75), addDays(180), 'Requested ground floor near study hall.',
    'sample-school-id.pdf', 'niko_school_id.pdf', 'sample-coe.pdf', 'niko_coe.pdf',
    'Approved', r102, null, managerId, addDays(-70), addDays(-74)
  ).lastInsertRowid);

  const app3 = Number(insertApp.run(
    s3Id, 'Single', addDays(-60), addDays(180), 'Single room requested for night study schedule.',
    'sample-school-id.pdf', 'feliciano_school_id.pdf', 'sample-coe.pdf', 'feliciano_coe.pdf',
    'Approved', r101, null, managerId, addDays(-56), addDays(-60)
  ).lastInsertRowid);

  const app4 = Number(insertApp.run(
    s4Id, 'Quad', addDays(-10), addDays(210), 'Approved and awaiting check-in this week.',
    'sample-school-id.pdf', 'jofel_school_id.pdf', 'sample-coe.pdf', 'jofel_coe.pdf',
    'Approved', r202, null, managerId, addDays(-2), addDays(-8)
  ).lastInsertRowid);

  insertApp.run(
    s5Id, 'Double', addDays(7), addDays(200), 'Looking for a bright double room for 2nd semester.',
    'sample-school-id.pdf', 'claire_school_id.pdf', 'sample-coe.pdf', 'claire_coe.pdf',
    'Pending', null, null, null, null, addDays(-2)
  );

  insertApp.run(
    s6Id, 'Dormitory', addDays(-20), addDays(160), 'Submitted incomplete requirements previously.',
    'sample-school-id.pdf', 'paolo_school_id.pdf', null, null,
    'Rejected', null, 'Missing Certificate of Enrollment (COE) for the current semester. Please re-apply with complete documents.', managerId, addDays(-14), addDays(-18)
  );

  // Seed Occupancies (FR-25 to FR-29)
  const insertOcc = db.prepare(`
    INSERT INTO occupancies (student_id, application_id, room_id, check_in_date, check_out_date, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const occ1 = Number(insertOcc.run(s1Id, app1, r102, addDays(-68), null, 'Checked In').lastInsertRowid);
  const occ2 = Number(insertOcc.run(s2Id, app2, r102, addDays(-67), null, 'Checked In').lastInsertRowid);
  const occ3 = Number(insertOcc.run(s3Id, app3, r101, addDays(-54), null, 'Checked In').lastInsertRowid);
  // Approved but NOT yet checked in (demonstrates BR-05 check-in workflow!)
  insertOcc.run(s4Id, app4, r202, null, null, 'Assigned');

  // Sync room statuses (r101 & r102 become Full!)
  for (const rid of [r101, r102, r201, r202, m101, m102, m201, n302]) {
    syncRoomStatus(rid);
  }

  // Seed Bills (FR-30, FR-31, FR-36)
  const insertBill = db.prepare(`
    INSERT INTO bills (student_id, occupancy_id, room_id, billing_month, amount_due, due_date, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const b1Prev = Number(insertBill.run(s1Id, occ1, r102, prevMonth, 3500, addDays(-25), 'Paid', managerId).lastInsertRowid);
  const b1Curr = Number(insertBill.run(s1Id, occ1, r102, currentMonth, 3500, addDays(10), 'Unpaid', managerId).lastInsertRowid);
  const b2Two = Number(insertBill.run(s2Id, occ2, r102, twoMonthsAgo, 3500, addDays(-55), 'Paid', managerId).lastInsertRowid);
  const b2Prev = Number(insertBill.run(s2Id, occ2, r102, prevMonth, 3500, addDays(-15), 'Unpaid', managerId).lastInsertRowid); // will become Overdue (7+ days past due!)
  const b3Prev = Number(insertBill.run(s3Id, occ3, r101, prevMonth, 5500, addDays(-20), 'Paid', managerId).lastInsertRowid);
  const b3Curr = Number(insertBill.run(s3Id, occ3, r101, currentMonth, 5500, addDays(10), 'Partial', managerId).lastInsertRowid);

  // Seed Payment Proofs (FR-32, FR-33)
  const insertProof = db.prepare(`
    INSERT INTO payment_proofs (bill_id, student_id, file_path, original_name, reference_note, claimed_amount, payment_method, status, review_note, reviewed_by, reviewed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const p1Proof = Number(insertProof.run(b1Prev, s1Id, 'sample-proof-gcash.pdf', 'stephen_gcash_prev.pdf', 'GC-1029384756', 3500, 'GCash', 'Verified', 'Verified via GCash reference.', managerId, addDays(-26)).lastInsertRowid);
  // Pending proof awaiting Dorm Manager verification!
  insertProof.run(b1Curr, s1Id, 'sample-proof-gcash.pdf', 'stephen_gcash_curr.pdf', 'GC-9081273645', 3500, 'GCash', 'Pending', null, null, null);

  // Seed Verified Payments with Immutable Receipt Numbers (FR-34, FR-35, BR-12)
  const insertPayment = db.prepare(`
    INSERT INTO payments (bill_id, student_id, proof_id, amount, payment_date, payment_method, receipt_number, reference_number, notes, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const year = today.getFullYear();
  insertPayment.run(b1Prev, s1Id, p1Proof, 3500, addDays(-26), 'GCash', `RCP-${year}-00001`, 'GC-1029384756', 'Verified proof of payment.', managerId);
  insertPayment.run(b2Two, s2Id, null, 3500, addDays(-56), 'Cash', `RCP-${year}-00002`, null, 'Walk-in cash payment at dorm office.', managerId);
  insertPayment.run(b3Prev, s3Id, null, 5500, addDays(-22), 'Bank Transfer', `RCP-${year}-00003`, 'BPI-772391', 'Full monthly rent payment.', managerId);
  insertPayment.run(b3Curr, s3Id, null, 2500, addDays(-3), 'Maya', `RCP-${year}-00004`, 'MAYA-88412', 'Partial payment — balance PHP 3,000.00.', managerId);

  // Refresh overdue bills (b2Prev becomes Overdue)
  refreshOverdueBills();

  // Seed Maintenance Requests (FR-38 to FR-42, BR-10)
  const insertMaint = db.prepare(`
    INSERT INTO maintenance_requests (student_id, room_id, category, description, priority, status, assigned_to, assigned_by, assigned_at, staff_notes, completed_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertMaint.run(s1Id, r102, 'Electrical', 'Ceiling light near study desk flickers intermittently.', 'High', 'In Progress', maint1Id, managerId, addDays(-2), 'Ordered LED tube replacement; scheduled for today.', null, addDays(-3));
  insertMaint.run(s2Id, r102, 'Plumbing', 'Bathroom faucet has a slow drip even when fully closed.', 'Normal', 'Assigned', maint1Id, managerId, addDays(-1), null, null, addDays(-2));
  insertMaint.run(s3Id, r101, 'Air Conditioning', 'AC unit needs routine filter cleaning and cooling check.', 'Normal', 'Completed', maint2Id, managerId, addDays(-12), 'Cleaned filter and flushed drain line. Cooling restored.', addDays(-10), addDays(-14));
  insertMaint.run(s3Id, r101, 'Furniture', 'Closet hinge on left door feels loose.', 'Low', 'Open', null, null, null, null, null, addDays(-1));

  // Seed Visitors (FR-43, FR-44, BR-11)
  const insertVisitor = db.prepare(`
    INSERT INTO visitors (visitor_name, purpose, contact_number, resident_id, room_id, visit_date, time_in, time_out, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertVisitor.run('Carlos Manigos', 'Family visit & dropping off groceries', '0917-555-0192', s1Id, r102, fmtDate(today), '14:15', null, managerId);
  insertVisitor.run('Andrea Castro', 'Academic group project notes', '0920-444-8821', s2Id, r102, fmtDate(today), '10:00', '12:30', managerId);
  insertVisitor.run('Luis Mallari', 'Parent visit', '0918-777-3100', s3Id, r101, addDays(-1), '16:00', '18:10', managerId);

  // Seed Announcements (FR-45, FR-46)
  const insertAnn = db.prepare(`
    INSERT INTO announcements (title, message, category, is_pinned, posted_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertAnn.run(
    'Water Tank Maintenance Schedule',
    'Please be advised that Acacia Hall will have a scheduled water interruption this Saturday from 8:00 AM to 12:00 PM for routine tank cleaning. Residents are encouraged to store sufficient water beforehand.',
    'Maintenance',
    1,
    managerId,
    addDays(-2)
  );
  insertAnn.run(
    'Quiet Hours Reminder — Midterm Exams',
    'In support of upcoming midterm examinations, strict quiet hours from 9:00 PM to 6:00 AM are observed across all buildings. Kindly keep corridor noise to a minimum.',
    'Policy',
    0,
    managerId,
    addDays(-5)
  );
  insertAnn.run(
    'Monthly Billing Reminder',
    'Monthly dormitory invoices are issued on the 1st of each month. Bills unpaid 7 days after the due date are automatically marked Overdue. Please upload your proof of payment through the Billing page.',
    'Billing',
    0,
    managerId,
    addDays(-8)
  );

  // Seed Rule Violation (FR-47 - Could requirement)
  db.prepare(`
    INSERT INTO rule_violations (resident_id, violation_date, category, severity, description, action_taken, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    s2Id,
    addDays(-6),
    'Noise / Quiet Hours',
    'Warning',
    'Loud speaker usage observed after 10:30 PM during quiet hours.',
    'Issued first verbal and written warning.',
    managerId
  );

  // Seed Notifications (FR-24, FR-42)
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, type, link, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertNotif.run(s1Id, 'Application Approved', 'Your dormitory application has been approved and assigned to Acacia Hall - Room 102.', 'success', '/applications', 0, addDays(-70));
  insertNotif.run(s3Id, 'Maintenance Request Completed', 'Your request for Air Conditioning in Acacia Hall - Room 101 has been marked Completed.', 'success', '/maintenance', 0, addDays(-10));
  insertNotif.run(s6Id, 'Application Rejected', 'Your dormitory application was rejected: Missing Certificate of Enrollment (COE).', 'error', '/applications', 0, addDays(-14));

  // Seed Activity Logs (FR-11)
  const insertLog = db.prepare(`
    INSERT INTO activity_logs (user_id, user_name, user_role, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertLog.run(adminId, 'System Administrator', 'admin', 'SYSTEM_INIT', 'system', null, 'DORMLINK database initialized with seed records.', addDays(-75));
  insertLog.run(managerId, 'Rowena M. Dynaque', 'manager', 'APPROVE_APPLICATION', 'application', app1, 'Approved application #1 and assigned Acacia Hall Room 102.', addDays(-70));
  insertLog.run(managerId, 'Rowena M. Dynaque', 'manager', 'CHECK_IN_RESIDENT', 'occupancy', occ1, 'Checked in Stephen Jay D. Manigos to Acacia Hall Room 102.', addDays(-68));
  insertLog.run(managerId, 'Rowena M. Dynaque', 'manager', 'VERIFY_PAYMENT', 'payment', 1, `Verified GCash payment and issued receipt RCP-${year}-00001.`, addDays(-26));
  insertLog.run(maint2Id, 'Elena Mendoza', 'maintenance', 'UPDATE_MAINTENANCE_STATUS', 'maintenance', 3, 'Marked maintenance request #3 as Completed.', addDays(-10));
  insertLog.run(managerId, 'Rowena M. Dynaque', 'manager', 'POST_ANNOUNCEMENT', 'announcement', 1, 'Posted announcement: Water Tank Maintenance Schedule.', addDays(-2));
}

// Allow direct execution via `npm run seed`
const isDirectRun = process.argv[1] && process.argv[1].endsWith('seed.ts');
if (isDirectRun) {
  const force = process.argv.includes('--reset');
  seedDatabase(force);
  console.log(force ? 'Database reset and seeded.' : 'Database seeded (if empty).');
}

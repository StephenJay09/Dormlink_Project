import path from 'node:path';
import fs from 'node:fs';
import { Router } from 'express';
import { z } from 'zod';
import {
  db,
  UPLOADS_DIR,
  generateReceiptNumber,
  normalizeRow,
  normalizeRows,
  recalculateBillStatus,
  refreshOverdueBills,
  runTransaction,
} from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { createNotification, createUploader, isValidDateStr, isValidMonthStr, logActivity } from '../utils.js';

const router = Router();
const uploadProof = createUploader('payments');

// Helper: attach paid_amount, remaining_balance, and proofs to bill rows
function enrichBills(rows: any[]) {
  return rows.map((b) => {
    const paid = Number(b.paid_amount ?? 0);
    const amountDue = Number(b.amount_due ?? 0);
    const remaining = Math.max(0, Math.round((amountDue - paid) * 100) / 100);
    const proofs = normalizeRows(
      db
        .prepare(
          `SELECT pp.*, rv.full_name AS reviewed_by_name
           FROM payment_proofs pp
           LEFT JOIN users rv ON rv.id = pp.reviewed_by
           WHERE pp.bill_id = ?
           ORDER BY pp.id DESC`
        )
        .all(b.id) as any[]
    );
    return { ...b, paid_amount: paid, remaining_balance: remaining, proofs };
  });
}

// FR-31: List bills (Manager/Admin sees all; Student sees own)
router.get('/bills', requireAuth, requireRole('admin', 'manager', 'student'), (req, res) => {
  // Always keep Overdue status up-to-date (FR-36)
  refreshOverdueBills();

  const { status, month, student_id } = req.query;
  const conditions: string[] = [];
  const params: any[] = [];

  if (req.user!.role === 'student') {
    conditions.push('b.student_id = ?');
    params.push(req.user!.id);
  } else if (student_id && typeof student_id === 'string' && student_id !== 'all') {
    conditions.push('b.student_id = ?');
    params.push(Number(student_id));
  }

  if (status && typeof status === 'string' && status !== 'all') {
    conditions.push('b.status = ?');
    params.push(status);
  }
  if (month && typeof month === 'string' && month !== 'all') {
    conditions.push('b.billing_month = ?');
    params.push(month);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = normalizeRows(
    db
      .prepare(
        `SELECT b.*,
                u.full_name AS student_name, u.student_id_number, u.email AS student_email,
                r.building, r.room_number,
                COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.bill_id = b.id), 0) AS paid_amount
         FROM bills b
         JOIN users u ON u.id = b.student_id
         JOIN rooms r ON r.id = b.room_id
         ${where}
         ORDER BY b.billing_month DESC, b.id DESC`
      )
      .all(...params) as any[]
  );

  res.json({ bills: enrichBills(rows) });
});

// FR-30 & BR-06: Dorm Manager generates monthly bills for all currently checked-in residents
router.post('/bills/generate', requireAuth, requireRole('manager'), (req, res) => {
  const schema = z.object({
    billing_month: z.string().refine(isValidMonthStr, 'Billing month must be in YYYY-MM format'),
    due_date: z.string().refine(isValidDateStr, 'Due date must be in YYYY-MM-DD format'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid billing parameters.' });
    return;
  }

  const { billing_month, due_date } = parsed.data;
  const activeOccupancies = normalizeRows(
    db
      .prepare(
        `SELECT o.id AS occupancy_id, o.student_id, o.room_id, r.monthly_rate, u.full_name
         FROM occupancies o
         JOIN rooms r ON r.id = o.room_id
         JOIN users u ON u.id = o.student_id
         WHERE o.status = 'Checked In' AND u.status = 'active'`
      )
      .all() as any[]
  );

  if (activeOccupancies.length === 0) {
    res.status(400).json({ error: 'There are no currently checked-in residents to bill.' });
    return;
  }

  let created = 0;
  let skipped = 0;

  runTransaction(() => {
    const checkStmt = db.prepare(
      `SELECT id FROM bills WHERE student_id = ? AND billing_month = ?`
    );
    const insertStmt = db.prepare(
      `INSERT INTO bills (student_id, occupancy_id, room_id, billing_month, amount_due, due_date, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'Unpaid', ?)`
    );

    for (const occ of activeOccupancies) {
      // BR-06: One bill per resident per billing month
      const exists = checkStmt.get(occ.student_id, billing_month);
      if (exists) {
        skipped++;
        continue;
      }
      insertStmt.run(
        occ.student_id,
        occ.occupancy_id,
        occ.room_id,
        billing_month,
        occ.monthly_rate,
        due_date,
        req.user!.id
      );
      created++;
      createNotification({
        userId: occ.student_id,
        title: `New Monthly Bill (${billing_month})`,
        message: `Your dormitory bill for ${billing_month} of PHP ${Number(occ.monthly_rate).toLocaleString('en-PH', { minimumFractionDigits: 2 })} is due on ${due_date}.`,
        type: 'info',
        link: '/billing',
      });
    }

    refreshOverdueBills();

    logActivity({
      user: req.user,
      action: 'GENERATE_MONTHLY_BILLS',
      entityType: 'bill',
      details: `Generated ${created} bill(s) for ${billing_month} (skipped ${skipped} duplicate(s) per BR-06). Due date: ${due_date}.`,
    });
  });

  res.status(201).json({
    message: `Generated ${created} bill(s) for ${billing_month}. Skipped ${skipped} resident(s) who already had a bill for this month (BR-06).`,
    created,
    skipped,
  });
});

// FR-36: Manual trigger to refresh overdue bills
router.post('/bills/refresh-overdue', requireAuth, requireRole('manager', 'admin'), (req, res) => {
  const count = refreshOverdueBills();
  logActivity({
    user: req.user,
    action: 'REFRESH_OVERDUE_BILLS',
    entityType: 'bill',
    details: `Marked ${count} bill(s) as Overdue (unpaid 7+ days after due date).`,
  });
  res.json({ message: `Checked all bills: ${count} newly marked Overdue.`, count });
});

// FR-32: Student uploads proof of payment for a selected bill
router.post(
  '/bills/:id/proof',
  requireAuth,
  requireRole('student'),
  (req, res, next) => {
    uploadProof.single('proof')(req, res, (err: any) => {
      if (err) {
        res.status(400).json({ error: err.message || 'Proof upload failed.' });
        return;
      }
      next();
    });
  },
  (req, res) => {
    const billId = Number(req.params.id);
    const bill = normalizeRow(db.prepare(`SELECT * FROM bills WHERE id = ?`).get(billId) as any);
    if (!bill) {
      res.status(404).json({ error: 'Bill not found.' });
      return;
    }
    if (bill.student_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only upload proof of payment for your own bills.' });
      return;
    }
    if (bill.status === 'Paid') {
      res.status(400).json({ error: 'This bill is already fully paid.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please attach a proof of payment file (JPG, PNG, or PDF, max 5 MB).' });
      return;
    }

    const claimedAmount = req.body.claimed_amount ? Number(req.body.claimed_amount) : null;
    const paymentMethod = typeof req.body.payment_method === 'string' ? req.body.payment_method.trim() : 'GCash';
    const referenceNote = typeof req.body.reference_note === 'string' ? req.body.reference_note.trim() : null;

    const result = db
      .prepare(
        `INSERT INTO payment_proofs (bill_id, student_id, file_path, original_name, reference_note, claimed_amount, payment_method, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')`
      )
      .run(
        billId,
        req.user!.id,
        req.file.filename,
        req.file.originalname,
        referenceNote,
        claimedAmount && claimedAmount > 0 ? claimedAmount : null,
        paymentMethod
      );

    logActivity({
      user: req.user,
      action: 'UPLOAD_PAYMENT_PROOF',
      entityType: 'payment_proof',
      entityId: Number(result.lastInsertRowid),
      details: `Uploaded proof of payment for bill #${billId} (${bill.billing_month}).`,
    });

    res.status(201).json({ message: 'Proof of payment submitted for Dorm Manager verification.' });
  }
);

// Secure preview/download of uploaded proof of payment
router.get('/proofs/files/:filename', requireAuth, requireRole('admin', 'manager', 'student'), (req, res) => {
  const safeName = path.basename(req.params.filename);
  if (req.user!.role === 'student') {
    const owned = db
      .prepare(`SELECT id FROM payment_proofs WHERE student_id = ? AND file_path = ?`)
      .get(req.user!.id, safeName);
    if (!owned) {
      res.status(403).json({ error: 'Access denied to this file.' });
      return;
    }
  }
  const filePath = path.join(UPLOADS_DIR, 'payments', safeName);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.sendFile(filePath);
});

// List pending payment proofs for quick Dorm Manager review (FR-33)
router.get('/proofs', requireAuth, requireRole('admin', 'manager'), (req, res) => {
  const { status } = req.query;
  const hasFilter = typeof status === 'string' && status !== 'all';
  const where = hasFilter ? 'WHERE pp.status = ?' : '';
  const params: string[] = hasFilter ? [status] : [];
  const proofs = normalizeRows(
    db
      .prepare(
        `SELECT pp.*, b.billing_month, b.amount_due, b.due_date, b.status AS bill_status,
                u.full_name AS student_name, u.student_id_number,
                r.building, r.room_number,
                COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.bill_id = b.id), 0) AS paid_amount
         FROM payment_proofs pp
         JOIN bills b ON b.id = pp.bill_id
         JOIN users u ON u.id = pp.student_id
         JOIN rooms r ON r.id = b.room_id
         ${where}
         ORDER BY CASE pp.status WHEN 'Pending' THEN 1 ELSE 2 END, pp.id DESC`
      )
      .all(...params) as any[]
  ).map((p) => ({
    ...p,
    remaining_balance: Math.max(0, Math.round((Number(p.amount_due) - Number(p.paid_amount)) * 100) / 100),
  }));

  res.json({ proofs });
});

// FR-33, FR-34, FR-35, BR-07, BR-12: Verify or reject uploaded proof of payment
router.post('/proofs/:id/review', requireAuth, requireRole('manager'), (req, res) => {
  const proofId = Number(req.params.id);
  const schema = z.object({
    decision: z.enum(['verify', 'reject']),
    review_note: z.string().trim().optional(),
    amount: z.coerce.number().positive().optional(),
    payment_date: z.string().refine(isValidDateStr, 'Valid date required').optional(),
    payment_method: z.string().trim().min(1).optional(),
    reference_number: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review input.' });
    return;
  }

  try {
    const out = runTransaction(() => {
      const proof = normalizeRow(
        db
          .prepare(
            `SELECT pp.*, b.billing_month, b.amount_due, u.full_name AS student_name
             FROM payment_proofs pp
             JOIN bills b ON b.id = pp.bill_id
             JOIN users u ON u.id = pp.student_id
             WHERE pp.id = ?`
          )
          .get(proofId) as any
      );
      if (!proof) throw Object.assign(new Error('Payment proof not found.'), { statusCode: 404 });
      if (proof.status !== 'Pending') {
        throw Object.assign(new Error(`Proof has already been ${proof.status}.`), { statusCode: 400 });
      }

      if (parsed.data.decision === 'reject') {
        const note = parsed.data.review_note?.trim() || 'Proof of payment could not be verified.';
        db.prepare(
          `UPDATE payment_proofs SET status = 'Rejected', review_note = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?`
        ).run(note, req.user!.id, proofId);

        createNotification({
          userId: proof.student_id,
          title: 'Payment Proof Rejected',
          message: `Your proof of payment for ${proof.billing_month} was rejected. Note: ${note}`,
          type: 'error',
          link: '/billing',
        });

        logActivity({
          user: req.user,
          action: 'REJECT_PAYMENT_PROOF',
          entityType: 'payment_proof',
          entityId: proofId,
          details: `Rejected proof #${proofId} for ${proof.student_name} (${proof.billing_month}). Note: ${note}`,
        });

        return { status: 'Rejected' };
      }

      // Verify & record immutable receipt (BR-07, BR-12)
      const amount = parsed.data.amount ?? Number(proof.claimed_amount || proof.amount_due);
      const paymentDate = parsed.data.payment_date || new Date().toISOString().slice(0, 10);
      const method = parsed.data.payment_method || proof.payment_method || 'GCash';
      const refNum = parsed.data.reference_number || proof.reference_note || null;
      const receiptNumber = generateReceiptNumber();

      db.prepare(
        `UPDATE payment_proofs SET status = 'Verified', review_note = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?`
      ).run(parsed.data.review_note || 'Verified and recorded.', req.user!.id, proofId);

      const payRes = db
        .prepare(
          `INSERT INTO payments (bill_id, student_id, proof_id, amount, payment_date, payment_method, receipt_number, reference_number, notes, recorded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          proof.bill_id,
          proof.student_id,
          proofId,
          amount,
          paymentDate,
          method,
          receiptNumber,
          refNum,
          parsed.data.review_note || 'Verified uploaded proof of payment.',
          req.user!.id
        );

      const billSummary = recalculateBillStatus(proof.bill_id);

      createNotification({
        userId: proof.student_id,
        title: 'Payment Verified',
        message: `Your payment of PHP ${amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })} for ${proof.billing_month} has been verified. Receipt No.: ${receiptNumber}.`,
        type: 'success',
        link: '/billing',
      });

      logActivity({
        user: req.user,
        action: 'VERIFY_PAYMENT_PROOF',
        entityType: 'payment',
        entityId: Number(payRes.lastInsertRowid),
        details: `Verified proof #${proofId} for ${proof.student_name}: PHP ${amount} (${method}). Receipt ${receiptNumber}. Bill status: ${billSummary.status}.`,
      });

      return { status: 'Verified', receipt_number: receiptNumber, bill: billSummary };
    });

    res.json({
      message:
        out.status === 'Verified'
          ? `Payment verified and receipt ${out.receipt_number} generated.`
          : 'Proof of payment rejected.',
      ...out,
    });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to review payment proof.' });
  }
});

// FR-34, FR-35, BR-07, BR-12: Dorm Manager records a payment directly
router.post('/payments', requireAuth, requireRole('manager'), (req, res) => {
  const schema = z.object({
    bill_id: z.coerce.number().int().positive('Select a bill'),
    amount: z.coerce.number().positive('Payment amount must be greater than zero'),
    payment_date: z.string().refine(isValidDateStr, 'Valid payment date (YYYY-MM-DD) is required'),
    payment_method: z.enum(['Cash', 'GCash', 'Maya', 'Bank Transfer', 'Check', 'Other']),
    reference_number: z.string().trim().optional(),
    notes: z.string().trim().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payment data.' });
    return;
  }

  try {
    const out = runTransaction(() => {
      const bill = normalizeRow(
        db
          .prepare(
            `SELECT b.*, u.full_name AS student_name
             FROM bills b JOIN users u ON u.id = b.student_id WHERE b.id = ?`
          )
          .get(parsed.data.bill_id) as any
      );
      if (!bill) throw Object.assign(new Error('Bill not found.'), { statusCode: 404 });

      const receiptNumber = generateReceiptNumber();
      const payRes = db
        .prepare(
          `INSERT INTO payments (bill_id, student_id, amount, payment_date, payment_method, receipt_number, reference_number, notes, recorded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          bill.id,
          bill.student_id,
          parsed.data.amount,
          parsed.data.payment_date,
          parsed.data.payment_method,
          receiptNumber,
          parsed.data.reference_number || null,
          parsed.data.notes || null,
          req.user!.id
        );

      const paymentId = Number(payRes.lastInsertRowid);
      const billSummary = recalculateBillStatus(bill.id);

      createNotification({
        userId: bill.student_id,
        title: 'Payment Recorded',
        message: `A payment of PHP ${parsed.data.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })} for ${bill.billing_month} was recorded. Receipt No.: ${receiptNumber}.`,
        type: 'success',
        link: '/billing',
      });

      logActivity({
        user: req.user,
        action: 'RECORD_PAYMENT',
        entityType: 'payment',
        entityId: paymentId,
        details: `Recorded payment of PHP ${parsed.data.amount} (${parsed.data.payment_method}) for ${bill.student_name} (${bill.billing_month}). Receipt: ${receiptNumber}.`,
      });

      const payment = normalizeRow(
        db.prepare(`SELECT * FROM payments WHERE id = ?`).get(paymentId) as any
      );
      return { payment, receipt_number: receiptNumber, bill: billSummary };
    });

    res.status(201).json({
      message: `Payment recorded. Receipt ${out.receipt_number} generated.`,
      ...out,
    });
  } catch (err: any) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to record payment.' });
  }
});

// FR-35 & FR-37: Payment history & receipts (Manager/Admin sees all; Student sees own)
router.get('/payments', requireAuth, requireRole('admin', 'manager', 'student'), (req, res) => {
  const conditions: string[] = [];
  const params: any[] = [];
  if (req.user!.role === 'student') {
    conditions.push('p.student_id = ?');
    params.push(req.user!.id);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const payments = normalizeRows(
    db
      .prepare(
        `SELECT p.*,
                b.billing_month, b.amount_due,
                u.full_name AS student_name, u.student_id_number, u.email AS student_email,
                r.building, r.room_number,
                rec.full_name AS recorded_by_name
         FROM payments p
         JOIN bills b ON b.id = p.bill_id
         JOIN users u ON u.id = p.student_id
         JOIN rooms r ON r.id = b.room_id
         JOIN users rec ON rec.id = p.recorded_by
         ${where}
         ORDER BY p.payment_date DESC, p.id DESC`
      )
      .all(...params) as any[]
  );

  res.json({ payments });
});

// Note: Intentionally NO PUT/PATCH/DELETE endpoint for /payments/:id to enforce BR-12 (receipts are immutable!)

export default router;

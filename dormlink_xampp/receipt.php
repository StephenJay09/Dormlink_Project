<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_role(['admin','manager','student']);
$id = (int)($_GET['id'] ?? 0);
$pdo = get_db();

$stmt = $pdo->prepare(
    'SELECT p.*, b.billing_month, b.amount_due, u.full_name student_name, u.student_id_number,
            r.building, r.room_number, rec.full_name recorded_by_name
     FROM payments p
     JOIN bills b ON b.id = p.bill_id
     JOIN users u ON u.id = p.student_id
     JOIN rooms r ON r.id = b.room_id
     JOIN users rec ON rec.id = p.recorded_by
     WHERE p.id = ?'
);
$stmt->execute([$id]);
$p = $stmt->fetch();

if (!$p || ($user['role'] === 'student' && (int)$p['student_id'] !== (int)$user['id'])) {
    http_response_code(404);
    exit('Receipt not found.');
}

$pageTitle = 'Official Receipt';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head no-print">
  <div><h2>Official Payment Receipt</h2><p>Immutable system-generated receipt protected by MySQL triggers (FR-35, BR-12).</p></div>
  <div style="display:flex;gap:8px;">
    <a href="billing.php?tab=payments" class="btn btn-outline btn-sm">&larr; Back</a>
    <button type="button" class="btn btn-primary btn-sm" onclick="window.print()">&#128424; Print Receipt</button>
  </div>
</div>

<div class="receipt-shell">
  <div class="receipt-head">
    <div>
      <div style="font-size:20px;font-weight:800;letter-spacing:.3px;">DORMLINK</div>
      <div style="font-size:12px;color:#cbd5e1;">Dormitory Management Office</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:10px;text-transform:uppercase;color:#cbd5e1;">Receipt No.</div>
      <div class="receipt-num"><?= h($p['receipt_number']) ?></div>
    </div>
  </div>
  <div class="receipt-body">
    <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:1px dashed #cbd5e1;">
      <strong style="color:#047857;">&#10004; Payment Verified &amp; Recorded</strong>
      <span class="cell-sub"><?= format_date($p['payment_date']) ?></span>
    </div>

    <dl class="receipt-grid">
      <div><dt>Resident Name</dt><dd><?= h($p['student_name']) ?></dd></div>
      <div><dt>Student ID</dt><dd><?= h($p['student_id_number'] ?: '—') ?></dd></div>
      <div><dt>Room Assignment</dt><dd><?= h($p['building']) ?> — Rm <?= h($p['room_number']) ?></dd></div>
      <div><dt>Billing Month</dt><dd><?= h($p['billing_month']) ?></dd></div>
      <div><dt>Payment Method</dt><dd><?= h($p['payment_method']) ?></dd></div>
      <div><dt>Reference No.</dt><dd class="mono" style="font-size:12px;"><?= h($p['reference_number'] ?: 'N/A') ?></dd></div>
    </dl>

    <div class="receipt-total">
      <span style="font-weight:600;color:#475569;">Amount Paid</span>
      <strong class="tabular"><?= format_peso($p['amount']) ?></strong>
    </div>

    <?php if ($p['notes']): ?>
      <div class="alert alert-info" style="margin-top:14px;font-size:12px;"><strong>Notes:</strong> <?= h($p['notes']) ?></div>
    <?php endif; ?>

    <div style="display:flex;justify-content:space-between;margin-top:18px;padding-top:12px;border-top:1px solid #f1f5f9;font-size:11.5px;color:var(--muted);">
      <span>Recorded by: <?= h($p['recorded_by_name']) ?></span>
      <span style="color:#047857;font-weight:600;">&#128274; Immutable Receipt (BR-12)</span>
    </div>
  </div>
</div>
<?php include __DIR__ . '/includes/footer.php'; ?>

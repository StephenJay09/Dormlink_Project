<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_role(['admin','manager','student']);
$isStudent = $user['role'] === 'student';
$isManager = $user['role'] === 'manager';
$pdo = get_db();
refresh_overdue_bills();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = $_POST['action'] ?? '';

    if ($action === 'generate' && $isManager) {
        $month = trim($_POST['billing_month'] ?? '');
        $dueDate = trim($_POST['due_date'] ?? '');
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dueDate)) {
            set_flash('error', 'Enter a valid billing month (YYYY-MM) and due date.');
        } else {
            $active = $pdo->query(
                "SELECT o.id occ_id, o.student_id, o.room_id, r.monthly_rate
                 FROM occupancies o JOIN rooms r ON r.id = o.room_id JOIN users u ON u.id = o.student_id
                 WHERE o.status='Checked In' AND u.status='active'"
            )->fetchAll();
            $created = 0; $skipped = 0;
            $chk = $pdo->prepare('SELECT id FROM bills WHERE student_id=? AND billing_month=?');
            $ins = $pdo->prepare("INSERT INTO bills (student_id, occupancy_id, room_id, billing_month, amount_due, due_date, status, created_by) VALUES (?, ?, ?, ?, ?, ?, 'Unpaid', ?)");
            foreach ($active as $row) {
                $chk->execute([$row['student_id'], $month]);
                if ($chk->fetch()) { $skipped++; continue; } // BR-06
                $ins->execute([$row['student_id'], $row['occ_id'], $row['room_id'], $month, $row['monthly_rate'], $dueDate, $user['id']]);
                create_notification((int)$row['student_id'], "New Bill ({$month})", "Your dorm bill for {$month} of " . format_peso_plain($row['monthly_rate']) . " is due on {$dueDate}.", 'info', 'billing.php');
                $created++;
            }
            refresh_overdue_bills();
            log_activity('GENERATE_MONTHLY_BILLS', "Generated {$created} bill(s) for {$month} (skipped {$skipped} duplicate(s) per BR-06).", 'bill');
            set_flash('success', "Generated {$created} bill(s) for {$month}. Skipped {$skipped} duplicate(s) (BR-06).");
        }
        redirect('billing.php?tab=bills');
    } elseif ($action === 'refresh_overdue' && $isManager) {
        $n = refresh_overdue_bills();
        log_activity('REFRESH_OVERDUE_BILLS', "Marked {$n} bill(s) as Overdue (FR-36).", 'bill');
        set_flash('info', "Checked all bills: {$n} newly marked Overdue (7+ days past due).");
        redirect('billing.php?tab=bills');
    } elseif ($action === 'upload_proof' && $isStudent) {
        $billId = (int)($_POST['bill_id'] ?? 0);
        $bStmt = $pdo->prepare('SELECT * FROM bills WHERE id=? AND student_id=?');
        $bStmt->execute([$billId, $user['id']]);
        $bill = $bStmt->fetch();
        if (!$bill || $bill['status'] === 'Paid') {
            set_flash('error', 'Bill not found or already paid.');
        } else {
            $up = handle_upload($_FILES['proof'] ?? [], 'payments');
            if (!$up['ok']) {
                set_flash('error', $up['error']);
            } else {
                $amt = (float)($_POST['claimed_amount'] ?? $bill['amount_due']);
                $method = trim($_POST['payment_method'] ?? 'GCash');
                $ref = trim($_POST['reference_note'] ?? '');
                $pdo->prepare(
                    "INSERT INTO payment_proofs (bill_id, student_id, file_path, original_name, reference_note, claimed_amount, payment_method, status)
                     VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')"
                )->execute([$billId, $user['id'], $up['filename'], $up['original'], $ref ?: null, $amt > 0 ? $amt : null, $method]);
                log_activity('UPLOAD_PAYMENT_PROOF', "Uploaded proof of payment for bill #{$billId} ({$bill['billing_month']}).", 'payment_proof', (int)$pdo->lastInsertId());
                set_flash('success', 'Proof of payment uploaded and awaiting Dorm Manager verification.');
            }
        }
        redirect('billing.php?tab=bills');
    } elseif ($action === 'review_proof' && $isManager) {
        $proofId = (int)($_POST['proof_id'] ?? 0);
        $decision = $_POST['decision'] ?? 'reject';
        $note = trim($_POST['review_note'] ?? '');
        try {
            $pdo->beginTransaction();
            $pStmt = $pdo->prepare(
                'SELECT pp.*, b.billing_month, b.amount_due, u.full_name student_name
                 FROM payment_proofs pp JOIN bills b ON b.id = pp.bill_id JOIN users u ON u.id = pp.student_id
                 WHERE pp.id=? FOR UPDATE'
            );
            $pStmt->execute([$proofId]);
            $proof = $pStmt->fetch();
            if (!$proof || $proof['status'] !== 'Pending') throw new Exception('Payment proof not found or already reviewed.');

            if ($decision === 'reject') {
                $msg = $note ?: 'Proof of payment could not be verified.';
                $pdo->prepare("UPDATE payment_proofs SET status='Rejected', review_note=?, reviewed_by=?, reviewed_at=NOW() WHERE id=?")->execute([$msg, $user['id'], $proofId]);
                create_notification((int)$proof['student_id'], 'Payment Proof Rejected', "Proof for {$proof['billing_month']} rejected. Note: {$msg}", 'error', 'billing.php');
                log_activity('REJECT_PAYMENT_PROOF', "Rejected proof #{$proofId} for {$proof['student_name']}.", 'payment_proof', $proofId);
                set_flash('info', 'Proof of payment rejected.');
            } else {
                $amt = max(0.01, (float)($_POST['amount'] ?? $proof['claimed_amount'] ?? $proof['amount_due']));
                $pDate = $_POST['payment_date'] ?? date('Y-m-d');
                $method = trim($_POST['payment_method'] ?? $proof['payment_method'] ?? 'GCash');
                $refNum = trim($_POST['reference_number'] ?? $proof['reference_note'] ?? '');
                $rcp = generate_receipt_number();

                $pdo->prepare("UPDATE payment_proofs SET status='Verified', review_note=?, reviewed_by=?, reviewed_at=NOW() WHERE id=?")->execute([$note ?: 'Verified and recorded.', $user['id'], $proofId]);
                $pdo->prepare(
                    'INSERT INTO payments (bill_id, student_id, proof_id, amount, payment_date, payment_method, receipt_number, reference_number, notes, recorded_by)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([$proof['bill_id'], $proof['student_id'], $proofId, $amt, $pDate, $method, $rcp, $refNum ?: null, $note ?: 'Verified uploaded proof.', $user['id']]);
                recalculate_bill_status((int)$proof['bill_id']);
                create_notification((int)$proof['student_id'], 'Payment Verified', 'Payment of ' . format_peso_plain($amt) . " verified. Receipt: {$rcp}.", 'success', 'billing.php?tab=payments');
                log_activity('VERIFY_PAYMENT_PROOF', "Verified proof #{$proofId} ({$proof['student_name']}), issued {$rcp}.", 'payment', (int)$pdo->lastInsertId());
                set_flash('success', "Payment verified! Official receipt {$rcp} generated.");
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            set_flash('error', $e->getMessage());
        }
        redirect('billing.php?tab=proofs');
    } elseif ($action === 'record_payment' && $isManager) {
        $billId = (int)($_POST['bill_id'] ?? 0);
        $amt = (float)($_POST['amount'] ?? 0);
        $pDate = $_POST['payment_date'] ?? date('Y-m-d');
        $method = trim($_POST['payment_method'] ?? 'Cash');
        $refNum = trim($_POST['reference_number'] ?? '');
        $notes = trim($_POST['notes'] ?? '');
        if ($amt <= 0) {
            set_flash('error', 'Amount must be greater than zero.');
        } else {
            try {
                $pdo->beginTransaction();
                $bStmt = $pdo->prepare('SELECT b.*, u.full_name student_name FROM bills b JOIN users u ON u.id = b.student_id WHERE b.id=? FOR UPDATE');
                $bStmt->execute([$billId]);
                $bill = $bStmt->fetch();
                if (!$bill) throw new Exception('Bill not found.');
                $rcp = generate_receipt_number();
                $pdo->prepare(
                    'INSERT INTO payments (bill_id, student_id, amount, payment_date, payment_method, receipt_number, reference_number, notes, recorded_by)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([$billId, $bill['student_id'], $amt, $pDate, $method, $rcp, $refNum ?: null, $notes ?: null, $user['id']]);
                recalculate_bill_status($billId);
                create_notification((int)$bill['student_id'], 'Payment Recorded', 'Payment of ' . format_peso_plain($amt) . " recorded. Receipt: {$rcp}.", 'success', 'billing.php?tab=payments');
                log_activity('RECORD_PAYMENT', "Recorded {$method} payment of PHP {$amt} for {$bill['student_name']}. Receipt: {$rcp}.", 'payment', (int)$pdo->lastInsertId());
                $pdo->commit();
                set_flash('success', "Payment recorded! Official receipt {$rcp} generated.");
            } catch (Exception $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                set_flash('error', $e->getMessage());
            }
        }
        redirect('billing.php?tab=bills');
    }
}

$tab = $_GET['tab'] ?? 'bills';
if ($isStudent && $tab === 'proofs') $tab = 'bills';
$statusFilter = $_GET['status'] ?? 'all';

$conds = []; $params = [];
if ($isStudent) { $conds[] = 'b.student_id = ?'; $params[] = $user['id']; }
if ($statusFilter !== 'all') { $conds[] = 'b.status = ?'; $params[] = $statusFilter; }
$where = $conds ? 'WHERE ' . implode(' AND ', $conds) : '';

$bStmt = $pdo->prepare(
    "SELECT b.*, u.full_name student_name, u.student_id_number, r.building, r.room_number,
            COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.bill_id = b.id),0) paid_amount,
            (SELECT COUNT(*) FROM payment_proofs pp WHERE pp.bill_id = b.id AND pp.status='Pending') pending_proofs
     FROM bills b JOIN users u ON u.id = b.student_id JOIN rooms r ON r.id = b.room_id
     {$where} ORDER BY b.billing_month DESC, b.id DESC"
);
$bStmt->execute($params);
$bills = $bStmt->fetchAll();

$proofs = [];
$pendingProofCnt = 0;
if (!$isStudent) {
    $proofs = $pdo->query(
        "SELECT pp.*, b.billing_month, b.amount_due, u.full_name student_name, r.building, r.room_number,
                COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.bill_id = b.id),0) paid_amount
         FROM payment_proofs pp JOIN bills b ON b.id = pp.bill_id JOIN users u ON u.id = pp.student_id JOIN rooms r ON r.id = b.room_id
         ORDER BY FIELD(pp.status,'Pending','Verified','Rejected'), pp.id DESC"
    )->fetchAll();
    foreach ($proofs as $pr) if ($pr['status'] === 'Pending') $pendingProofCnt++;
}

$pConds = $isStudent ? 'WHERE p.student_id = ?' : '';
$pStmt = $pdo->prepare(
    "SELECT p.*, b.billing_month, u.full_name student_name, r.building, r.room_number
     FROM payments p JOIN bills b ON b.id = p.bill_id JOIN users u ON u.id = p.student_id JOIN rooms r ON r.id = b.room_id
     {$pConds} ORDER BY p.payment_date DESC, p.id DESC"
);
$pStmt->execute($isStudent ? [$user['id']] : []);
$payments = $pStmt->fetchAll();

$pageTitle = 'Billing & Payments';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div>
    <h2>Billing &amp; Payments</h2>
    <p><?= $isStudent ? 'View monthly bills, upload proof of payment, and view official immutable receipts (FR-31, FR-32, FR-35, FR-37).' : 'Generate monthly bills (BR-06), verify proofs (BR-07), record payments, and issue immutable receipts (BR-12).' ?></p>
  </div>
  <?php if ($isManager): ?>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <form method="post" style="display:inline;">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="refresh_overdue" />
        <button class="btn btn-outline btn-sm" type="submit">&#8635; Check Overdue (FR-36)</button>
      </form>
      <button class="btn btn-primary" type="button" onclick="openModal('genBillsModal')">+ Generate Monthly Bills</button>
    </div>
  <?php endif; ?>
</div>

<div class="tabs">
  <a href="billing.php?tab=bills" class="tab-link <?= $tab==='bills'?'active':'' ?>">Bills (<?= count($bills) ?>)</a>
  <?php if (!$isStudent): ?>
    <a href="billing.php?tab=proofs" class="tab-link <?= $tab==='proofs'?'active':'' ?>">Payment Proofs <?= $pendingProofCnt>0 ? '<span class="badge badge-amber" style="margin-left:4px;">'.$pendingProofCnt.'</span>' : '' ?></a>
  <?php endif; ?>
  <a href="billing.php?tab=payments" class="tab-link <?= $tab==='payments'?'active':'' ?>"><?= $isStudent ? 'Payment History & Receipts' : 'Payments & Receipts' ?> (<?= count($payments) ?>)</a>
</div>

<?php if ($tab === 'bills'): ?>
  <div class="pills">
    <?php foreach (['all'=>'All','Unpaid'=>'Unpaid','Partial'=>'Partial','Overdue'=>'Overdue','Paid'=>'Paid'] as $k=>$v): ?>
      <a href="billing.php?tab=bills&status=<?= $k ?>" class="pill <?= $statusFilter===$k?'active':'' ?>"><?= $v ?></a>
    <?php endforeach; ?>
  </div>
  <div class="card">
    <div class="table-wrap">
      <table>
        <thead><tr><th>Month</th><?php if (!$isStudent): ?><th>Resident</th><?php endif; ?><th>Room</th><th class="text-right">Amount Due</th><th class="text-right">Paid</th><th class="text-right">Balance</th><th>Due Date</th><th>Status</th><th class="text-right">Actions</th></tr></thead>
        <tbody>
          <?php if (empty($bills)): ?>
            <tr><td colspan="9" class="empty-state">No bills found.</td></tr>
          <?php else: foreach ($bills as $b):
            $paid = (float)$b['paid_amount'];
            $rem = max(0, round((float)$b['amount_due'] - $paid, 2));
          ?>
            <tr>
              <td class="mono" style="font-weight:700;"><?= h($b['billing_month']) ?></td>
              <?php if (!$isStudent): ?>
                <td><div class="cell-title"><?= h($b['student_name']) ?></div><div class="cell-sub"><?= h($b['student_id_number'] ?: '—') ?></div></td>
              <?php endif; ?>
              <td class="cell-sub"><?= h($b['building']) ?> Rm <?= h($b['room_number']) ?></td>
              <td class="text-right tabular"><?= format_peso($b['amount_due']) ?></td>
              <td class="text-right tabular" style="color:#047857;font-weight:600;"><?= format_peso($paid) ?></td>
              <td class="text-right tabular" style="font-weight:700;"><?= format_peso($rem) ?></td>
              <td class="cell-sub"><?= format_date($b['due_date']) ?></td>
              <td>
                <?= badge_html($b['status']) ?>
                <?php if ((int)$b['pending_proofs']>0): ?><div style="font-size:10px;color:#b45309;font-weight:700;margin-top:2px;">Proof pending</div><?php endif; ?>
              </td>
              <td class="text-right">
                <?php if ($isStudent && $b['status']!=='Paid'): ?>
                  <button type="button" class="btn btn-primary btn-sm" onclick="openUploadProof(<?= (int)$b['id'] ?>,'<?= h($b['billing_month']) ?>',<?= $rem ?>)">Upload Proof</button>
                <?php elseif ($isManager && $b['status']!=='Paid'): ?>
                  <button type="button" class="btn btn-success btn-sm" onclick="openRecordPay(<?= (int)$b['id'] ?>,'<?= h(addslashes($b['student_name'])) ?>','<?= h($b['billing_month']) ?>',<?= $rem ?>)">Record Payment</button>
                <?php endif; ?>
              </td>
            </tr>
          <?php endforeach; endif; ?>
        </tbody>
      </table>
    </div>
  </div>

<?php elseif ($tab === 'proofs' && !$isStudent): ?>
  <?php if (empty($proofs)): ?>
    <div class="card empty-state">No payment proofs uploaded yet.</div>
  <?php else: foreach ($proofs as $p):
    $rem = max(0, round((float)$p['amount_due'] - (float)$p['paid_amount'], 2));
  ?>
    <div class="card card-pad" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="mono" style="font-size:11px;font-weight:700;color:var(--muted);">PROOF #<?= (int)$p['id'] ?></span>
          <strong><?= h($p['student_name']) ?></strong>
          <?= badge_html($p['status']) ?>
        </div>
        <div class="cell-sub">Bill: <strong><?= h($p['billing_month']) ?></strong> (<?= h($p['building']) ?> Rm <?= h($p['room_number']) ?>) · Claimed: <strong><?= format_peso($p['claimed_amount'] ?? $p['amount_due']) ?></strong> · <?= h($p['payment_method'] ?: '—') ?> · Ref: <span class="mono"><?= h($p['reference_note'] ?: 'N/A') ?></span></div>
        <?php if ($p['review_note']): ?><div class="cell-sub" style="font-style:italic;">Note: <?= h($p['review_note']) ?></div><?php endif; ?>
        <div>
          <button type="button" class="btn btn-outline btn-sm" onclick="openFilePreview('Payment Proof — <?= h(addslashes($p['student_name'])) ?>','download.php?type=payments&file=<?= urlencode($p['file_path']) ?>','<?= h(pathinfo($p['file_path'], PATHINFO_EXTENSION)) ?>')">&#128196; View File: <?= h($p['original_name']) ?></button>
        </div>
      </div>
      <?php if ($isManager && $p['status']==='Pending'): ?>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-success btn-sm" onclick="openReviewProof(<?= (int)$p['id'] ?>,'verify','<?= h(addslashes($p['student_name'])) ?>',<?= (float)($p['claimed_amount'] ?: $rem) ?>,'<?= h($p['payment_method'] ?: 'GCash') ?>','<?= h(addslashes($p['reference_note'] ?? '')) ?>')">Verify &amp; Issue Receipt</button>
          <button type="button" class="btn btn-outline-danger btn-sm" onclick="openReviewProof(<?= (int)$p['id'] ?>,'reject','<?= h(addslashes($p['student_name'])) ?>',0,'','')">Reject</button>
        </div>
      <?php endif; ?>
    </div>
  <?php endforeach; endif; ?>

<?php else: ?>
  <div class="card">
    <div class="table-wrap">
      <table>
        <thead><tr><th>Receipt No.</th><th>Date</th><?php if (!$isStudent): ?><th>Resident</th><?php endif; ?><th>Month</th><th>Method</th><th class="text-right">Amount</th><th class="text-right">Receipt</th></tr></thead>
        <tbody>
          <?php if (empty($payments)): ?>
            <tr><td colspan="7" class="empty-state">No payments recorded yet.</td></tr>
          <?php else: foreach ($payments as $p): ?>
            <tr>
              <td class="mono" style="font-weight:700;color:var(--navy-800);"><?= h($p['receipt_number']) ?></td>
              <td class="cell-sub"><?= format_date($p['payment_date']) ?></td>
              <?php if (!$isStudent): ?>
                <td><div class="cell-title"><?= h($p['student_name']) ?></div><div class="cell-sub"><?= h($p['building']) ?> Rm <?= h($p['room_number']) ?></div></td>
              <?php endif; ?>
              <td class="mono" style="font-size:12px;"><?= h($p['billing_month']) ?></td>
              <td><?= h($p['payment_method']) ?></td>
              <td class="text-right tabular" style="color:#047857;font-weight:700;"><?= format_peso($p['amount']) ?></td>
              <td class="text-right"><a href="receipt.php?id=<?= (int)$p['id'] ?>" class="btn btn-outline btn-sm">View Receipt</a></td>
            </tr>
          <?php endforeach; endif; ?>
        </tbody>
      </table>
    </div>
  </div>
<?php endif; ?>

<!-- Modals -->
<div class="modal-overlay" id="genBillsModal" onclick="if(event.target===this) closeModal('genBillsModal')">
  <div class="modal modal-sm">
    <div class="modal-head"><div><h3>Generate Monthly Bills</h3><p>One bill per checked-in resident per month (BR-06).</p></div><button class="modal-close" onclick="closeModal('genBillsModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="generate" />
        <div class="form-group"><label>Billing Month *</label><input type="month" name="billing_month" class="input" required value="<?= date('Y-m') ?>" /></div>
        <div class="form-group"><label>Due Date *</label><input type="date" name="due_date" class="input" required value="<?= date('Y-m-15') ?>" /></div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('genBillsModal')">Cancel</button><button type="submit" class="btn btn-primary">Generate Bills</button></div>
      </form>
    </div>
  </div>
</div>

<div class="modal-overlay" id="uploadProofModal" onclick="if(event.target===this) closeModal('uploadProofModal')">
  <div class="modal">
    <div class="modal-head"><div><h3 id="upTitle">Upload Proof of Payment</h3><p>JPG, PNG, or PDF (max 5 MB).</p></div><button class="modal-close" onclick="closeModal('uploadProofModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post" enctype="multipart/form-data">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="upload_proof" />
        <input type="hidden" name="bill_id" id="up_bill_id" />
        <div class="form-grid">
          <div class="form-group"><label>Amount Paid (&#8369;) *</label><input type="number" step="0.01" min="1" name="claimed_amount" id="up_amount" class="input" required /></div>
          <div class="form-group"><label>Payment Method</label><select name="payment_method" class="input"><option>GCash</option><option>Maya</option><option>Bank Transfer</option><option>Cash</option></select></div>
        </div>
        <div class="form-group"><label>Reference Number / Note</label><input name="reference_note" class="input" placeholder="e.g. GC-123456789" /></div>
        <div class="form-group"><label>Proof File (JPG/PNG/PDF) *</label><input type="file" name="proof" class="input" required accept=".jpg,.jpeg,.png,.pdf" /></div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('uploadProofModal')">Cancel</button><button type="submit" class="btn btn-primary">Submit Proof</button></div>
      </form>
    </div>
  </div>
</div>

<div class="modal-overlay" id="reviewProofModal" onclick="if(event.target===this) closeModal('reviewProofModal')">
  <div class="modal">
    <div class="modal-head"><h3 id="rpTitle">Review Payment Proof</h3><button class="modal-close" onclick="closeModal('reviewProofModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="review_proof" />
        <input type="hidden" name="proof_id" id="rp_id" />
        <input type="hidden" name="decision" id="rp_decision" />
        <div id="rpVerifyFields">
          <div class="form-grid">
            <div class="form-group"><label>Verified Amount (&#8369;) *</label><input type="number" step="0.01" min="1" name="amount" id="rp_amount" class="input" /></div>
            <div class="form-group"><label>Payment Date *</label><input type="date" name="payment_date" class="input" value="<?= date('Y-m-d') ?>" /></div>
          </div>
          <div class="form-grid">
            <div class="form-group"><label>Method</label><select name="payment_method" id="rp_method" class="input"><option>GCash</option><option>Maya</option><option>Bank Transfer</option><option>Cash</option></select></div>
            <div class="form-group"><label>Reference No.</label><input name="reference_number" id="rp_ref" class="input" /></div>
          </div>
        </div>
        <div class="form-group"><label id="rpNoteLabel">Note</label><textarea name="review_note" rows="2" class="input"></textarea></div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('reviewProofModal')">Cancel</button><button type="submit" class="btn btn-success" id="rpSubmitBtn">Confirm</button></div>
      </form>
    </div>
  </div>
</div>

<div class="modal-overlay" id="recordPayModal" onclick="if(event.target===this) closeModal('recordPayModal')">
  <div class="modal">
    <div class="modal-head"><h3 id="payTitle">Record Payment</h3><button class="modal-close" onclick="closeModal('recordPayModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="record_payment" />
        <input type="hidden" name="bill_id" id="pay_bill_id" />
        <div class="form-grid">
          <div class="form-group"><label>Amount (&#8369;) *</label><input type="number" step="0.01" min="1" name="amount" id="pay_amount" class="input" required /></div>
          <div class="form-group"><label>Payment Date *</label><input type="date" name="payment_date" class="input" required value="<?= date('Y-m-d') ?>" /></div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Method *</label><select name="payment_method" class="input"><option>Cash</option><option>GCash</option><option>Maya</option><option>Bank Transfer</option><option>Check</option></select></div>
          <div class="form-group"><label>Reference No.</label><input name="reference_number" class="input" /></div>
        </div>
        <div class="form-group"><label>Notes</label><input name="notes" class="input" /></div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('recordPayModal')">Cancel</button><button type="submit" class="btn btn-success">Record &amp; Issue Receipt</button></div>
      </form>
    </div>
  </div>
</div>

<script>
function openUploadProof(billId, month, rem) {
  document.getElementById('up_bill_id').value = billId;
  document.getElementById('upTitle').textContent = 'Upload Proof — ' + month;
  document.getElementById('up_amount').value = rem;
  openModal('uploadProofModal');
}
function openReviewProof(id, decision, name, amt, method, ref) {
  document.getElementById('rp_id').value = id;
  document.getElementById('rp_decision').value = decision;
  document.getElementById('rpTitle').textContent = (decision === 'verify' ? 'Verify Proof — ' : 'Reject Proof — ') + name;
  document.getElementById('rpVerifyFields').style.display = decision === 'verify' ? 'block' : 'none';
  document.getElementById('rp_amount').value = amt;
  document.getElementById('rp_method').value = method || 'GCash';
  document.getElementById('rp_ref').value = ref;
  document.getElementById('rpNoteLabel').textContent = decision === 'verify' ? 'Verification Note (optional)' : 'Reason for Rejection *';
  document.getElementById('rpSubmitBtn').className = decision === 'verify' ? 'btn btn-success' : 'btn btn-danger';
  document.getElementById('rpSubmitBtn').textContent = decision === 'verify' ? 'Verify & Generate Receipt' : 'Confirm Rejection';
  openModal('reviewProofModal');
}
function openRecordPay(billId, name, month, rem) {
  document.getElementById('pay_bill_id').value = billId;
  document.getElementById('payTitle').textContent = 'Record Payment — ' + name + ' (' + month + ')';
  document.getElementById('pay_amount').value = rem;
  openModal('recordPayModal');
}
</script>
<?php include __DIR__ . '/includes/footer.php'; ?>

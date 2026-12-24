<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_role(['admin','manager']);
$isManager = $user['role'] === 'manager';
$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isManager) {
    verify_csrf();
    $action = $_POST['action'] ?? '';
    if ($action === 'add') {
        $visitor = trim($_POST['visitor_name'] ?? '');
        $residentId = (int)($_POST['resident_id'] ?? 0);
        $date = $_POST['visit_date'] ?? date('Y-m-d');
        $timeIn = $_POST['time_in'] ?? date('H:i');
        $timeOut = trim($_POST['time_out'] ?? '') ?: null;
        $purpose = trim($_POST['purpose'] ?? '') ?: null;
        $contact = trim($_POST['contact_number'] ?? '') ?: null;

        // BR-11: Visitor entry can be recorded ONLY for a resident currently checked in
        $chk = $pdo->prepare("SELECT o.room_id, u.full_name FROM occupancies o JOIN users u ON u.id = o.student_id WHERE o.student_id=? AND o.status='Checked In' LIMIT 1");
        $chk->execute([$residentId]);
        $occ = $chk->fetch();
        if (!$occ) {
            set_flash('error', 'A visitor entry can only be recorded for a resident who is currently checked in (BR-11).');
        } else {
            $pdo->prepare(
                'INSERT INTO visitors (visitor_name, purpose, contact_number, resident_id, room_id, visit_date, time_in, time_out, recorded_by)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([$visitor, $purpose, $contact, $residentId, $occ['room_id'], $date, $timeIn, $timeOut, $user['id']]);
            log_activity('LOG_VISITOR', "Logged visitor \"{$visitor}\" visiting {$occ['full_name']}.", 'visitor', (int)$pdo->lastInsertId());
            set_flash('success', 'Visitor entry recorded.');
        }
    } elseif ($action === 'timeout') {
        $id = (int)($_POST['visitor_id'] ?? 0);
        $tOut = date('H:i:s');
        $pdo->prepare('UPDATE visitors SET time_out=? WHERE id=?')->execute([$tOut, $id]);
        log_activity('VISITOR_TIME_OUT', "Recorded time out for visitor #{$id}.", 'visitor', $id);
        set_flash('success', 'Visitor time out recorded.');
    }
    redirect('visitors.php');
}

$dateFilter = trim($_GET['date'] ?? '');
$params = [];
$where = '';
if ($dateFilter !== '') { $where = 'WHERE v.visit_date = ?'; $params[] = $dateFilter; }

$stmt = $pdo->prepare(
    "SELECT v.*, u.full_name resident_name, r.building, r.room_number
     FROM visitors v JOIN users u ON u.id = v.resident_id LEFT JOIN rooms r ON r.id = v.room_id
     {$where} ORDER BY v.visit_date DESC, v.time_in DESC, v.id DESC"
);
$stmt->execute($params);
$visitors = $stmt->fetchAll();

// BR-11: Only currently checked-in residents
$activeResidents = $pdo->query(
    "SELECT o.student_id, u.full_name, r.building, r.room_number
     FROM occupancies o JOIN users u ON u.id = o.student_id JOIN rooms r ON r.id = o.room_id
     WHERE o.status='Checked In' AND u.status='active' ORDER BY u.full_name"
)->fetchAll();

$pageTitle = 'Visitor Log';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div>
    <h2>Visitor Log</h2>
    <p>Log visitor entries and filter by date. Only currently checked-in residents may receive visitors (FR-43, FR-44, BR-11).</p>
  </div>
  <?php if ($isManager): ?>
    <button type="button" class="btn btn-primary" onclick="openModal('logVisitorModal')">+ Log Visitor Entry</button>
  <?php endif; ?>
</div>

<form method="get" class="filter-bar">
  <label style="font-size:12px;font-weight:600;color:#475569;">Filter by Date:</label>
  <input type="date" name="date" class="input" style="width:auto;" value="<?= h($dateFilter) ?>" />
  <button type="submit" class="btn btn-outline btn-sm">Filter</button>
  <?php if ($dateFilter): ?><a href="visitors.php" style="font-size:12px;font-weight:600;">Clear</a><?php endif; ?>
  <span class="spacer"><?= count($visitors) ?> entry(ies)</span>
</form>

<div class="card">
  <div class="table-wrap">
    <table>
      <thead><tr><th>Visitor</th><th>Resident Visited</th><th>Purpose</th><th>Date</th><th>Time In / Out</th><th class="text-right">Action</th></tr></thead>
      <tbody>
        <?php if (empty($visitors)): ?>
          <tr><td colspan="6" class="empty-state">No visitor entries found.</td></tr>
        <?php else: foreach ($visitors as $v): ?>
          <tr>
            <td><div class="cell-title"><?= h($v['visitor_name']) ?></div><div class="cell-sub"><?= h($v['contact_number'] ?: '') ?></div></td>
            <td><div class="cell-title"><?= h($v['resident_name']) ?></div><div class="cell-sub"><?= $v['building'] ? h($v['building'] . ' Rm ' . $v['room_number']) : '—' ?></div></td>
            <td class="cell-sub"><?= h($v['purpose'] ?: '—') ?></td>
            <td class="cell-sub"><?= format_date($v['visit_date']) ?></td>
            <td class="mono" style="font-size:12px;">
              <span style="color:#047857;font-weight:700;"><?= substr($v['time_in'],0,5) ?></span> &rarr;
              <?= $v['time_out'] ? substr($v['time_out'],0,5) : '<span class="badge badge-amber">Inside</span>' ?>
            </td>
            <td class="text-right">
              <?php if ($isManager && !$v['time_out']): ?>
                <form method="post" style="display:inline;">
                  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
                  <input type="hidden" name="action" value="timeout" />
                  <input type="hidden" name="visitor_id" value="<?= (int)$v['id'] ?>" />
                  <button type="submit" class="btn btn-outline btn-sm">Record Time Out</button>
                </form>
              <?php endif; ?>
            </td>
          </tr>
        <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
</div>

<?php if ($isManager): ?>
<div class="modal-overlay" id="logVisitorModal" onclick="if(event.target===this) closeModal('logVisitorModal')">
  <div class="modal">
    <div class="modal-head"><div><h3>Log Visitor Entry</h3><p>Only checked-in residents are listed (BR-11).</p></div><button class="modal-close" onclick="closeModal('logVisitorModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="add" />
        <div class="form-group"><label>Visitor's Full Name *</label><input name="visitor_name" class="input" required /></div>
        <div class="form-group"><label>Resident Visited (Checked In Only) *</label>
          <select name="resident_id" class="input" required>
            <option value="">— Select checked-in resident —</option>
            <?php foreach ($activeResidents as $ar): ?>
              <option value="<?= (int)$ar['student_id'] ?>"><?= h($ar['full_name']) ?> (<?= h($ar['building']) ?> Rm <?= h($ar['room_number']) ?>)</option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="grid-3">
          <div class="form-group"><label>Date *</label><input type="date" name="visit_date" class="input" required value="<?= date('Y-m-d') ?>" /></div>
          <div class="form-group"><label>Time In *</label><input type="time" name="time_in" class="input" required value="<?= date('H:i') ?>" /></div>
          <div class="form-group"><label>Time Out (opt.)</label><input type="time" name="time_out" class="input" /></div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Purpose</label><input name="purpose" class="input" placeholder="e.g. Family visit" /></div>
          <div class="form-group"><label>Contact Number</label><input name="contact_number" class="input" /></div>
        </div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('logVisitorModal')">Cancel</button><button type="submit" class="btn btn-primary">Save Entry</button></div>
      </form>
    </div>
  </div>
</div>
<?php endif; ?>
<?php include __DIR__ . '/includes/footer.php'; ?>

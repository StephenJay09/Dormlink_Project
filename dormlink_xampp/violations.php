<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_role(['admin','manager','student']);
$isManager = $user['role'] === 'manager';
$isStudent = $user['role'] === 'student';
$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isManager) {
    verify_csrf();
    $resId = (int)($_POST['resident_id'] ?? 0);
    $date = $_POST['violation_date'] ?? date('Y-m-d');
    $cat = trim($_POST['category'] ?? 'General Conduct');
    $sev = $_POST['severity'] ?? 'Warning';
    $desc = trim($_POST['description'] ?? '');
    $taken = trim($_POST['action_taken'] ?? '') ?: null;

    if ($resId > 0 && strlen($desc) >= 5) {
        $pdo->prepare('INSERT INTO rule_violations (resident_id, violation_date, category, severity, description, action_taken, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$resId, $date, $cat, $sev, $desc, $taken, $user['id']]);
        create_notification($resId, 'Rule Violation Notice', "A {$sev} violation ({$cat}) was recorded on {$date}.", 'warning', 'violations.php');
        log_activity('RECORD_VIOLATION', "Recorded {$sev} violation for student #{$resId} on {$date}.", 'violation', (int)$pdo->lastInsertId());
        set_flash('success', 'Dormitory rule violation recorded.');
    } else {
        set_flash('error', 'Select a resident and enter a description (at least 5 characters).');
    }
    redirect('violations.php');
}

$cond = $isStudent ? 'WHERE rv.resident_id = ?' : '';
$stmt = $pdo->prepare(
    "SELECT rv.*, u.full_name resident_name, u.student_id_number
     FROM rule_violations rv JOIN users u ON u.id = rv.resident_id
     {$cond} ORDER BY rv.violation_date DESC, rv.id DESC"
);
$stmt->execute($isStudent ? [$user['id']] : []);
$items = $stmt->fetchAll();

$residents = $isManager ? $pdo->query("SELECT id, full_name, student_id_number FROM users WHERE role='student' AND status='active' ORDER BY full_name")->fetchAll() : [];

$pageTitle = 'Rule Violations';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div><h2>Dormitory Rule Violations</h2><p><?= $isStudent ? 'Your personal record of rule violation notices.' : 'Record and track resident rule violations (FR-47 — Could requirement).' ?></p></div>
  <?php if ($isManager): ?>
    <button type="button" class="btn btn-primary" onclick="openModal('violModal')">+ Record Violation</button>
  <?php endif; ?>
</div>

<div class="card">
  <div class="table-wrap">
    <table>
      <thead><tr><th>Date</th><?php if (!$isStudent): ?><th>Resident</th><?php endif; ?><th>Category</th><th>Severity</th><th>Description</th><th>Action Taken</th></tr></thead>
      <tbody>
        <?php if (empty($items)): ?>
          <tr><td colspan="6" class="empty-state">No rule violations recorded.</td></tr>
        <?php else: foreach ($items as $v): ?>
          <tr>
            <td class="cell-sub"><?= format_date($v['violation_date']) ?></td>
            <?php if (!$isStudent): ?>
              <td><div class="cell-title"><?= h($v['resident_name']) ?></div><div class="cell-sub"><?= h($v['student_id_number'] ?: '—') ?></div></td>
            <?php endif; ?>
            <td><?= h($v['category']) ?></td>
            <td><?= badge_html($v['severity']) ?></td>
            <td style="font-size:12.5px;"><?= h($v['description']) ?></td>
            <td class="cell-sub"><?= h($v['action_taken'] ?: '—') ?></td>
          </tr>
        <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>
</div>

<?php if ($isManager): ?>
<div class="modal-overlay" id="violModal" onclick="if(event.target===this) closeModal('violModal')">
  <div class="modal">
    <div class="modal-head"><h3>Record Rule Violation (FR-47)</h3><button class="modal-close" onclick="closeModal('violModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <div class="form-group"><label>Resident *</label>
          <select name="resident_id" class="input" required>
            <?php foreach ($residents as $s): ?><option value="<?= (int)$s['id'] ?>"><?= h($s['full_name']) ?> (<?= h($s['student_id_number'] ?: 'Student') ?>)</option><?php endforeach; ?>
          </select>
        </div>
        <div class="grid-3">
          <div class="form-group"><label>Date *</label><input type="date" name="violation_date" class="input" required value="<?= date('Y-m-d') ?>" /></div>
          <div class="form-group"><label>Category</label><select name="category" class="input"><option>Noise / Quiet Hours</option><option>Curfew</option><option>Unauthorized Guest</option><option>Cleanliness</option><option>Property Damage</option><option>General Conduct</option></select></div>
          <div class="form-group"><label>Severity</label><select name="severity" class="input"><option>Warning</option><option>Minor</option><option>Major</option></select></div>
        </div>
        <div class="form-group"><label>Description *</label><textarea name="description" rows="3" class="input" required minlength="5"></textarea></div>
        <div class="form-group"><label>Action Taken</label><input name="action_taken" class="input" placeholder="e.g. Verbal and written warning" /></div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('violModal')">Cancel</button><button type="submit" class="btn btn-primary">Save Violation</button></div>
      </form>
    </div>
  </div>
</div>
<?php endif; ?>
<?php include __DIR__ . '/includes/footer.php'; ?>

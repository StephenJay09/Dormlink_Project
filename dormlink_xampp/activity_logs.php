<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

require_role(['admin']);
$pdo = get_db();

$actionFilter = $_GET['action'] ?? 'all';
$search = trim($_GET['search'] ?? '');
$conds = [];
$params = [];
if ($actionFilter !== 'all') { $conds[] = 'action = ?'; $params[] = $actionFilter; }
if ($search !== '') {
    $q = "%{$search}%";
    $conds[] = "(user_name LIKE ? OR action LIKE ? OR COALESCE(details,'') LIKE ?)";
    array_push($params, $q, $q, $q);
}
$where = $conds ? 'WHERE ' . implode(' AND ', $conds) : '';
$stmt = $pdo->prepare("SELECT * FROM activity_logs {$where} ORDER BY id DESC LIMIT 200");
$stmt->execute($params);
$logs = $stmt->fetchAll();

$actions = $pdo->query('SELECT DISTINCT action FROM activity_logs ORDER BY action ASC')->fetchAll(PDO::FETCH_COLUMN);

$pageTitle = 'Activity Logs';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div>
    <h2>System Activity Logs</h2>
    <p>Audit log of user logins, failed attempts, lockouts, and record changes (FR-11).</p>
  </div>
</div>

<form method="get" class="filter-bar">
  <input name="search" class="input" style="max-width:260px;" placeholder="Search user, action, or details..." value="<?= h($search) ?>" />
  <select name="action" class="input" style="width:auto;">
    <option value="all">All Actions</option>
    <?php foreach ($actions as $a): ?>
      <option value="<?= h($a) ?>" <?= $actionFilter===$a?'selected':'' ?>><?= h($a) ?></option>
    <?php endforeach; ?>
  </select>
  <button class="btn btn-outline btn-sm" type="submit">Filter</button>
  <span class="spacer"><?= count($logs) ?> log(s)</span>
</form>

<div class="card">
  <div class="table-wrap">
    <table>
      <thead><tr><th>Date / Time</th><th>User</th><th>Role</th><th>Action</th><th>Details</th></tr></thead>
      <tbody>
        <?php if (empty($logs)): ?>
          <tr><td colspan="5" class="empty-state">No activity logs found.</td></tr>
        <?php else: ?>
          <?php foreach ($logs as $l): ?>
            <tr>
              <td class="cell-sub tabular" style="white-space:nowrap;"><?= format_datetime($l['created_at']) ?></td>
              <td class="cell-title" style="white-space:nowrap;"><?= h($l['user_name']) ?></td>
              <td><?= $l['user_role'] ? badge_html($l['user_role']) : '—' ?></td>
              <td><span class="mono" style="font-size:11px;background:#f1f5f9;padding:2px 6px;border-radius:5px;"><?= h($l['action']) ?></span></td>
              <td class="cell-sub"><?= h($l['details']) ?></td>
            </tr>
          <?php endforeach; ?>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>
<?php include __DIR__ . '/includes/footer.php'; ?>

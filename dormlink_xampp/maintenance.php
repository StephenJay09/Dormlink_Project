<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_role(['admin','manager','student','maintenance']);
$isStudent = $user['role'] === 'student';
$isManager = $user['role'] === 'manager';
$isStaff = $user['role'] === 'maintenance';
$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = $_POST['action'] ?? '';

    if ($action === 'submit' && $isStudent) {
        $cat = $_POST['category'] ?? 'Electrical';
        $priority = $_POST['priority'] ?? 'Normal';
        $desc = trim($_POST['description'] ?? '');
        if (strlen($desc) < 5) {
            set_flash('error', 'Please provide a description (at least 5 characters).');
        } else {
            $photoFile = null; $photoName = null;
            if (!empty($_FILES['photo']['name'])) {
                $up = handle_upload($_FILES['photo'], 'maintenance');
                if (!$up['ok']) { set_flash('error', $up['error']); redirect('maintenance.php'); }
                $photoFile = $up['filename'];
                $photoName = $up['original'];
            }
            $rStmt = $pdo->prepare("SELECT room_id FROM occupancies WHERE student_id=? AND status IN ('Checked In','Assigned') ORDER BY id DESC LIMIT 1");
            $rStmt->execute([$user['id']]);
            $roomId = $rStmt->fetchColumn() ?: null;

            $pdo->prepare(
                "INSERT INTO maintenance_requests (student_id, room_id, category, description, photo_file, photo_name, priority, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'Open')"
            )->execute([$user['id'], $roomId, $cat, $desc, $photoFile, $photoName, $priority]);
            log_activity('SUBMIT_MAINTENANCE_REQUEST', "Submitted {$cat} maintenance request #" . $pdo->lastInsertId(), 'maintenance', (int)$pdo->lastInsertId());
            set_flash('success', 'Maintenance request submitted.');
        }
    } elseif ($action === 'assign' && $isManager) {
        $reqId = (int)($_POST['request_id'] ?? 0);
        $staffId = (int)($_POST['staff_id'] ?? 0);
        $stStmt = $pdo->prepare("SELECT id, full_name FROM users WHERE id=? AND role='maintenance' AND status='active'");
        $stStmt->execute([$staffId]);
        $staff = $stStmt->fetch();
        if (!$staff) {
            set_flash('error', 'Invalid Maintenance Staff member.');
        } else {
            $pdo->prepare("UPDATE maintenance_requests SET assigned_to=?, assigned_by=?, assigned_at=NOW(), status=IF(status='In Progress','In Progress','Assigned') WHERE id=? AND status!='Completed'")
                ->execute([$staffId, $user['id'], $reqId]);
            create_notification($staffId, 'New Maintenance Assignment', "You have been assigned request #{$reqId}.", 'info', 'maintenance.php');
            log_activity('ASSIGN_MAINTENANCE', "Assigned request #{$reqId} to {$staff['full_name']}.", 'maintenance', $reqId);
            set_flash('success', "Request #{$reqId} assigned to {$staff['full_name']}.");
        }
    } elseif ($action === 'update_status' && $isStaff) {
        $reqId = (int)($_POST['request_id'] ?? 0);
        $status = $_POST['status'] ?? 'In Progress';
        $notes = trim($_POST['staff_notes'] ?? '');
        $qStmt = $pdo->prepare('SELECT m.*, r.building, r.room_number FROM maintenance_requests m LEFT JOIN rooms r ON r.id = m.room_id WHERE m.id=?');
        $qStmt->execute([$reqId]);
        $req = $qStmt->fetch();
        if (!$req) {
            set_flash('error', 'Maintenance request not found.');
        } elseif ((int)$req['assigned_to'] !== (int)$user['id']) {
            // BR-10: Only assigned staff member can update/complete
            set_flash('error', 'Only the assigned Maintenance Staff member can update or complete this request (BR-10).');
        } elseif (in_array($status, ['In Progress','Completed'], true)) {
            $completedAt = $status === 'Completed' ? date('Y-m-d H:i:s') : $req['completed_at'];
            $pdo->prepare("UPDATE maintenance_requests SET status=?, staff_notes=COALESCE(NULLIF(?,''), staff_notes), completed_at=? WHERE id=?")
                ->execute([$status, $notes, $completedAt, $reqId]);
            if ($status === 'Completed') {
                $rm = $req['building'] ? " in {$req['building']} - Rm {$req['room_number']}" : '';
                create_notification((int)$req['student_id'], 'Maintenance Request Completed', "Your {$req['category']} request (#{$reqId}){$rm} has been marked Completed.", 'success', 'maintenance.php');
            }
            log_activity('UPDATE_MAINTENANCE_STATUS', "Marked request #{$reqId} as {$status}.", 'maintenance', $reqId);
            set_flash('success', "Request #{$reqId} updated to {$status}.");
        }
    }
    redirect('maintenance.php');
}

$statusFilter = $_GET['status'] ?? 'all';
$conds = []; $params = [];
if ($isStudent) { $conds[] = 'm.student_id = ?'; $params[] = $user['id']; }
if ($isStaff) { $conds[] = 'm.assigned_to = ?'; $params[] = $user['id']; }
if ($statusFilter !== 'all') { $conds[] = 'm.status = ?'; $params[] = $statusFilter; }
$where = $conds ? 'WHERE ' . implode(' AND ', $conds) : '';

$stmt = $pdo->prepare(
    "SELECT m.*, u.full_name student_name, r.building, r.room_number, st.full_name assigned_to_name
     FROM maintenance_requests m
     JOIN users u ON u.id = m.student_id
     LEFT JOIN rooms r ON r.id = m.room_id
     LEFT JOIN users st ON st.id = m.assigned_to
     {$where}
     ORDER BY FIELD(m.status,'Open','Assigned','In Progress','Completed'), m.id DESC"
);
$stmt->execute($params);
$requests = $stmt->fetchAll();

$staffList = $isManager ? $pdo->query("SELECT id, full_name FROM users WHERE role='maintenance' AND status='active' ORDER BY full_name")->fetchAll() : [];

$pageTitle = 'Maintenance';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div>
    <h2>Maintenance Requests</h2>
    <p><?= $isStaff ? 'Only requests assigned to you appear here (BR-10).' : 'Submit, assign, and track dormitory repair requests (FR-38 to FR-42).' ?></p>
  </div>
  <?php if ($isStudent): ?>
    <button type="button" class="btn btn-primary" onclick="openModal('newMaintModal')">+ New Request</button>
  <?php endif; ?>
</div>

<div class="pills">
  <?php foreach (['all'=>'All','Open'=>'Open','Assigned'=>'Assigned','In Progress'=>'In Progress','Completed'=>'Completed'] as $k=>$v): ?>
    <a href="maintenance.php?status=<?= urlencode($k) ?>" class="pill <?= $statusFilter===$k?'active':'' ?>"><?= $v ?></a>
  <?php endforeach; ?>
</div>

<?php if (empty($requests)): ?>
  <div class="card empty-state">No maintenance requests found.</div>
<?php else: foreach ($requests as $r): ?>
  <div class="card card-pad" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:14px;">
    <div style="flex:1;min-width:260px;display:flex;flex-direction:column;gap:6px;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="mono" style="font-size:11.5px;font-weight:700;color:var(--muted);">REQ #<?= (int)$r['id'] ?></span>
        <strong><?= h($r['category']) ?></strong>
        <?= badge_html($r['priority']) ?>
        <?= badge_html($r['status']) ?>
      </div>
      <div><?= h($r['description']) ?></div>
      <div class="cell-sub">
        <strong>Room:</strong> <?= $r['building'] ? h($r['building'] . ' — Rm ' . $r['room_number']) : 'N/A' ?> ·
        <strong>Reported by:</strong> <?= h($r['student_name']) ?> ·
        <strong>Assigned to:</strong> <?= h($r['assigned_to_name'] ?: 'Unassigned') ?>
      </div>
      <?php if ($r['staff_notes']): ?>
        <div class="alert alert-success" style="padding:7px 11px;font-size:12px;"><strong>Staff Notes:</strong> <?= h($r['staff_notes']) ?></div>
      <?php endif; ?>
      <?php if ($r['photo_file']): ?>
        <div><button type="button" class="btn btn-outline btn-sm" onclick="openFilePreview('Maintenance Photo — REQ #<?= (int)$r['id'] ?>','download.php?type=maintenance&file=<?= urlencode($r['photo_file']) ?>','<?= h(pathinfo($r['photo_file'], PATHINFO_EXTENSION)) ?>')">&#128247; View Attached Photo</button></div>
      <?php endif; ?>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <?php if ($isManager && $r['status']!=='Completed'): ?>
        <button type="button" class="btn btn-outline btn-sm" onclick="openAssign(<?= (int)$r['id'] ?>)"><?= $r['assigned_to'] ? 'Reassign Staff' : 'Assign Staff' ?></button>
      <?php endif; ?>
      <?php if ($isStaff && $r['status']!=='Completed'): ?>
        <?php if ($r['status']!=='In Progress'): ?>
          <button type="button" class="btn btn-indigo btn-sm" onclick="openUpdateMaint(<?= (int)$r['id'] ?>,'In Progress')">Start Work</button>
        <?php endif; ?>
        <button type="button" class="btn btn-success btn-sm" onclick="openUpdateMaint(<?= (int)$r['id'] ?>,'Completed')">Mark Completed</button>
      <?php endif; ?>
    </div>
  </div>
<?php endforeach; endif; ?>

<?php if ($isStudent): ?>
<div class="modal-overlay" id="newMaintModal" onclick="if(event.target===this) closeModal('newMaintModal')">
  <div class="modal">
    <div class="modal-head"><div><h3>Submit Maintenance Request</h3><p>Attach an optional photo (PDF, JPG, or PNG, max 5 MB).</p></div><button class="modal-close" onclick="closeModal('newMaintModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post" enctype="multipart/form-data">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="submit" />
        <div class="form-grid">
          <div class="form-group"><label>Category *</label>
            <select name="category" class="input">
              <?php foreach (['Electrical','Plumbing','Furniture','Appliance','Air Conditioning','Internet/Wi-Fi','Safety/Lock','Other'] as $c): ?><option><?= $c ?></option><?php endforeach; ?>
            </select>
          </div>
          <div class="form-group"><label>Priority</label><select name="priority" class="input"><option>Low</option><option selected>Normal</option><option>High</option><option>Urgent</option></select></div>
        </div>
        <div class="form-group"><label>Description *</label><textarea name="description" rows="3" class="input" required minlength="5" placeholder="Describe the issue..."></textarea></div>
        <div class="form-group"><label>Optional Photo</label><input type="file" name="photo" class="input" accept=".jpg,.jpeg,.png,.pdf" /></div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('newMaintModal')">Cancel</button><button type="submit" class="btn btn-primary">Submit Request</button></div>
      </form>
    </div>
  </div>
</div>
<?php endif; ?>

<?php if ($isManager): ?>
<div class="modal-overlay" id="assignModal" onclick="if(event.target===this) closeModal('assignModal')">
  <div class="modal modal-sm">
    <div class="modal-head"><div><h3 id="asTitle">Assign Maintenance Staff</h3><p>Only the assigned staff member can complete it (BR-10).</p></div><button class="modal-close" onclick="closeModal('assignModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="assign" />
        <input type="hidden" name="request_id" id="as_id" />
        <div class="form-group"><label>Maintenance Staff *</label>
          <select name="staff_id" class="input" required>
            <?php foreach ($staffList as $s): ?><option value="<?= (int)$s['id'] ?>"><?= h($s['full_name']) ?></option><?php endforeach; ?>
          </select>
        </div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('assignModal')">Cancel</button><button type="submit" class="btn btn-primary">Assign</button></div>
      </form>
    </div>
  </div>
</div>
<script>
function openAssign(id) {
  document.getElementById('as_id').value = id;
  document.getElementById('asTitle').textContent = 'Assign Request #' + id;
  openModal('assignModal');
}
</script>
<?php endif; ?>

<?php if ($isStaff): ?>
<div class="modal-overlay" id="updMaintModal" onclick="if(event.target===this) closeModal('updMaintModal')">
  <div class="modal modal-sm">
    <div class="modal-head"><h3 id="umTitle">Update Request</h3><button class="modal-close" onclick="closeModal('updMaintModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="update_status" />
        <input type="hidden" name="request_id" id="um_id" />
        <input type="hidden" name="status" id="um_status" />
        <div class="form-group"><label>Work Notes (optional)</label><textarea name="staff_notes" rows="3" class="input" placeholder="Describe work completed..."></textarea></div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('updMaintModal')">Cancel</button><button type="submit" class="btn btn-success" id="um_btn">Confirm</button></div>
      </form>
    </div>
  </div>
</div>
<script>
function openUpdateMaint(id, status) {
  document.getElementById('um_id').value = id;
  document.getElementById('um_status').value = status;
  document.getElementById('umTitle').textContent = 'Mark REQ #' + id + ' as ' + status;
  document.getElementById('um_btn').className = status === 'Completed' ? 'btn btn-success' : 'btn btn-indigo';
  document.getElementById('um_btn').textContent = 'Confirm ' + status;
  openModal('updMaintModal');
}
</script>
<?php endif; ?>
<?php include __DIR__ . '/includes/footer.php'; ?>

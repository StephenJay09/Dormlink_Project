<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_role(['admin','manager','student']);
$isStudent = $user['role'] === 'student';
$isManager = $user['role'] === 'manager';
$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = $_POST['action'] ?? '';

    if ($action === 'submit' && $isStudent) {
        $type = $_POST['preferred_room_type'] ?? 'Double';
        $start = $_POST['intended_start_date'] ?? '';
        $end = $_POST['intended_end_date'] ?? '';
        $notes = trim($_POST['notes'] ?? '');

        // BR-02: Only one active application or room assignment at a time
        $activeOcc = $pdo->prepare("SELECT id FROM occupancies WHERE student_id=? AND status IN ('Assigned','Checked In') LIMIT 1");
        $activeOcc->execute([$user['id']]);
        $activeApp = $pdo->prepare("SELECT id, status FROM applications WHERE student_id=? AND status IN ('Pending','Approved') LIMIT 1");
        $activeApp->execute([$user['id']]);

        if ($activeOcc->fetch()) {
            set_flash('error', 'You already have an active room assignment (BR-02).');
        } elseif ($existing = $activeApp->fetch()) {
            set_flash('error', "You already have an active {$existing['status']} application (#{$existing['id']}) (BR-02).");
        } elseif ($end <= $start) {
            set_flash('error', 'Intended end date must be after the start date.');
        } else {
            $idUp = handle_upload($_FILES['school_id'] ?? [], 'applications');
            $coeUp = handle_upload($_FILES['coe'] ?? [], 'applications');
            if (!$idUp['ok'] || !$coeUp['ok']) {
                set_flash('error', !$idUp['ok'] ? ('School ID: ' . $idUp['error']) : ('COE: ' . $coeUp['error']));
            } else {
                $stmt = $pdo->prepare(
                    "INSERT INTO applications (student_id, preferred_room_type, intended_start_date, intended_end_date, notes, school_id_file, school_id_name, coe_file, coe_name, status)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')"
                );
                $stmt->execute([$user['id'], $type, $start, $end, $notes ?: null, $idUp['filename'], $idUp['original'], $coeUp['filename'], $coeUp['original']]);
                $appId = (int)$pdo->lastInsertId();
                log_activity('SUBMIT_APPLICATION', "Submitted dorm application #{$appId} (preferred: {$type}).", 'application', $appId);
                set_flash('success', 'Dormitory application submitted successfully.');
            }
        }
    } elseif ($action === 'approve' && $isManager) {
        $appId = (int)($_POST['application_id'] ?? 0);
        $roomId = (int)($_POST['room_id'] ?? 0);
        try {
            $pdo->beginTransaction();
            $aStmt = $pdo->prepare('SELECT * FROM applications WHERE id=? FOR UPDATE');
            $aStmt->execute([$appId]);
            $app = $aStmt->fetch();
            if (!$app || $app['status'] !== 'Pending') throw new Exception('Only Pending applications can be approved.');

            // BR-02
            $dupOcc = $pdo->prepare("SELECT id FROM occupancies WHERE student_id=? AND status IN ('Assigned','Checked In')");
            $dupOcc->execute([$app['student_id']]);
            if ($dupOcc->fetch()) throw new Exception('Student already has an active room assignment (BR-02).');

            $rStmt = $pdo->prepare('SELECT * FROM rooms WHERE id=? FOR UPDATE');
            $rStmt->execute([$roomId]);
            $room = $rStmt->fetch();
            if (!$room) throw new Exception('Selected room not found.');

            // BR-04
            if ($room['status'] === 'Under Maintenance' || $room['status'] === 'Full') {
                throw new Exception("{$room['building']} Room {$room['room_number']} is {$room['status']} and cannot be assigned (BR-04).");
            }
            // BR-01
            if (get_room_occupied_beds($roomId) >= (int)$room['bed_capacity']) {
                throw new Exception("{$room['building']} Room {$room['room_number']} has no vacant beds left (BR-01).");
            }

            $pdo->prepare("UPDATE applications SET status='Approved', assigned_room_id=?, reviewed_by=?, reviewed_at=NOW() WHERE id=?")
                ->execute([$roomId, $user['id'], $appId]);
            $pdo->prepare("INSERT INTO occupancies (student_id, application_id, room_id, status) VALUES (?, ?, ?, 'Assigned')")
                ->execute([$app['student_id'], $appId, $roomId]);
            sync_room_status($roomId);
            create_notification((int)$app['student_id'], 'Application Approved', "Your application #{$appId} was approved and assigned to {$room['building']} - Room {$room['room_number']}.", 'success', 'applications.php');
            log_activity('APPROVE_APPLICATION', "Approved application #{$appId} and assigned {$room['building']} Room {$room['room_number']}.", 'application', $appId);
            $pdo->commit();
            set_flash('success', "Application #{$appId} approved and assigned to {$room['building']} Room {$room['room_number']}.");
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            set_flash('error', $e->getMessage());
        }
    } elseif ($action === 'reject' && $isManager) {
        $appId = (int)($_POST['application_id'] ?? 0);
        $reason = trim($_POST['reason'] ?? '');
        if (strlen($reason) < 3) {
            set_flash('error', 'A reason for rejection is required (BR-03).');
        } else {
            $aStmt = $pdo->prepare('SELECT * FROM applications WHERE id=?');
            $aStmt->execute([$appId]);
            $app = $aStmt->fetch();
            if ($app && $app['status'] === 'Pending') {
                $pdo->prepare("UPDATE applications SET status='Rejected', rejection_reason=?, reviewed_by=?, reviewed_at=NOW() WHERE id=?")
                    ->execute([$reason, $user['id'], $appId]);
                create_notification((int)$app['student_id'], 'Application Rejected', "Your application #{$appId} was rejected. Reason: {$reason}", 'error', 'applications.php');
                log_activity('REJECT_APPLICATION', "Rejected application #{$appId}. Reason: {$reason}", 'application', $appId);
                set_flash('success', 'Application rejected with reason recorded.');
            }
        }
    } elseif ($action === 'cancel' && $isStudent) {
        $appId = (int)($_POST['application_id'] ?? 0);
        $pdo->prepare("UPDATE applications SET status='Cancelled' WHERE id=? AND student_id=? AND status='Pending'")
            ->execute([$appId, $user['id']]);
        log_activity('CANCEL_APPLICATION', "Student cancelled pending application #{$appId}.", 'application', $appId);
        set_flash('info', 'Application cancelled.');
    }
    redirect('applications.php');
}

$statusFilter = $_GET['status'] ?? 'all';
$conds = [];
$params = [];
if ($isStudent) { $conds[] = 'a.student_id = ?'; $params[] = $user['id']; }
if ($statusFilter !== 'all') { $conds[] = 'a.status = ?'; $params[] = $statusFilter; }
$where = $conds ? 'WHERE ' . implode(' AND ', $conds) : '';

$stmt = $pdo->prepare(
    "SELECT a.*, u.full_name student_name, u.student_id_number,
            r.building assigned_building, r.room_number assigned_room_number, r.room_type assigned_room_type,
            o.status occupancy_status
     FROM applications a
     JOIN users u ON u.id = a.student_id
     LEFT JOIN rooms r ON r.id = a.assigned_room_id
     LEFT JOIN occupancies o ON o.application_id = a.id
     {$where}
     ORDER BY a.id DESC"
);
$stmt->execute($params);
$applications = $stmt->fetchAll();

// Only Available rooms with vacant beds for assignment dropdown (BR-01, BR-04)
$availRooms = [];
if ($isManager) {
    $availRooms = $pdo->query(
        "SELECT r.*, (r.bed_capacity - COALESCE(SUM(CASE WHEN o.status IN ('Assigned','Checked In') THEN 1 ELSE 0 END),0)) vacant_beds
         FROM rooms r LEFT JOIN occupancies o ON o.room_id = r.id
         WHERE r.status = 'Available'
         GROUP BY r.id HAVING vacant_beds > 0
         ORDER BY r.building, r.room_number"
    )->fetchAll();
}

$pageTitle = 'Applications';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div>
    <h2>Dorm Applications &amp; Room Reservations</h2>
    <p><?= $isStudent ? 'Submit applications with School ID & COE, track status, or cancel while Pending (FR-17 to FR-24).' : 'Review submitted documents and assign available rooms (BR-01 to BR-04).' ?></p>
  </div>
  <?php if ($isStudent): ?>
    <button type="button" class="btn btn-primary" onclick="openModal('submitAppModal')">+ Submit Application</button>
  <?php endif; ?>
</div>

<div class="pills">
  <?php foreach (['all'=>'All','Pending'=>'Pending','Approved'=>'Approved','Rejected'=>'Rejected','Cancelled'=>'Cancelled'] as $k=>$v): ?>
    <a href="applications.php?status=<?= $k ?>" class="pill <?= $statusFilter===$k?'active':'' ?>"><?= $v ?></a>
  <?php endforeach; ?>
</div>

<?php if (empty($applications)): ?>
  <div class="card empty-state">No applications found.</div>
<?php else: ?>
  <?php foreach ($applications as $a): ?>
    <div class="card card-pad" style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:16px;align-items:flex-start;">
      <div style="flex:1;min-width:260px;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="mono" style="font-size:11.5px;font-weight:700;color:var(--muted);">APP #<?= (int)$a['id'] ?></span>
          <strong><?= h($a['student_name']) ?></strong>
          <?php if ($a['student_id_number']): ?><span class="cell-sub">(<?= h($a['student_id_number']) ?>)</span><?php endif; ?>
          <?= badge_html($a['status']) ?>
        </div>
        <div style="font-size:12.5px;color:#475569;display:flex;gap:16px;flex-wrap:wrap;">
          <span><strong>Preferred:</strong> <?= h($a['preferred_room_type']) ?></span>
          <span><strong>Stay:</strong> <?= format_date($a['intended_start_date']) ?> &rarr; <?= format_date($a['intended_end_date']) ?></span>
          <span><strong>Submitted:</strong> <?= format_date($a['created_at']) ?></span>
        </div>
        <?php if ($a['notes']): ?><div class="cell-sub" style="font-style:italic;">&ldquo;<?= h($a['notes']) ?>&rdquo;</div><?php endif; ?>
        <?php if ($a['assigned_building']): ?>
          <div class="alert alert-success" style="padding:7px 11px;font-size:12px;width:fit-content;">
            Assigned: <strong><?= h($a['assigned_building']) ?> — Room <?= h($a['assigned_room_number']) ?></strong> (<?= h($a['assigned_room_type']) ?>)<?= $a['occupancy_status'] ? ' · ' . h($a['occupancy_status']) : '' ?>
          </div>
        <?php endif; ?>
        <?php if ($a['status']==='Rejected' && $a['rejection_reason']): ?>
          <div class="alert alert-error" style="padding:7px 11px;font-size:12px;">
            <strong>Reason for rejection:</strong> <?= h($a['rejection_reason']) ?>
          </div>
        <?php endif; ?>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <?php if ($a['school_id_file']): ?>
            <button type="button" class="btn btn-outline btn-sm" onclick="openFilePreview('School ID — <?= h(addslashes($a['student_name'])) ?>','download.php?type=applications&file=<?= urlencode($a['school_id_file']) ?>','<?= h(pathinfo($a['school_id_file'], PATHINFO_EXTENSION)) ?>')">&#128196; School ID: <?= h($a['school_id_name'] ?: 'View') ?></button>
          <?php endif; ?>
          <?php if ($a['coe_file']): ?>
            <button type="button" class="btn btn-outline btn-sm" onclick="openFilePreview('Certificate of Enrollment — <?= h(addslashes($a['student_name'])) ?>','download.php?type=applications&file=<?= urlencode($a['coe_file']) ?>','<?= h(pathinfo($a['coe_file'], PATHINFO_EXTENSION)) ?>')">&#128196; COE: <?= h($a['coe_name'] ?: 'View') ?></button>
          <?php endif; ?>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <?php if ($isManager && $a['status']==='Pending'): ?>
          <button type="button" class="btn btn-success btn-sm" onclick="openApproveModal(<?= (int)$a['id'] ?>,'<?= h(addslashes($a['student_name'])) ?>','<?= h($a['preferred_room_type']) ?>')">&#10003; Approve &amp; Assign</button>
          <button type="button" class="btn btn-outline-danger btn-sm" onclick="openRejectModal(<?= (int)$a['id'] ?>,'<?= h(addslashes($a['student_name'])) ?>')">Reject</button>
        <?php endif; ?>
        <?php if ($isStudent && $a['status']==='Pending'): ?>
          <form method="post" onsubmit="return confirm('Cancel this pending application?');">
            <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
            <input type="hidden" name="action" value="cancel" />
            <input type="hidden" name="application_id" value="<?= (int)$a['id'] ?>" />
            <button type="submit" class="btn btn-outline btn-sm">Cancel Application</button>
          </form>
        <?php endif; ?>
      </div>
    </div>
  <?php endforeach; ?>
<?php endif; ?>

<?php if ($isStudent): ?>
<div class="modal-overlay" id="submitAppModal" onclick="if(event.target===this) closeModal('submitAppModal')">
  <div class="modal">
    <div class="modal-head"><div><h3>Submit Dormitory Application</h3><p>Attach School ID and COE (PDF, JPG, or PNG, max 5 MB each).</p></div><button class="modal-close" onclick="closeModal('submitAppModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post" enctype="multipart/form-data">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="submit" />
        <div class="form-group"><label>Preferred Room Type *</label>
          <select name="preferred_room_type" class="input"><option>Single</option><option selected>Double</option><option>Quad</option><option>Dormitory</option></select>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Intended Start Date *</label><input type="date" name="intended_start_date" class="input" required value="<?= date('Y-m-d') ?>" /></div>
          <div class="form-group"><label>Intended End Date *</label><input type="date" name="intended_end_date" class="input" required value="<?= date('Y-m-d', strtotime('+180 days')) ?>" /></div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>School ID Copy (PDF/JPG/PNG) *</label><input type="file" name="school_id" class="input" required accept=".pdf,.jpg,.jpeg,.png" /></div>
          <div class="form-group"><label>Certificate of Enrollment *</label><input type="file" name="coe" class="input" required accept=".pdf,.jpg,.jpeg,.png" /></div>
        </div>
        <div class="form-group"><label>Additional Notes</label><textarea name="notes" rows="2" class="input" placeholder="Optional preferences..."></textarea></div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" onclick="closeModal('submitAppModal')">Cancel</button>
          <button type="submit" class="btn btn-primary">Submit Application</button>
        </div>
      </form>
    </div>
  </div>
</div>
<?php endif; ?>

<?php if ($isManager): ?>
<div class="modal-overlay" id="approveModal" onclick="if(event.target===this) closeModal('approveModal')">
  <div class="modal modal-sm">
    <div class="modal-head"><div><h3 id="apTitle">Approve Application</h3><p>Only Available rooms with vacant beds are listed (BR-01, BR-04).</p></div><button class="modal-close" onclick="closeModal('approveModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="approve" />
        <input type="hidden" name="application_id" id="ap_id" />
        <div class="form-group">
          <label id="apPrefLabel">Assign Available Room *</label>
          <select name="room_id" class="input" required>
            <option value="">— Select room —</option>
            <?php foreach ($availRooms as $rm): ?>
              <option value="<?= (int)$rm['id'] ?>"><?= h($rm['building']) ?> — Rm <?= h($rm['room_number']) ?> (<?= h($rm['room_type']) ?> · <?= (int)$rm['vacant_beds'] ?> vacant · &#8369;<?= number_format((float)$rm['monthly_rate']) ?>)</option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" onclick="closeModal('approveModal')">Cancel</button>
          <button type="submit" class="btn btn-success">Confirm Approval &amp; Assign</button>
        </div>
      </form>
    </div>
  </div>
</div>

<div class="modal-overlay" id="rejectModal" onclick="if(event.target===this) closeModal('rejectModal')">
  <div class="modal modal-sm">
    <div class="modal-head"><div><h3 id="rjTitle">Reject Application</h3><p>A reason for rejection is required (BR-03).</p></div><button class="modal-close" onclick="closeModal('rejectModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="reject" />
        <input type="hidden" name="application_id" id="rj_id" />
        <div class="form-group"><label>Reason for Rejection *</label><textarea name="reason" rows="3" class="input" required minlength="3" placeholder="Explain why this application is rejected..."></textarea></div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" onclick="closeModal('rejectModal')">Cancel</button>
          <button type="submit" class="btn btn-danger">Reject Application</button>
        </div>
      </form>
    </div>
  </div>
</div>
<script>
function openApproveModal(id, name, pref) {
  document.getElementById('ap_id').value = id;
  document.getElementById('apTitle').textContent = 'Approve APP #' + id + ' — ' + name;
  document.getElementById('apPrefLabel').textContent = 'Assign Room * (Preferred: ' + pref + ')';
  openModal('approveModal');
}
function openRejectModal(id, name) {
  document.getElementById('rj_id').value = id;
  document.getElementById('rjTitle').textContent = 'Reject APP #' + id + ' — ' + name;
  openModal('rejectModal');
}
</script>
<?php endif; ?>
<?php include __DIR__ . '/includes/footer.php'; ?>

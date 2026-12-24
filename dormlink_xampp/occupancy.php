<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_role(['admin','manager','student']);
$isStudent = $user['role'] === 'student';
$isManager = $user['role'] === 'manager';
$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isManager) {
    verify_csrf();
    refresh_overdue_bills();
    $action = $_POST['action'] ?? '';
    $occId = (int)($_POST['occupancy_id'] ?? 0);

    try {
        $pdo->beginTransaction();
        $oStmt = $pdo->prepare(
            'SELECT o.*, a.status app_status, r.building, r.room_number, r.bed_capacity, u.full_name student_name
             FROM occupancies o
             JOIN applications a ON a.id = o.application_id
             JOIN rooms r ON r.id = o.room_id
             JOIN users u ON u.id = o.student_id
             WHERE o.id = ? FOR UPDATE'
        );
        $oStmt->execute([$occId]);
        $occ = $oStmt->fetch();
        if (!$occ) throw new Exception('Occupancy record not found.');

        if ($action === 'check_in') {
            $date = $_POST['check_in_date'] ?? date('Y-m-d');
            if ($occ['app_status'] !== 'Approved' || !$occ['room_id']) {
                throw new Exception('Student can only be checked in after application is Approved and a room is assigned (BR-05).');
            }
            if ($occ['status'] !== 'Assigned') throw new Exception('Record is not in Assigned status.');
            $pdo->prepare("UPDATE occupancies SET status='Checked In', check_in_date=? WHERE id=?")->execute([$date, $occId]);
            sync_room_status((int)$occ['room_id']);
            create_notification((int)$occ['student_id'], 'Checked In', "You have been checked in to {$occ['building']} - Room {$occ['room_number']} on {$date}.", 'success', 'occupancy.php');
            log_activity('CHECK_IN_RESIDENT', "Checked in {$occ['student_name']} to {$occ['building']} Room {$occ['room_number']} on {$date}.", 'occupancy', $occId);
            set_flash('success', "{$occ['student_name']} checked in successfully.");
        } elseif ($action === 'check_out') {
            $date = $_POST['check_out_date'] ?? date('Y-m-d');
            if ($occ['status'] !== 'Checked In') throw new Exception('Only currently Checked In residents can be checked out.');

            // BR-08: Block check-out if unpaid, partial, or overdue bills exist
            $bStmt = $pdo->prepare("SELECT billing_month, status FROM bills WHERE student_id=? AND status IN ('Unpaid','Partial','Overdue')");
            $bStmt->execute([$occ['student_id']]);
            $unpaid = $bStmt->fetchAll();
            if (!empty($unpaid)) {
                $list = implode(', ', array_map(fn($b) => $b['billing_month'] . ' (' . $b['status'] . ')', $unpaid));
                throw new Exception("Cannot check out {$occ['student_name']}: unpaid/overdue bill(s) exist for {$list}. (BR-08)");
            }
            $pdo->prepare("UPDATE occupancies SET status='Checked Out', check_out_date=? WHERE id=?")->execute([$date, $occId]);
            sync_room_status((int)$occ['room_id']);
            create_notification((int)$occ['student_id'], 'Checked Out', "You have been checked out from {$occ['building']} - Room {$occ['room_number']} on {$date}.", 'info', 'occupancy.php');
            log_activity('CHECK_OUT_RESIDENT', "Checked out {$occ['student_name']} from {$occ['building']} Room {$occ['room_number']} on {$date}.", 'occupancy', $occId);
            set_flash('success', "{$occ['student_name']} checked out and bed released.");
        } elseif ($action === 'transfer') {
            $newRoomId = (int)($_POST['new_room_id'] ?? 0);
            if ($newRoomId === (int)$occ['room_id']) throw new Exception('Resident is already assigned to that room.');
            $nrStmt = $pdo->prepare('SELECT * FROM rooms WHERE id=? FOR UPDATE');
            $nrStmt->execute([$newRoomId]);
            $newRoom = $nrStmt->fetch();
            if (!$newRoom) throw new Exception('Destination room not found.');
            if ($newRoom['status'] === 'Under Maintenance' || $newRoom['status'] === 'Full') {
                throw new Exception("Destination room is {$newRoom['status']} and cannot be assigned (BR-04).");
            }
            if (get_room_occupied_beds($newRoomId) >= (int)$newRoom['bed_capacity']) {
                throw new Exception('Destination room has no vacant beds (BR-01).');
            }
            $oldRoomId = (int)$occ['room_id'];
            $pdo->prepare('UPDATE occupancies SET room_id=? WHERE id=?')->execute([$newRoomId, $occId]);
            $pdo->prepare('UPDATE applications SET assigned_room_id=? WHERE id=?')->execute([$newRoomId, $occ['application_id']]);
            sync_room_status($oldRoomId);
            sync_room_status($newRoomId);
            create_notification((int)$occ['student_id'], 'Room Transferred', "Your room was transferred from {$occ['building']} Rm {$occ['room_number']} to {$newRoom['building']} Rm {$newRoom['room_number']}.", 'info', 'occupancy.php');
            log_activity('TRANSFER_RESIDENT', "Transferred {$occ['student_name']} to {$newRoom['building']} Room {$newRoom['room_number']}.", 'occupancy', $occId);
            set_flash('success', "Resident transferred to {$newRoom['building']} Room {$newRoom['room_number']}.");
        }
        $pdo->commit();
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        set_flash('error', $e->getMessage());
    }
    redirect('occupancy.php');
}

$pageTitle = 'Occupancy';
include __DIR__ . '/includes/header.php';

if ($isStudent):
    $stmt = $pdo->prepare(
        "SELECT o.*, r.building, r.room_number, r.room_type, r.monthly_rate, r.bed_capacity, r.floor, r.description,
                a.intended_start_date, a.intended_end_date
         FROM occupancies o JOIN rooms r ON r.id = o.room_id JOIN applications a ON a.id = o.application_id
         WHERE o.student_id = ? AND o.status IN ('Assigned','Checked In') ORDER BY o.id DESC LIMIT 1"
    );
    $stmt->execute([$user['id']]);
    $cur = $stmt->fetch();
    $roommates = [];
    if ($cur) {
        $rm = $pdo->prepare(
            "SELECT u.full_name, u.student_id_number, o.status FROM occupancies o
             JOIN users u ON u.id = o.student_id
             WHERE o.room_id = ? AND o.status IN ('Assigned','Checked In') AND o.student_id != ?"
        );
        $rm->execute([$cur['room_id'], $user['id']]);
        $roommates = $rm->fetchAll();
    }
?>
  <div class="page-head">
    <div><h2>My Room Assignment</h2><p>Your building, room number, check-in date, and roommates (FR-29).</p></div>
  </div>
  <?php if (!$cur): ?>
    <div class="card empty-state"><h3>No Active Room Assignment</h3><p>Submit a dorm application to reserve a bed.</p></div>
  <?php else: ?>
    <div class="grid-12">
      <div class="card card-pad col-7">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div>
            <div class="cell-sub"><?= h($cur['building']) ?><?= $cur['floor'] ? ' · ' . h($cur['floor']) : '' ?></div>
            <h2 style="font-size:24px;margin-top:2px;">Room <?= h($cur['room_number']) ?></h2>
          </div>
          <?= badge_html($cur['status']) ?>
        </div>
        <dl class="receipt-grid" style="margin-top:18px;padding-top:14px;border-top:1px solid #f1f5f9;">
          <div><dt>Room Type</dt><dd><?= h($cur['room_type']) ?> (<?= (int)$cur['bed_capacity'] ?> beds)</dd></div>
          <div><dt>Monthly Rate</dt><dd><?= format_peso($cur['monthly_rate']) ?></dd></div>
          <div><dt>Check-In Date</dt><dd><?= $cur['check_in_date'] ? format_date($cur['check_in_date']) : 'Awaiting check-in' ?></dd></div>
          <div><dt>Intended Stay</dt><dd style="font-size:12.5px;"><?= format_date($cur['intended_start_date']) ?> &ndash; <?= format_date($cur['intended_end_date']) ?></dd></div>
        </dl>
        <?php if ($cur['description']): ?><div class="alert alert-info" style="font-size:12px;"><?= h($cur['description']) ?></div><?php endif; ?>
      </div>
      <div class="card card-pad col-5">
        <h3 style="margin-bottom:12px;">Roommates</h3>
        <?php if (empty($roommates)): ?>
          <p class="cell-sub">No other residents assigned to this room yet.</p>
        <?php else: ?>
          <?php foreach ($roommates as $m): ?>
            <div style="padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <div><div class="cell-title"><?= h($m['full_name']) ?></div><div class="cell-sub"><?= h($m['student_id_number'] ?: 'Student') ?></div></div>
              <?= badge_html($m['status']) ?>
            </div>
          <?php endforeach; ?>
        <?php endif; ?>
      </div>
    </div>
  <?php endif; ?>
<?php else:
    $roomFilter = $_GET['room_id'] ?? 'all';
    $statusFilter = $_GET['status'] ?? 'all';
    $conds = [];
    $params = [];
    if ($roomFilter !== 'all') { $conds[] = 'o.room_id = ?'; $params[] = (int)$roomFilter; }
    if ($statusFilter !== 'all') { $conds[] = 'o.status = ?'; $params[] = $statusFilter; }
    $where = $conds ? 'WHERE ' . implode(' AND ', $conds) : '';

    $stmt = $pdo->prepare(
        "SELECT o.*, u.full_name student_name, u.student_id_number, r.building, r.room_number, r.room_type, r.monthly_rate,
                (SELECT COUNT(*) FROM bills b WHERE b.student_id = o.student_id AND b.status IN ('Unpaid','Partial','Overdue')) unpaid_cnt
         FROM occupancies o
         JOIN users u ON u.id = o.student_id
         JOIN rooms r ON r.id = o.room_id
         {$where}
         ORDER BY FIELD(o.status,'Assigned','Checked In','Checked Out'), o.id DESC"
    );
    $stmt->execute($params);
    $occupancies = $stmt->fetchAll();

    $allRooms = $pdo->query(
        "SELECT r.*, (r.bed_capacity - COALESCE(SUM(CASE WHEN o.status IN ('Assigned','Checked In') THEN 1 ELSE 0 END),0)) vacant_beds
         FROM rooms r LEFT JOIN occupancies o ON o.room_id = r.id GROUP BY r.id ORDER BY r.building, r.room_number"
    )->fetchAll();
?>
  <div class="page-head">
    <div>
      <h2>Occupancy Management</h2>
      <p>Check-in (BR-05), check-out (blocked with unpaid/overdue bills per BR-08), transfers (FR-27), and room rosters (FR-28).</p>
    </div>
  </div>

  <form method="get" class="filter-bar">
    <select name="room_id" class="input" style="width:auto;">
      <option value="all">All Rooms</option>
      <?php foreach ($allRooms as $rm): ?>
        <option value="<?= (int)$rm['id'] ?>" <?= (string)$roomFilter===(string)$rm['id']?'selected':'' ?>><?= h($rm['building']) ?> — Rm <?= h($rm['room_number']) ?></option>
      <?php endforeach; ?>
    </select>
    <select name="status" class="input" style="width:auto;">
      <option value="all">All Statuses</option>
      <option value="Assigned" <?= $statusFilter==='Assigned'?'selected':'' ?>>Assigned (Awaiting Check-In)</option>
      <option value="Checked In" <?= $statusFilter==='Checked In'?'selected':'' ?>>Checked In</option>
      <option value="Checked Out" <?= $statusFilter==='Checked Out'?'selected':'' ?>>Checked Out</option>
    </select>
    <button type="submit" class="btn btn-outline btn-sm">Filter</button>
    <span class="spacer"><?= count($occupancies) ?> record(s)</span>
  </form>

  <div class="card">
    <div class="table-wrap">
      <table>
        <thead><tr><th>Resident</th><th>Room</th><th>Check-In</th><th>Check-Out</th><th>Status</th><th class="text-right">Actions</th></tr></thead>
        <tbody>
          <?php if (empty($occupancies)): ?>
            <tr><td colspan="6" class="empty-state">No occupancy records found.</td></tr>
          <?php else: foreach ($occupancies as $o): ?>
            <tr>
              <td><div class="cell-title"><?= h($o['student_name']) ?></div><div class="cell-sub"><?= h($o['student_id_number'] ?: '—') ?></div></td>
              <td><div class="cell-title"><?= h($o['building']) ?> — Rm <?= h($o['room_number']) ?></div><div class="cell-sub"><?= h($o['room_type']) ?> · <?= format_peso($o['monthly_rate']) ?>/mo</div></td>
              <td class="cell-sub"><?= format_date($o['check_in_date']) ?></td>
              <td class="cell-sub"><?= format_date($o['check_out_date']) ?></td>
              <td>
                <?= badge_html($o['status']) ?>
                <?php if ($o['status']==='Checked In' && (int)$o['unpaid_cnt']>0): ?>
                  <span class="badge badge-red"><?= (int)$o['unpaid_cnt'] ?> unpaid</span>
                <?php endif; ?>
              </td>
              <td class="text-right">
                <?php if ($isManager): ?>
                  <div class="actions">
                    <?php if ($o['status']==='Assigned'): ?>
                      <button type="button" class="btn btn-success btn-sm" onclick="openOccModal('check_in',<?= (int)$o['id'] ?>,'<?= h(addslashes($o['student_name'])) ?>')">Check In</button>
                    <?php endif; ?>
                    <?php if ($o['status']==='Assigned' || $o['status']==='Checked In'): ?>
                      <button type="button" class="btn btn-outline btn-sm" onclick="openTransferModal(<?= (int)$o['id'] ?>,'<?= h(addslashes($o['student_name'])) ?>')">Transfer</button>
                    <?php endif; ?>
                    <?php if ($o['status']==='Checked In'): ?>
                      <button type="button" class="btn btn-outline-danger btn-sm" onclick="openOccModal('check_out',<?= (int)$o['id'] ?>,'<?= h(addslashes($o['student_name'])) ?>',<?= (int)$o['unpaid_cnt'] ?>)">Check Out</button>
                    <?php endif; ?>
                  </div>
                <?php endif; ?>
              </td>
            </tr>
          <?php endforeach; endif; ?>
        </tbody>
      </table>
    </div>
  </div>

  <?php if ($isManager): ?>
  <div class="modal-overlay" id="occDateModal" onclick="if(event.target===this) closeModal('occDateModal')">
    <div class="modal modal-sm">
      <div class="modal-head"><h3 id="occTitle">Record Date</h3><button class="modal-close" onclick="closeModal('occDateModal')">&times;</button></div>
      <div class="modal-body">
        <div id="occWarn" class="alert alert-error" style="display:none;margin-bottom:12px;font-size:12px;"></div>
        <form method="post">
          <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
          <input type="hidden" name="action" id="occ_action" />
          <input type="hidden" name="occupancy_id" id="occ_id" />
          <div class="form-group"><label id="occDateLabel">Date *</label><input type="date" name="check_in_date" id="occ_date" class="input" required value="<?= date('Y-m-d') ?>" /></div>
          <div class="modal-foot">
            <button type="button" class="btn btn-outline" onclick="closeModal('occDateModal')">Cancel</button>
            <button type="submit" class="btn btn-primary" id="occ_btn">Confirm</button>
          </div>
        </form>
      </div>
    </div>
  </div>

  <div class="modal-overlay" id="transferModal" onclick="if(event.target===this) closeModal('transferModal')">
    <div class="modal modal-sm">
      <div class="modal-head"><h3 id="trTitle">Transfer Resident</h3><button class="modal-close" onclick="closeModal('transferModal')">&times;</button></div>
      <div class="modal-body">
        <form method="post">
          <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
          <input type="hidden" name="action" value="transfer" />
          <input type="hidden" name="occupancy_id" id="tr_id" />
          <div class="form-group"><label>Destination Available Room *</label>
            <select name="new_room_id" class="input" required>
              <option value="">— Select room —</option>
              <?php foreach ($allRooms as $rm): if ($rm['status']==='Available' && (int)$rm['vacant_beds']>0): ?>
                <option value="<?= (int)$rm['id'] ?>"><?= h($rm['building']) ?> — Rm <?= h($rm['room_number']) ?> (<?= (int)$rm['vacant_beds'] ?> vacant · &#8369;<?= number_format((float)$rm['monthly_rate']) ?>)</option>
              <?php endif; endforeach; ?>
            </select>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-outline" onclick="closeModal('transferModal')">Cancel</button>
            <button type="submit" class="btn btn-primary">Confirm Transfer</button>
          </div>
        </form>
      </div>
    </div>
  </div>
  <script>
  function openOccModal(type, id, name, unpaidCnt) {
    document.getElementById('occ_action').value = type;
    document.getElementById('occ_id').value = id;
    const dInput = document.getElementById('occ_date');
    const warn = document.getElementById('occWarn');
    if (type === 'check_in') {
      document.getElementById('occTitle').textContent = 'Check In — ' + name;
      document.getElementById('occDateLabel').textContent = 'Check-In Date *';
      dInput.name = 'check_in_date';
      document.getElementById('occ_btn').className = 'btn btn-success';
      document.getElementById('occ_btn').textContent = 'Confirm Check-In';
      warn.style.display = 'none';
    } else {
      document.getElementById('occTitle').textContent = 'Check Out — ' + name;
      document.getElementById('occDateLabel').textContent = 'Check-Out Date *';
      dInput.name = 'check_out_date';
      document.getElementById('occ_btn').className = 'btn btn-danger';
      document.getElementById('occ_btn').textContent = 'Confirm Check-Out';
      if (unpaidCnt > 0) {
        warn.style.display = 'block';
        warn.textContent = 'BR-08 Warning: Resident has ' + unpaidCnt + ' unpaid/overdue bill(s). Check-out will be blocked until cleared.';
      } else {
        warn.style.display = 'none';
      }
    }
    openModal('occDateModal');
  }
  function openTransferModal(id, name) {
    document.getElementById('tr_id').value = id;
    document.getElementById('trTitle').textContent = 'Transfer — ' + name;
    openModal('transferModal');
  }
  </script>
  <?php endif; ?>
<?php endif; ?>
<?php include __DIR__ . '/includes/footer.php'; ?>

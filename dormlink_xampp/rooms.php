<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_role(['admin','manager','student']);
$isManager = $user['role'] === 'manager';
$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isManager) {
    verify_csrf();
    $action = $_POST['action'] ?? '';

    if ($action === 'add' || $action === 'edit') {
        $id = (int)($_POST['room_id'] ?? 0);
        $building = trim($_POST['building'] ?? '');
        $roomNumber = trim($_POST['room_number'] ?? '');
        $roomType = $_POST['room_type'] ?? 'Double';
        $capacity = max(1, (int)($_POST['bed_capacity'] ?? 1));
        $rate = max(0, (float)($_POST['monthly_rate'] ?? 0));
        $floor = trim($_POST['floor'] ?? '');
        $desc = trim($_POST['description'] ?? '');

        if ($action === 'add') {
            $dup = $pdo->prepare('SELECT id FROM rooms WHERE LOWER(building)=LOWER(?) AND LOWER(room_number)=LOWER(?)');
            $dup->execute([$building, $roomNumber]);
            if ($dup->fetch()) {
                set_flash('error', "Room {$roomNumber} already exists in {$building}.");
            } else {
                $pdo->prepare(
                    "INSERT INTO rooms (building, room_number, room_type, bed_capacity, monthly_rate, status, floor, description)
                     VALUES (?, ?, ?, ?, ?, 'Available', ?, ?)"
                )->execute([$building, $roomNumber, $roomType, $capacity, $rate, $floor ?: null, $desc ?: null]);
                log_activity('ADD_ROOM', "Added {$building} Room {$roomNumber} ({$roomType}, {$capacity} beds, PHP {$rate}/mo).", 'room', (int)$pdo->lastInsertId());
                set_flash('success', "Room {$building} - {$roomNumber} added.");
            }
        } else {
            $occupied = get_room_occupied_beds($id);
            if ($capacity < $occupied) {
                set_flash('error', "Bed capacity cannot be less than current assigned/checked-in count ({$occupied}) (BR-01).");
            } else {
                $dup = $pdo->prepare('SELECT id FROM rooms WHERE LOWER(building)=LOWER(?) AND LOWER(room_number)=LOWER(?) AND id != ?');
                $dup->execute([$building, $roomNumber, $id]);
                if ($dup->fetch()) {
                    set_flash('error', "Room {$roomNumber} already exists in {$building}.");
                } else {
                    $pdo->prepare(
                        'UPDATE rooms SET building=?, room_number=?, room_type=?, bed_capacity=?, monthly_rate=?, floor=?, description=? WHERE id=?'
                    )->execute([$building, $roomNumber, $roomType, $capacity, $rate, $floor ?: null, $desc ?: null, $id]);
                    sync_room_status($id);
                    log_activity('EDIT_ROOM', "Updated {$building} Room {$roomNumber}.", 'room', $id);
                    set_flash('success', 'Room details updated.');
                }
            }
        }
    } elseif ($action === 'status') {
        $id = (int)($_POST['room_id'] ?? 0);
        $status = $_POST['status'] ?? 'Available';
        if (in_array($status, ['Available','Full','Under Maintenance'], true)) {
            $rStmt = $pdo->prepare('SELECT building, room_number, bed_capacity FROM rooms WHERE id=?');
            $rStmt->execute([$id]);
            $rm = $rStmt->fetch();
            $occ = get_room_occupied_beds($id);
            if ($status === 'Available' && $rm && $occ >= (int)$rm['bed_capacity']) {
                set_flash('error', "Cannot set to Available because all {$rm['bed_capacity']} bed(s) are occupied/reserved (BR-01).");
            } elseif ($rm) {
                $pdo->prepare('UPDATE rooms SET status=? WHERE id=?')->execute([$status, $id]);
                log_activity('UPDATE_ROOM_STATUS', "Set {$rm['building']} Room {$rm['room_number']} to {$status}.", 'room', $id);
                set_flash('success', "Room status updated to {$status}.");
            }
        }
    }
    redirect('rooms.php');
}

$bFilter = $_GET['building'] ?? 'all';
$tFilter = $_GET['room_type'] ?? 'all';
$sFilter = $_GET['status'] ?? 'all';

$conds = [];
$params = [];
if ($bFilter !== 'all') { $conds[] = 'r.building = ?'; $params[] = $bFilter; }
if ($tFilter !== 'all') { $conds[] = 'r.room_type = ?'; $params[] = $tFilter; }
if ($sFilter !== 'all') { $conds[] = 'r.status = ?'; $params[] = $sFilter; }
$where = $conds ? 'WHERE ' . implode(' AND ', $conds) : '';

$stmt = $pdo->prepare(
    "SELECT r.*,
            COALESCE(SUM(CASE WHEN o.status IN ('Assigned','Checked In') THEN 1 ELSE 0 END), 0) AS occupied_beds
     FROM rooms r
     LEFT JOIN occupancies o ON o.room_id = r.id
     {$where}
     GROUP BY r.id
     ORDER BY r.building ASC, r.room_number ASC"
);
$stmt->execute($params);
$rooms = $stmt->fetchAll();
$buildings = $pdo->query('SELECT DISTINCT building FROM rooms ORDER BY building')->fetchAll(PDO::FETCH_COLUMN);

$pageTitle = 'Rooms & Dorms';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div>
    <h2>Rooms &amp; Dormitory Buildings</h2>
    <p><?= $isManager ? 'Add rooms, edit details, set statuses, and track vacant beds (FR-12 to FR-16).' : 'Browse dormitory rooms, monthly rates, and vacant bed counts (FR-16).' ?></p>
  </div>
  <?php if ($isManager): ?>
    <button type="button" class="btn btn-primary" onclick="openAddRoom()">+ Add Room</button>
  <?php endif; ?>
</div>

<form method="get" class="filter-bar">
  <select name="building" class="input" style="width:auto;">
    <option value="all">All Buildings</option>
    <?php foreach ($buildings as $b): ?>
      <option value="<?= h($b) ?>" <?= $bFilter===$b?'selected':'' ?>><?= h($b) ?></option>
    <?php endforeach; ?>
  </select>
  <select name="room_type" class="input" style="width:auto;">
    <option value="all">All Room Types</option>
    <?php foreach (['Single','Double','Quad','Dormitory'] as $t): ?>
      <option value="<?= $t ?>" <?= $tFilter===$t?'selected':'' ?>><?= $t ?></option>
    <?php endforeach; ?>
  </select>
  <select name="status" class="input" style="width:auto;">
    <option value="all">All Statuses</option>
    <?php foreach (['Available','Full','Under Maintenance'] as $st): ?>
      <option value="<?= $st ?>" <?= $sFilter===$st?'selected':'' ?>><?= $st ?></option>
    <?php endforeach; ?>
  </select>
  <button type="submit" class="btn btn-outline btn-sm">Apply Filters</button>
  <span class="spacer"><?= count($rooms) ?> room(s)</span>
</form>

<?php if (empty($rooms)): ?>
  <div class="card empty-state">No rooms match the selected filters.</div>
<?php else: ?>
  <div class="grid-3">
    <?php foreach ($rooms as $r):
      $occ = (int)$r['occupied_beds'];
      $cap = (int)$r['bed_capacity'];
      $vac = max(0, $cap - $occ);
      $pct = $cap > 0 ? min(100, round(($occ / $cap) * 100)) : 0;
      $fillCls = $r['status']==='Under Maintenance' ? 'maint' : ($pct>=100 ? 'full' : '');
    ?>
      <div class="card card-pad" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px;">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <div class="cell-sub"><?= h($r['building']) ?><?= $r['floor'] ? ' · ' . h($r['floor']) : '' ?></div>
              <h3 style="font-size:18px;margin-top:2px;">Room <?= h($r['room_number']) ?></h3>
            </div>
            <?= badge_html($r['status']) ?>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px;">
            <span class="badge badge-gray"><?= h($r['room_type']) ?></span>
            <strong class="tabular" style="color:var(--navy-800);font-size:15px;"><?= format_peso($r['monthly_rate']) ?><span style="font-size:11px;font-weight:500;color:var(--muted);">/mo</span></strong>
          </div>

          <?php if ($r['description']): ?>
            <p class="cell-sub" style="margin-top:8px;"><?= h($r['description']) ?></p>
          <?php endif; ?>

          <div style="margin-top:12px;padding-top:10px;border-top:1px solid #f1f5f9;">
            <div style="display:flex;justify-content:space-between;font-size:12px;">
              <span style="color:#475569;"><?= $occ ?> / <?= $cap ?> occupied</span>
              <strong style="color:<?= ($vac>0 && $r['status']==='Available')?'#047857':'#64748b' ?>;"><?= $vac ?> vacant bed<?= $vac===1?'':'s' ?></strong>
            </div>
            <div class="progress-track"><div class="progress-fill <?= $fillCls ?>" style="width:<?= $pct ?>%;"></div></div>
          </div>
        </div>

        <?php if ($isManager): ?>
          <div style="display:flex;gap:8px;padding-top:10px;border-top:1px solid #f1f5f9;">
            <form method="post" style="flex:1;">
              <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
              <input type="hidden" name="action" value="status" />
              <input type="hidden" name="room_id" value="<?= (int)$r['id'] ?>" />
              <select name="status" class="input" style="padding:6px 8px;font-size:12px;" onchange="this.form.submit()">
                <?php foreach (['Available','Full','Under Maintenance'] as $st): ?>
                  <option value="<?= $st ?>" <?= $r['status']===$st?'selected':'' ?>><?= $st ?></option>
                <?php endforeach; ?>
              </select>
            </form>
            <button type="button" class="btn btn-outline btn-sm" onclick='openEditRoom(<?= json_encode([
              'id'=>(int)$r['id'],'building'=>$r['building'],'room_number'=>$r['room_number'],'room_type'=>$r['room_type'],
              'bed_capacity'=>(int)$r['bed_capacity'],'monthly_rate'=>(float)$r['monthly_rate'],'floor'=>$r['floor']??'','description'=>$r['description']??''
            ], JSON_HEX_APOS|JSON_HEX_QUOT) ?>)'>Edit</button>
          </div>
        <?php endif; ?>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>

<?php if ($isManager): ?>
<div class="modal-overlay" id="roomModal" onclick="if(event.target===this) closeModal('roomModal')">
  <div class="modal">
    <div class="modal-head"><h3 id="roomModalTitle">Add New Room</h3><button class="modal-close" onclick="closeModal('roomModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" id="rm_action" value="add" />
        <input type="hidden" name="room_id" id="rm_id" />
        <div class="form-grid">
          <div class="form-group"><label>Building *</label><input name="building" id="rm_building" class="input" required value="Acacia Hall" /></div>
          <div class="form-group"><label>Room Number *</label><input name="room_number" id="rm_number" class="input" required placeholder="e.g. 204" /></div>
        </div>
        <div class="grid-3">
          <div class="form-group"><label>Room Type *</label>
            <select name="room_type" id="rm_type" class="input">
              <option>Single</option><option selected>Double</option><option>Quad</option><option>Dormitory</option>
            </select>
          </div>
          <div class="form-group"><label>Bed Capacity *</label><input type="number" min="1" max="20" name="bed_capacity" id="rm_cap" class="input" required value="2" /></div>
          <div class="form-group"><label>Monthly Rate (&#8369;) *</label><input type="number" min="0" step="0.01" name="monthly_rate" id="rm_rate" class="input" required value="3500" /></div>
        </div>
        <div class="form-group"><label>Floor</label><input name="floor" id="rm_floor" class="input" placeholder="e.g. 2nd Floor" /></div>
        <div class="form-group"><label>Description</label><textarea name="description" id="rm_desc" rows="2" class="input"></textarea></div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" onclick="closeModal('roomModal')">Cancel</button>
          <button type="submit" class="btn btn-primary" id="rm_submit">Add Room</button>
        </div>
      </form>
    </div>
  </div>
</div>
<script>
function openAddRoom() {
  document.getElementById('roomModalTitle').textContent = 'Add New Room';
  document.getElementById('rm_action').value = 'add';
  document.getElementById('rm_id').value = '';
  document.getElementById('rm_building').value = 'Acacia Hall';
  document.getElementById('rm_number').value = '';
  document.getElementById('rm_type').value = 'Double';
  document.getElementById('rm_cap').value = 2;
  document.getElementById('rm_rate').value = 3500;
  document.getElementById('rm_floor').value = '';
  document.getElementById('rm_desc').value = '';
  document.getElementById('rm_submit').textContent = 'Add Room';
  openModal('roomModal');
}
function openEditRoom(r) {
  document.getElementById('roomModalTitle').textContent = 'Edit ' + r.building + ' Room ' + r.room_number;
  document.getElementById('rm_action').value = 'edit';
  document.getElementById('rm_id').value = r.id;
  document.getElementById('rm_building').value = r.building;
  document.getElementById('rm_number').value = r.room_number;
  document.getElementById('rm_type').value = r.room_type;
  document.getElementById('rm_cap').value = r.bed_capacity;
  document.getElementById('rm_rate').value = r.monthly_rate;
  document.getElementById('rm_floor').value = r.floor;
  document.getElementById('rm_desc').value = r.description;
  document.getElementById('rm_submit').textContent = 'Save Changes';
  openModal('roomModal');
}
</script>
<?php endif; ?>
<?php include __DIR__ . '/includes/footer.php'; ?>

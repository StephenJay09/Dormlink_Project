<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_login();
refresh_overdue_bills();
$pdo = get_db();
$pageTitle = 'Dashboard';
include __DIR__ . '/includes/header.php';

if ($user['role'] === 'admin'):
    $uStats = $pdo->query(
        "SELECT COUNT(*) total_users,
                SUM(status='active') active_users,
                SUM(role='student') students,
                SUM(role='manager') managers
         FROM users"
    )->fetch();
    $totalBeds = (int)$pdo->query('SELECT COALESCE(SUM(bed_capacity),0) FROM rooms')->fetchColumn();
    $occBeds = (int)$pdo->query("SELECT COUNT(*) FROM occupancies WHERE status IN ('Assigned','Checked In')")->fetchColumn();
    $collected = (float)$pdo->query('SELECT COALESCE(SUM(amount),0) FROM payments')->fetchColumn();
    $openMaint = (int)$pdo->query("SELECT COUNT(*) FROM maintenance_requests WHERE status != 'Completed'")->fetchColumn();
    $logs = $pdo->query('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 8')->fetchAll();
?>
  <div class="page-head">
    <div>
      <h2>Welcome, <?= h($user['full_name']) ?></h2>
      <p>System-wide overview of user accounts, occupancy, collections, and audit activity.</p>
    </div>
    <a href="reports.php" class="btn btn-primary">View Reports &rarr;</a>
  </div>

  <div class="grid-4">
    <div class="stat-card"><div><div class="stat-label">Active Users</div><div class="stat-val"><?= (int)$uStats['active_users'] ?> / <?= (int)$uStats['total_users'] ?></div><div class="stat-sub"><?= (int)$uStats['students'] ?> students · <?= (int)$uStats['managers'] ?> manager(s)</div></div><div class="stat-icon ic-navy">&#128101;</div></div>
    <div class="stat-card"><div><div class="stat-label">Bed Occupancy</div><div class="stat-val"><?= $occBeds ?> / <?= $totalBeds ?></div><div class="stat-sub"><?= max(0, $totalBeds - $occBeds) ?> vacant bed(s)</div></div><div class="stat-icon ic-green">&#128719;</div></div>
    <div class="stat-card"><div><div class="stat-label">Total Collected</div><div class="stat-val"><?= format_peso($collected) ?></div><div class="stat-sub">All verified receipts</div></div><div class="stat-icon ic-purple">&#128179;</div></div>
    <div class="stat-card"><div><div class="stat-label">Open Maintenance</div><div class="stat-val"><?= $openMaint ?></div><div class="stat-sub">Awaiting completion</div></div><div class="stat-icon ic-amber">&#128295;</div></div>
  </div>

  <div class="card">
    <div class="card-head">
      <h3>Recent System Activity</h3>
      <a href="activity_logs.php">View all logs &rarr;</a>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>User</th><th>Action</th><th>Details</th><th>Date / Time</th></tr></thead>
        <tbody>
          <?php foreach ($logs as $l): ?>
            <tr>
              <td class="cell-title"><?= h($l['user_name']) ?></td>
              <td><span class="mono" style="font-size:11px;background:#f1f5f9;padding:2px 6px;border-radius:5px;"><?= h($l['action']) ?></span></td>
              <td class="cell-sub"><?= h($l['details']) ?></td>
              <td class="cell-sub"><?= format_datetime($l['created_at']) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>

<?php elseif ($user['role'] === 'manager'):
    $totalBeds = (int)$pdo->query('SELECT COALESCE(SUM(bed_capacity),0) FROM rooms')->fetchColumn();
    $checkedIn = (int)$pdo->query("SELECT COUNT(*) FROM occupancies WHERE status='Checked In'")->fetchColumn();
    $assigned = (int)$pdo->query("SELECT COUNT(*) FROM occupancies WHERE status='Assigned'")->fetchColumn();
    $pendingApps = (int)$pdo->query("SELECT COUNT(*) FROM applications WHERE status='Pending'")->fetchColumn();
    $pendingProofs = (int)$pdo->query("SELECT COUNT(*) FROM payment_proofs WHERE status='Pending'")->fetchColumn();
    $overdueBills = (int)$pdo->query("SELECT COUNT(*) FROM bills WHERE status='Overdue'")->fetchColumn();
    $openMaint = (int)$pdo->query("SELECT COUNT(*) FROM maintenance_requests WHERE status != 'Completed'")->fetchColumn();
    $monthCollected = (float)$pdo->query("SELECT COALESCE(SUM(amount),0) FROM payments WHERE DATE_FORMAT(payment_date,'%Y-%m') = DATE_FORMAT(CURDATE(),'%Y-%m')")->fetchColumn();

    $byBuilding = $pdo->query(
        "SELECT r.building, SUM(r.bed_capacity) total_beds,
                (SELECT COUNT(*) FROM occupancies o JOIN rooms rr ON rr.id = o.room_id
                 WHERE rr.building = r.building AND o.status IN ('Assigned','Checked In')) occupied_beds
         FROM rooms r GROUP BY r.building ORDER BY r.building"
    )->fetchAll();

    $pendingList = $pdo->query(
        "SELECT a.*, u.full_name student_name, u.student_id_number
         FROM applications a JOIN users u ON u.id = a.student_id
         WHERE a.status='Pending' ORDER BY a.id DESC LIMIT 5"
    )->fetchAll();
?>
  <div class="page-head">
    <div>
      <h2>Operations Dashboard</h2>
      <p>Live dormitory status, pending applications, payment proofs, and maintenance.</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <a href="applications.php" class="btn btn-outline btn-sm">Review Apps (<?= $pendingApps ?>)</a>
      <a href="billing.php?tab=proofs" class="btn btn-primary btn-sm">Verify Proofs (<?= $pendingProofs ?>)</a>
    </div>
  </div>

  <div class="grid-4">
    <div class="stat-card"><div><div class="stat-label">Checked-In Residents</div><div class="stat-val"><?= $checkedIn ?></div><div class="stat-sub"><?= $assigned ?> approved awaiting check-in</div></div><div class="stat-icon ic-green">&#128682;</div></div>
    <div class="stat-card"><div><div class="stat-label">Pending Applications</div><div class="stat-val"><?= $pendingApps ?></div><div class="stat-sub"><?= max(0, $totalBeds - $checkedIn - $assigned) ?> vacant bed(s)</div></div><div class="stat-icon ic-amber">&#128196;</div></div>
    <div class="stat-card"><div><div class="stat-label">This Month Collected</div><div class="stat-val"><?= format_peso($monthCollected) ?></div><div class="stat-sub"><?= $pendingProofs ?> proof(s) pending review</div></div><div class="stat-icon ic-navy">&#128179;</div></div>
    <div class="stat-card"><div><div class="stat-label">Overdue / Repairs</div><div class="stat-val"><?= $overdueBills ?> / <?= $openMaint ?></div><div class="stat-sub">Overdue bills · Active maintenance</div></div><div class="stat-icon ic-red">&#9888;</div></div>
  </div>

  <div class="grid-12">
    <div class="card card-pad col-7">
      <h3 style="margin-bottom:14px;">Bed Occupancy by Building</h3>
      <?php foreach ($byBuilding as $b):
        $tot = max(1, (int)$b['total_beds']);
        $occ = (int)$b['occupied_beds'];
        $vac = max(0, (int)$b['total_beds'] - $occ);
        $occPct = round(($occ / $tot) * 100);
        $vacPct = 100 - $occPct;
      ?>
        <div class="bar-row">
          <div class="bar-meta">
            <strong><?= h($b['building']) ?></strong>
            <span class="tabular" style="color:var(--muted);"><?= $occ ?> occupied · <?= $vac ?> vacant (<?= (int)$b['total_beds'] ?> beds)</span>
          </div>
          <div class="bar-dual">
            <div class="bar-occ" style="width:<?= $occPct ?>%;"></div>
            <div class="bar-vac" style="width:<?= $vacPct ?>%;"></div>
          </div>
        </div>
      <?php endforeach; ?>
      <div style="display:flex;gap:14px;font-size:11.5px;color:var(--muted);margin-top:8px;">
        <span><span style="display:inline-block;width:10px;height:10px;background:var(--navy-800);border-radius:3px;margin-right:4px;"></span>Occupied / Reserved</span>
        <span><span style="display:inline-block;width:10px;height:10px;background:#10b981;border-radius:3px;margin-right:4px;"></span>Vacant Beds</span>
      </div>
    </div>

    <div class="card col-5">
      <div class="card-head">
        <h3>Pending Applications</h3>
        <a href="applications.php">Manage &rarr;</a>
      </div>
      <?php if (empty($pendingList)): ?>
        <div class="empty-state" style="padding:28px;">All applications have been reviewed.</div>
      <?php else: ?>
        <div style="divide-y:1px solid #f1f5f9;">
          <?php foreach ($pendingList as $a): ?>
            <div style="padding:12px 18px;border-bottom:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div class="cell-title"><?= h($a['student_name']) ?></div>
                <div class="cell-sub"><?= h($a['preferred_room_type']) ?> · Start <?= format_date($a['intended_start_date']) ?></div>
              </div>
              <?= badge_html('Pending') ?>
            </div>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>
  </div>

<?php elseif ($user['role'] === 'student'):
    $rmStmt = $pdo->prepare(
        "SELECT o.status, o.check_in_date, r.building, r.room_number, r.room_type
         FROM occupancies o JOIN rooms r ON r.id = o.room_id
         WHERE o.student_id = ? AND o.status IN ('Assigned','Checked In') ORDER BY o.id DESC LIMIT 1"
    );
    $rmStmt->execute([$user['id']]);
    $myRoom = $rmStmt->fetch();

    $apStmt = $pdo->prepare('SELECT status, preferred_room_type FROM applications WHERE student_id = ? ORDER BY id DESC LIMIT 1');
    $apStmt->execute([$user['id']]);
    $myApp = $apStmt->fetch();

    $bStmt = $pdo->prepare(
        "SELECT COALESCE(SUM(amount_due),0) - COALESCE((SELECT SUM(amount) FROM payments WHERE student_id = ?),0) bal,
                SUM(status='Overdue') overdue_cnt
         FROM bills WHERE student_id = ?"
    );
    $bStmt->execute([$user['id'], $user['id']]);
    $bal = $bStmt->fetch();

    $mStmt = $pdo->prepare("SELECT COUNT(*) FROM maintenance_requests WHERE student_id = ? AND status != 'Completed'");
    $mStmt->execute([$user['id']]);
    $openMaint = (int)$mStmt->fetchColumn();

    $anns = $pdo->query("SELECT a.*, u.full_name posted_by_name FROM announcements a JOIN users u ON u.id = a.posted_by ORDER BY a.is_pinned DESC, a.id DESC LIMIT 4")->fetchAll();
?>
  <div class="page-head">
    <div>
      <h2>Hello, <?= h($user['full_name']) ?></h2>
      <p>Your dormitory room assignment, remaining balance, and announcements.</p>
    </div>
  </div>

  <div class="grid-4">
    <div class="stat-card"><div><div class="stat-label">Room Assignment</div><div class="stat-val"><?= $myRoom ? 'Rm ' . h($myRoom['room_number']) : 'None' ?></div><div class="stat-sub"><?= $myRoom ? h($myRoom['building']) . ' · ' . h($myRoom['status']) : 'Apply to reserve a bed' ?></div></div><div class="stat-icon ic-navy">&#128719;</div></div>
    <div class="stat-card"><div><div class="stat-label">Application</div><div class="stat-val"><?= h($myApp['status'] ?? 'None') ?></div><div class="stat-sub"><?= $myApp ? 'Preferred: ' . h($myApp['preferred_room_type']) : 'Not submitted yet' ?></div></div><div class="stat-icon ic-green">&#128196;</div></div>
    <div class="stat-card"><div><div class="stat-label">Balance Due</div><div class="stat-val"><?= format_peso(max(0, (float)$bal['bal'])) ?></div><div class="stat-sub"><?= (int)$bal['overdue_cnt'] > 0 ? (int)$bal['overdue_cnt'] . ' overdue bill(s)' : 'Account current' ?></div></div><div class="stat-icon <?= (int)$bal['overdue_cnt'] > 0 ? 'ic-red' : 'ic-purple' ?>">&#128179;</div></div>
    <div class="stat-card"><div><div class="stat-label">Open Repairs</div><div class="stat-val"><?= $openMaint ?></div><div class="stat-sub">Active maintenance tickets</div></div><div class="stat-icon ic-amber">&#128295;</div></div>
  </div>

  <div class="grid-12">
    <div class="card col-7">
      <div class="card-head">
        <h3>Dormitory Announcements</h3>
        <a href="announcements.php">View all &rarr;</a>
      </div>
      <?php foreach ($anns as $an): ?>
        <div style="padding:14px 18px;border-bottom:1px solid #f1f5f9;">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:4px;">
            <?php if ($an['is_pinned']): ?><span class="badge badge-amber">Pinned</span><?php endif; ?>
            <span class="badge badge-gray"><?= h($an['category']) ?></span>
            <span class="cell-sub" style="margin-left:auto;"><?= format_date($an['created_at']) ?></span>
          </div>
          <div class="cell-title"><?= h($an['title']) ?></div>
          <p class="cell-sub" style="margin-top:3px;"><?= h($an['message']) ?></p>
        </div>
      <?php endforeach; ?>
    </div>

    <div class="card card-pad col-5" style="display:flex;flex-direction:column;gap:10px;">
      <h3>Quick Actions</h3>
      <a href="rooms.php" class="btn btn-outline" style="justify-content:space-between;"><span>Browse Available Rooms</span><span>&rarr;</span></a>
      <a href="applications.php" class="btn btn-outline" style="justify-content:space-between;"><span>Dorm Application</span><span>&rarr;</span></a>
      <a href="billing.php" class="btn btn-outline" style="justify-content:space-between;"><span>Bills &amp; Payment History</span><span>&rarr;</span></a>
      <a href="maintenance.php" class="btn btn-outline" style="justify-content:space-between;"><span>Submit Maintenance Request</span><span>&rarr;</span></a>
    </div>
  </div>

<?php else: // Maintenance Staff
    $cStmt = $pdo->prepare(
        "SELECT COUNT(*) total,
                SUM(status='Assigned') assigned_cnt,
                SUM(status='In Progress') progress_cnt,
                SUM(status='Completed') completed_cnt
         FROM maintenance_requests WHERE assigned_to = ?"
    );
    $cStmt->execute([$user['id']]);
    $st = $cStmt->fetch();

    $qStmt = $pdo->prepare(
        "SELECT m.*, r.building, r.room_number, u.full_name student_name
         FROM maintenance_requests m
         JOIN users u ON u.id = m.student_id
         LEFT JOIN rooms r ON r.id = m.room_id
         WHERE m.assigned_to = ? AND m.status != 'Completed'
         ORDER BY FIELD(m.priority,'Urgent','High','Normal','Low'), m.id ASC"
    );
    $qStmt->execute([$user['id']]);
    $queue = $qStmt->fetchAll();
?>
  <div class="page-head">
    <div>
      <h2>Maintenance Workspace</h2>
      <p>View and update repair requests assigned to you (BR-10).</p>
    </div>
    <a href="maintenance.php" class="btn btn-primary btn-sm">Open Queue &rarr;</a>
  </div>

  <div class="grid-4">
    <div class="stat-card"><div><div class="stat-label">Total Assigned</div><div class="stat-val"><?= (int)$st['total'] ?></div></div><div class="stat-icon ic-navy">&#128295;</div></div>
    <div class="stat-card"><div><div class="stat-label">Assigned</div><div class="stat-val"><?= (int)$st['assigned_cnt'] ?></div></div><div class="stat-icon ic-amber">&#128337;</div></div>
    <div class="stat-card"><div><div class="stat-label">In Progress</div><div class="stat-val"><?= (int)$st['progress_cnt'] ?></div></div><div class="stat-icon ic-purple">&#9881;</div></div>
    <div class="stat-card"><div><div class="stat-label">Completed</div><div class="stat-val"><?= (int)$st['completed_cnt'] ?></div></div><div class="stat-icon ic-green">&#9989;</div></div>
  </div>

  <div class="card">
    <div class="card-head"><h3>Active Assigned Queue</h3><a href="maintenance.php">Manage all &rarr;</a></div>
    <?php if (empty($queue)): ?>
      <div class="empty-state">No pending maintenance requests assigned right now.</div>
    <?php else: ?>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Category</th><th>Room</th><th>Description</th><th>Priority</th><th>Status</th></tr></thead>
          <tbody>
            <?php foreach ($queue as $q): ?>
              <tr>
                <td class="mono">#<?= (int)$q['id'] ?></td>
                <td class="cell-title"><?= h($q['category']) ?></td>
                <td><?= $q['building'] ? h($q['building'] . ' Rm ' . $q['room_number']) : 'N/A' ?></td>
                <td class="cell-sub"><?= h($q['description']) ?></td>
                <td><?= badge_html($q['priority']) ?></td>
                <td><?= badge_html($q['status']) ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<?php include __DIR__ . '/includes/footer.php'; ?>

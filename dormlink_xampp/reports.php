<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

// FR-52: Reports strictly restricted to Administrator and Dorm Manager
$user = require_role(['admin','manager']);
$pdo = get_db();

$type = $_GET['type'] ?? 'occupancy';
if (!in_array($type, ['occupancy','payments','maintenance'], true)) $type = 'occupancy';

$date = $_GET['date'] ?? date('Y-m-d');
$start = $_GET['start_date'] ?? date('Y-m-d', strtotime('-60 days'));
$end = $_GET['end_date'] ?? date('Y-m-d');

$pageTitle = 'Reports';
include __DIR__ . '/includes/header.php';

$pdfQuery = $type === 'occupancy'
    ? "type=occupancy&date=" . urlencode($date)
    : "type={$type}&start_date=" . urlencode($start) . "&end_date=" . urlencode($end);
?>
<div class="page-head">
  <div>
    <h2>Reports &amp; PDF Exports</h2>
    <p>Generate occupancy, payment collection, and maintenance reports with PDF export (FR-48 to FR-52).</p>
  </div>
  <a href="export_pdf.php?<?= $pdfQuery ?>" class="btn btn-primary">&#128196; Export PDF</a>
</div>

<div class="filter-bar" style="justify-content:space-between;">
  <div class="tabs">
    <a href="reports.php?type=occupancy&date=<?= urlencode($date) ?>" class="tab-link <?= $type==='occupancy'?'active':'' ?>">Occupancy</a>
    <a href="reports.php?type=payments&start_date=<?= urlencode($start) ?>&end_date=<?= urlencode($end) ?>" class="tab-link <?= $type==='payments'?'active':'' ?>">Payment Collection</a>
    <a href="reports.php?type=maintenance&start_date=<?= urlencode($start) ?>&end_date=<?= urlencode($end) ?>" class="tab-link <?= $type==='maintenance'?'active':'' ?>">Maintenance</a>
  </div>
  <form method="get" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
    <input type="hidden" name="type" value="<?= h($type) ?>" />
    <?php if ($type === 'occupancy'): ?>
      <label style="font-size:12px;font-weight:600;color:#475569;">As of Date:</label>
      <input type="date" name="date" class="input" style="width:auto;" value="<?= h($date) ?>" />
    <?php else: ?>
      <label style="font-size:12px;font-weight:600;color:#475569;">From:</label>
      <input type="date" name="start_date" class="input" style="width:auto;" value="<?= h($start) ?>" />
      <label style="font-size:12px;font-weight:600;color:#475569;">To:</label>
      <input type="date" name="end_date" class="input" style="width:auto;" value="<?= h($end) ?>" />
    <?php endif; ?>
    <button type="submit" class="btn btn-outline btn-sm">Generate</button>
  </form>
</div>

<?php if ($type === 'occupancy'):
    $buildings = $pdo->query('SELECT building, COUNT(*) total_rooms, SUM(bed_capacity) total_beds FROM rooms GROUP BY building ORDER BY building')->fetchAll();
    $occStmt = $pdo->prepare(
        "SELECT COUNT(*) FROM occupancies o JOIN rooms r ON r.id = o.room_id
         WHERE r.building = ?
           AND (
             (o.status IN ('Checked In','Checked Out') AND o.check_in_date IS NOT NULL AND o.check_in_date <= ? AND (o.check_out_date IS NULL OR o.check_out_date >= ?))
             OR (o.status = 'Assigned' AND CURDATE() <= ?)
           )"
    );
    $rows = []; $totRooms = 0; $totBeds = 0; $totOcc = 0;
    foreach ($buildings as $b) {
        $occStmt->execute([$b['building'], $date, $date, $date]);
        $occ = min((int)$b['total_beds'], (int)$occStmt->fetchColumn());
        $vac = max(0, (int)$b['total_beds'] - $occ);
        $rate = (int)$b['total_beds'] > 0 ? round(($occ / (int)$b['total_beds']) * 100, 1) : 0;
        $rows[] = ['building'=>$b['building'],'rooms'=>(int)$b['total_rooms'],'beds'=>(int)$b['total_beds'],'occ'=>$occ,'vac'=>$vac,'rate'=>$rate];
        $totRooms += (int)$b['total_rooms']; $totBeds += (int)$b['total_beds']; $totOcc += $occ;
    }
    $totVac = max(0, $totBeds - $totOcc);
    $totRate = $totBeds > 0 ? round(($totOcc / $totBeds) * 100, 1) : 0;
?>
  <div class="grid-4">
    <div class="stat-card"><div><div class="stat-label">Total Beds</div><div class="stat-val"><?= $totBeds ?></div></div><div class="stat-icon ic-navy">&#128719;</div></div>
    <div class="stat-card"><div><div class="stat-label">Occupied</div><div class="stat-val" style="color:var(--navy-800);"><?= $totOcc ?></div></div><div class="stat-icon ic-purple">&#128101;</div></div>
    <div class="stat-card"><div><div class="stat-label">Vacant Beds</div><div class="stat-val" style="color:#047857;"><?= $totVac ?></div></div><div class="stat-icon ic-green">&#9989;</div></div>
    <div class="stat-card"><div><div class="stat-label">Occupancy Rate</div><div class="stat-val"><?= $totRate ?>%</div></div><div class="stat-icon ic-amber">&#128202;</div></div>
  </div>

  <div class="card">
    <div class="card-head"><h3>Occupancy by Building (as of <?= format_date($date) ?>)</h3></div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Building</th><th class="text-right">Rooms</th><th class="text-right">Total Beds</th><th class="text-right">Occupied</th><th class="text-right">Vacant</th><th class="text-right">Rate</th></tr></thead>
        <tbody>
          <?php foreach ($rows as $r): ?>
            <tr>
              <td class="cell-title"><?= h($r['building']) ?></td>
              <td class="text-right tabular"><?= $r['rooms'] ?></td>
              <td class="text-right tabular"><?= $r['beds'] ?></td>
              <td class="text-right tabular" style="font-weight:700;color:var(--navy-800);"><?= $r['occ'] ?></td>
              <td class="text-right tabular" style="font-weight:700;color:#047857;"><?= $r['vac'] ?></td>
              <td class="text-right tabular"><?= $r['rate'] ?>%</td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>

<?php elseif ($type === 'payments'):
    $stmt = $pdo->prepare(
        "SELECT p.*, u.full_name student_name, r.building, r.room_number
         FROM payments p JOIN bills b ON b.id = p.bill_id JOIN users u ON u.id = p.student_id JOIN rooms r ON r.id = b.room_id
         WHERE p.payment_date BETWEEN ? AND ? ORDER BY p.payment_date ASC, p.id ASC"
    );
    $stmt->execute([$start, $end]);
    $rows = $stmt->fetchAll();
    $total = array_sum(array_map(fn($r) => (float)$r['amount'], $rows));
?>
  <div class="grid-3">
    <div class="stat-card"><div><div class="stat-label">Total Collected</div><div class="stat-val" style="color:#047857;"><?= format_peso($total) ?></div></div><div class="stat-icon ic-green">&#128179;</div></div>
    <div class="stat-card"><div><div class="stat-label">Transactions</div><div class="stat-val"><?= count($rows) ?></div></div><div class="stat-icon ic-navy">&#128196;</div></div>
    <div class="stat-card"><div><div class="stat-label">Date Range</div><div class="stat-val" style="font-size:15px;"><?= format_date($start) ?> &ndash; <?= format_date($end) ?></div></div><div class="stat-icon ic-purple">&#128197;</div></div>
  </div>
  <div class="card">
    <div class="table-wrap">
      <table>
        <thead><tr><th>Receipt #</th><th>Date</th><th>Resident</th><th>Room</th><th>Method</th><th class="text-right">Amount</th></tr></thead>
        <tbody>
          <?php if (empty($rows)): ?>
            <tr><td colspan="6" class="empty-state">No payments recorded in this date range.</td></tr>
          <?php else: foreach ($rows as $r): ?>
            <tr>
              <td class="mono" style="font-weight:700;color:var(--navy-800);"><?= h($r['receipt_number']) ?></td>
              <td class="cell-sub"><?= format_date($r['payment_date']) ?></td>
              <td class="cell-title"><?= h($r['student_name']) ?></td>
              <td class="cell-sub"><?= h($r['building']) ?> Rm <?= h($r['room_number']) ?></td>
              <td><?= h($r['payment_method']) ?></td>
              <td class="text-right tabular" style="font-weight:700;color:#047857;"><?= format_peso($r['amount']) ?></td>
            </tr>
          <?php endforeach; endif; ?>
        </tbody>
      </table>
    </div>
  </div>

<?php else:
    $statuses = ['Open','Assigned','In Progress','Completed'];
    $cStmt = $pdo->prepare('SELECT status, COUNT(*) cnt FROM maintenance_requests WHERE DATE(created_at) BETWEEN ? AND ? GROUP BY status');
    $cStmt->execute([$start, $end]);
    $counts = array_fill_keys($statuses, 0);
    foreach ($cStmt->fetchAll() as $c) $counts[$c['status']] = (int)$c['cnt'];

    $dStmt = $pdo->prepare(
        "SELECT m.*, u.full_name student_name, r.building, r.room_number, st.full_name staff_name
         FROM maintenance_requests m JOIN users u ON u.id = m.student_id
         LEFT JOIN rooms r ON r.id = m.room_id LEFT JOIN users st ON st.id = m.assigned_to
         WHERE DATE(m.created_at) BETWEEN ? AND ? ORDER BY m.created_at DESC"
    );
    $dStmt->execute([$start, $end]);
    $rows = $dStmt->fetchAll();
?>
  <div class="grid-4">
    <?php foreach ($statuses as $s): ?>
      <div class="card card-pad"><?= badge_html($s) ?><div class="stat-val" style="margin-top:8px;"><?= $counts[$s] ?></div></div>
    <?php endforeach; ?>
  </div>
  <div class="card">
    <div class="table-wrap">
      <table>
        <thead><tr><th>ID</th><th>Date</th><th>Category</th><th>Room</th><th>Assigned Staff</th><th>Status</th></tr></thead>
        <tbody>
          <?php if (empty($rows)): ?>
            <tr><td colspan="6" class="empty-state">No maintenance requests in this date range.</td></tr>
          <?php else: foreach ($rows as $r): ?>
            <tr>
              <td class="mono">#<?= (int)$r['id'] ?></td>
              <td class="cell-sub"><?= format_date($r['created_at']) ?></td>
              <td class="cell-title"><?= h($r['category']) ?></td>
              <td class="cell-sub"><?= $r['building'] ? h($r['building'] . ' Rm ' . $r['room_number']) : 'N/A' ?></td>
              <td class="cell-sub"><?= h($r['staff_name'] ?: 'Unassigned') ?></td>
              <td><?= badge_html($r['status']) ?></td>
            </tr>
          <?php endforeach; endif; ?>
        </tbody>
      </table>
    </div>
  </div>
<?php endif; ?>
<?php include __DIR__ . '/includes/footer.php'; ?>

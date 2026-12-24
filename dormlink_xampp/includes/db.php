<?php
require_once dirname(__DIR__) . '/config/config.php';

function get_db(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        try {
            $pdo = new PDO($dsn, DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
        } catch (PDOException $e) {
            http_response_code(500);
            die(
                '<div style="font-family:system-ui,sans-serif;max-width:600px;margin:60px auto;padding:28px;border:1px solid #fecaca;background:#fef2f2;border-radius:14px;color:#7f1d1d;">'
                . '<h2 style="margin-top:0;">Database Connection Error</h2>'
                . '<p>Could not connect to MySQL database <code>' . htmlspecialchars(DB_NAME) . '</code>.</p>'
                . '<ol style="line-height:1.8;font-size:14px;">'
                . '<li>Make sure <strong>Apache</strong> and <strong>MySQL</strong> are started in the <strong>XAMPP Control Panel</strong>.</li>'
                . '<li>Open <strong>phpMyAdmin</strong> (<code>http://localhost/phpmyadmin</code>).</li>'
                . '<li>Import <code>database/dormlink.sql</code> to create <code>dormlink_db</code> and load the sample data.</li>'
                . '</ol>'
                . '<p style="font-size:12px;color:#991b1b;margin-bottom:0;"><strong>Details:</strong> ' . htmlspecialchars($e->getMessage()) . '</p>'
                . '</div>'
            );
        }
    }
    return $pdo;
}

// BR-01: Count beds assigned or currently checked in for a room
function get_room_occupied_beds(int $roomId): int {
    $stmt = get_db()->prepare("SELECT COUNT(*) FROM occupancies WHERE room_id = ? AND status IN ('Assigned','Checked In')");
    $stmt->execute([$roomId]);
    return (int)$stmt->fetchColumn();
}

// Auto-sync room status between Available and Full (preserves Under Maintenance)
function sync_room_status(int $roomId): void {
    $pdo = get_db();
    $stmt = $pdo->prepare('SELECT bed_capacity, status FROM rooms WHERE id = ?');
    $stmt->execute([$roomId]);
    $room = $stmt->fetch();
    if (!$room || $room['status'] === 'Under Maintenance') {
        return;
    }
    $occupied = get_room_occupied_beds($roomId);
    $next = $occupied >= (int)$room['bed_capacity'] ? 'Full' : 'Available';
    if ($next !== $room['status']) {
        $upd = $pdo->prepare('UPDATE rooms SET status = ? WHERE id = ?');
        $upd->execute([$next, $roomId]);
    }
}

// BR-07 & FR-36: Recalculate a bill's status based on verified payments & 7-day overdue threshold
function recalculate_bill_status(int $billId): array {
    $pdo = get_db();
    $stmt = $pdo->prepare('SELECT id, amount_due, due_date, status FROM bills WHERE id = ?');
    $stmt->execute([$billId]);
    $bill = $stmt->fetch();
    if (!$bill) {
        return ['status' => 'Unpaid', 'paid' => 0.0, 'remaining' => 0.0];
    }

    $pStmt = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) FROM payments WHERE bill_id = ?');
    $pStmt->execute([$billId]);
    $paid = round((float)$pStmt->fetchColumn(), 2);
    $due = round((float)$bill['amount_due'], 2);
    $remaining = max(0.0, round($due - $paid, 2));

    if ($paid >= $due) {
        $nextStatus = 'Paid';
    } else {
        $cutoff = date('Y-m-d', strtotime($bill['due_date'] . ' +7 days'));
        $today = date('Y-m-d');
        if ($today >= $cutoff) {
            $nextStatus = 'Overdue';
        } elseif ($paid > 0) {
            $nextStatus = 'Partial';
        } else {
            $nextStatus = 'Unpaid';
        }
    }

    if ($nextStatus !== $bill['status']) {
        $upd = $pdo->prepare('UPDATE bills SET status = ? WHERE id = ?');
        $upd->execute([$nextStatus, $billId]);
    }

    return ['status' => $nextStatus, 'paid' => $paid, 'remaining' => $remaining];
}

// FR-36: Automatically mark bills unpaid 7+ days after due date as Overdue
function refresh_overdue_bills(): int {
    $pdo = get_db();
    $rows = $pdo->query("SELECT id, status FROM bills WHERE status IN ('Unpaid','Partial')")->fetchAll();
    $updated = 0;
    foreach ($rows as $row) {
        $res = recalculate_bill_status((int)$row['id']);
        if ($res['status'] === 'Overdue' && $row['status'] !== 'Overdue') {
            $updated++;
        }
    }
    return $updated;
}

// FR-35 & BR-12: Generate unique sequential immutable receipt number (e.g., RCP-2026-00005)
function generate_receipt_number(): string {
    $year = date('Y');
    $prefix = "RCP-{$year}-";
    $stmt = get_db()->prepare('SELECT receipt_number FROM payments WHERE receipt_number LIKE ? ORDER BY id DESC LIMIT 1');
    $stmt->execute([$prefix . '%']);
    $last = $stmt->fetchColumn();
    $seq = 1;
    if ($last) {
        $parts = explode('-', $last);
        $seq = ((int)($parts[2] ?? 0)) + 1;
    }
    return $prefix . str_pad((string)$seq, 5, '0', STR_PAD_LEFT);
}

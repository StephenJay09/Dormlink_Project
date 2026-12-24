<?php
require_once __DIR__ . '/db.php';

function h(?string $value): string {
    return htmlspecialchars((string)$value, ENT_QUOTES, 'UTF-8');
}

function format_peso($amount): string {
    return '&#8369;' . number_format((float)$amount, 2);
}

function format_peso_plain($amount): string {
    return 'PHP ' . number_format((float)$amount, 2);
}

function format_date(?string $date): string {
    if (!$date) return '—';
    $ts = strtotime($date);
    return $ts ? date('M j, Y', $ts) : h($date);
}

function format_datetime(?string $dt): string {
    if (!$dt) return '—';
    $ts = strtotime($dt);
    return $ts ? date('M j, Y g:i A', $ts) : h($dt);
}

function role_label(string $role): string {
    return match ($role) {
        'admin' => 'Administrator',
        'manager' => 'Dorm Manager',
        'student' => 'Student',
        'maintenance' => 'Maintenance Staff',
        default => ucfirst($role),
    };
}

function badge_class(string $value): string {
    return match ($value) {
        'Available', 'Approved', 'Paid', 'Verified', 'Completed', 'Checked In', 'active' => 'badge-green',
        'Pending', 'Partial', 'Open', 'Warning', 'maintenance' => 'badge-amber',
        'Assigned', 'student', 'Normal' => 'badge-blue',
        'In Progress', 'admin' => 'badge-purple',
        'Rejected', 'Overdue', 'Under Maintenance', 'Major', 'Urgent' => 'badge-red',
        'Minor', 'High' => 'badge-orange',
        'manager' => 'badge-navy',
        default => 'badge-gray',
    };
}

function badge_html(string $value, ?string $label = null): string {
    $text = $label ?? ($value === 'active' ? 'Active' : ($value === 'inactive' ? 'Inactive' : role_label_or_raw($value)));
    return '<span class="badge ' . badge_class($value) . '">' . h($text) . '</span>';
}

function role_label_or_raw(string $v): string {
    return in_array($v, ['admin', 'manager', 'student', 'maintenance'], true) ? role_label($v) : $v;
}

function set_flash(string $type, string $message): void {
    $_SESSION['flash'] = ['type' => $type, 'message' => $message];
}

function get_flash(): ?array {
    if (!isset($_SESSION['flash'])) return null;
    $f = $_SESSION['flash'];
    unset($_SESSION['flash']);
    return $f;
}

// FR-11: Record user login and data changes in activity_logs
function log_activity(string $action, string $details, ?string $entityType = null, ?int $entityId = null, ?array $user = null): void {
    if ($user === null && !empty($_SESSION['user_id'])) {
        $stmt = get_db()->prepare('SELECT id, full_name, role FROM users WHERE id = ?');
        $stmt->execute([$_SESSION['user_id']]);
        $user = $stmt->fetch() ?: null;
    }
    $stmt = get_db()->prepare(
        'INSERT INTO activity_logs (user_id, user_name, user_role, action, entity_type, entity_id, details)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $user['id'] ?? null,
        $user['full_name'] ?? 'Guest',
        $user['role'] ?? 'system',
        $action,
        $entityType,
        $entityId,
        $details,
    ]);
}

// FR-24 & FR-42: Create notification for a user
function create_notification(int $userId, string $title, string $message, string $type = 'info', ?string $link = null): void {
    $stmt = get_db()->prepare(
        'INSERT INTO notifications (user_id, title, message, type, link) VALUES (?, ?, ?, ?, ?)'
    );
    $stmt->execute([$userId, $title, $message, $type, $link]);
}

// FR-18, FR-32, FR-38: Validate & save uploaded PDF/JPG/PNG (max 5 MB)
function handle_upload(array $file, string $subdir): array {
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        return ['ok' => false, 'error' => 'File upload failed or no file was selected.'];
    }
    if ($file['size'] > MAX_UPLOAD_BYTES) {
        return ['ok' => false, 'error' => 'File exceeds the maximum allowed size of 5 MB.'];
    }

    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    $allowedExt = ['pdf', 'jpg', 'jpeg', 'png'];
    if (!in_array($ext, $allowedExt, true)) {
        return ['ok' => false, 'error' => 'Only PDF, JPG, and PNG files are allowed.'];
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);
    $allowedMime = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!in_array($mime, $allowedMime, true)) {
        return ['ok' => false, 'error' => 'Invalid file content type. Only PDF, JPG, and PNG files are allowed.'];
    }

    $targetDir = UPLOAD_DIR . DIRECTORY_SEPARATOR . $subdir;
    if (!is_dir($targetDir)) {
        mkdir($targetDir, 0775, true);
    }

    $filename = time() . '-' . bin2hex(random_bytes(5)) . '.' . $ext;
    $dest = $targetDir . DIRECTORY_SEPARATOR . $filename;
    if (!move_uploaded_file($file['tmp_name'], $dest)) {
        return ['ok' => false, 'error' => 'Could not save uploaded file on server.'];
    }

    return ['ok' => true, 'filename' => $filename, 'original' => basename($file['name'])];
}

function redirect(string $url): void {
    header('Location: ' . $url);
    exit;
}

function unread_notifications(int $userId): array {
    $stmt = get_db()->prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 15');
    $stmt->execute([$userId]);
    $items = $stmt->fetchAll();
    $unread = 0;
    foreach ($items as $it) {
        if (!$it['is_read']) $unread++;
    }
    return ['items' => $items, 'unread' => $unread];
}

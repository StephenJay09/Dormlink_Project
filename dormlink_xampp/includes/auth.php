<?php
require_once __DIR__ . '/db.php';

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

function current_user(): ?array {
    if (empty($_SESSION['user_id'])) {
        return null;
    }
    static $cached = null;
    if ($cached !== null && (int)$cached['id'] === (int)$_SESSION['user_id']) {
        return $cached;
    }
    $stmt = get_db()->prepare('SELECT id, username, full_name, email, student_id_number, phone, role, status FROM users WHERE id = ?');
    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch();
    if (!$user || $user['status'] !== 'active') {
        // BR-09: Deactivated account cannot remain logged in
        session_unset();
        session_destroy();
        return null;
    }
    $cached = $user;
    return $user;
}

function require_login(): array {
    $user = current_user();
    if (!$user) {
        header('Location: index.php');
        exit;
    }
    return $user;
}

// FR-10 & FR-52: Restrict page strictly to permitted role(s)
function require_role(array $roles): array {
    $user = require_login();
    if (!in_array($user['role'], $roles, true)) {
        http_response_code(403);
        $pageTitle = 'Access Denied';
        include __DIR__ . '/header.php';
        echo '<div class="card empty-state">';
        echo '<div style="font-size:36px;margin-bottom:8px;">&#128274;</div>';
        echo '<h3>Access Denied</h3>';
        echo '<p>Your role (<strong>' . h(role_label($user['role'])) . '</strong>) does not have permission to view this page.</p>';
        echo '<a href="dashboard.php" class="btn btn-primary" style="margin-top:12px;">Return to Dashboard</a>';
        echo '</div>';
        include __DIR__ . '/footer.php';
        exit;
    }
    return $user;
}

function csrf_token(): string {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(24));
    }
    return $_SESSION['csrf_token'];
}

function verify_csrf(): void {
    $token = $_POST['csrf_token'] ?? '';
    if (!$token || !hash_equals($_SESSION['csrf_token'] ?? '', $token)) {
        set_flash('error', 'Security token mismatch. Please try submitting the form again.');
        $ref = $_SERVER['HTTP_REFERER'] ?? 'dashboard.php';
        header('Location: ' . $ref);
        exit;
    }
}

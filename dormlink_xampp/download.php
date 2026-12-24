<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_login();
$type = $_GET['type'] ?? '';
$file = basename($_GET['file'] ?? '');
$forceDownload = isset($_GET['download']);

$allowedTypes = ['applications', 'payments', 'maintenance'];
if (!in_array($type, $allowedTypes, true) || $file === '') {
    http_response_code(400);
    exit('Invalid file request.');
}

$pdo = get_db();
// Enforce ownership/role security
if ($user['role'] === 'student') {
    if ($type === 'applications') {
        $stmt = $pdo->prepare('SELECT id FROM applications WHERE student_id = ? AND (school_id_file = ? OR coe_file = ?)');
        $stmt->execute([$user['id'], $file, $file]);
        if (!$stmt->fetch()) { http_response_code(403); exit('Access denied.'); }
    } elseif ($type === 'payments') {
        $stmt = $pdo->prepare('SELECT id FROM payment_proofs WHERE student_id = ? AND file_path = ?');
        $stmt->execute([$user['id'], $file]);
        if (!$stmt->fetch()) { http_response_code(403); exit('Access denied.'); }
    } elseif ($type === 'maintenance') {
        $stmt = $pdo->prepare('SELECT id FROM maintenance_requests WHERE student_id = ? AND photo_file = ?');
        $stmt->execute([$user['id'], $file]);
        if (!$stmt->fetch()) { http_response_code(403); exit('Access denied.'); }
    }
} elseif ($user['role'] === 'maintenance') {
    if ($type !== 'maintenance') { http_response_code(403); exit('Access denied.'); }
    $stmt = $pdo->prepare('SELECT id FROM maintenance_requests WHERE assigned_to = ? AND photo_file = ?');
    $stmt->execute([$user['id'], $file]);
    if (!$stmt->fetch()) { http_response_code(403); exit('Access denied.'); }
}

$path = UPLOAD_DIR . DIRECTORY_SEPARATOR . $type . DIRECTORY_SEPARATOR . $file;
if (!is_file($path)) {
    http_response_code(404);
    exit('File not found.');
}

$ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
$mimeMap = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png'];
$mime = $mimeMap[$ext] ?? 'application/octet-stream';

header('Content-Type: ' . $mime);
header('Content-Length: ' . filesize($path));
header('Content-Disposition: ' . ($forceDownload ? 'attachment' : 'inline') . '; filename="' . $file . '"');
readfile($path);
exit;

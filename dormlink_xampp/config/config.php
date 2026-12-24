<?php
// =====================================================================
// DORMLINK Configuration (Default XAMPP / MariaDB Settings)
// Override locally via config/config.local.php (gitignored) if needed.
// =====================================================================

$localOverrides = [];
$localFile = __DIR__ . '/config.local.php';
if (is_file($localFile)) {
    $loaded = require $localFile;
    if (is_array($loaded)) {
        $localOverrides = $loaded;
    }
}

define('APP_NAME', 'DORMLINK');
define('APP_SUBTITLE', 'Integrated Dormitory Management and Student Accommodation System');

define('DB_HOST', $localOverrides['DB_HOST'] ?? '127.0.0.1');
define('DB_PORT', $localOverrides['DB_PORT'] ?? '3306');
define('DB_NAME', $localOverrides['DB_NAME'] ?? 'dormlink_db');
define('DB_USER', $localOverrides['DB_USER'] ?? 'root');
define('DB_PASS', $localOverrides['DB_PASS'] ?? '');

// File upload directories (FR-18, FR-32, FR-38: PDF/JPG/PNG, max 5 MB)
define('BASE_PATH', dirname(__DIR__));
define('UPLOAD_DIR', BASE_PATH . DIRECTORY_SEPARATOR . 'uploads');
define('MAX_UPLOAD_BYTES', 5 * 1024 * 1024); // 5 MB

date_default_timezone_set('Asia/Manila');

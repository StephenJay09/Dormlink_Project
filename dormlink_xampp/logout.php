<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = current_user();
if ($user) {
    log_activity('LOGOUT', "{$user['full_name']} logged out.", 'user', (int)$user['id'], $user);
}
session_unset();
session_destroy();
session_start();
set_flash('info', 'You have been logged out successfully.');
redirect('index.php');

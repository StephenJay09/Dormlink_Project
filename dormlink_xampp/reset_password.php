<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$token = trim($_GET['token'] ?? $_POST['token'] ?? '');
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $password = $_POST['password'] ?? '';
    $confirm = $_POST['confirm'] ?? '';

    if (strlen($password) < 6) {
        $error = 'Password must be at least 6 characters.';
    } elseif ($password !== $confirm) {
        $error = 'Passwords do not match.';
    } else {
        $pdo = get_db();
        $stmt = $pdo->prepare(
            'SELECT pr.*, u.full_name, u.role, u.status
             FROM password_resets pr JOIN users u ON u.id = pr.user_id
             WHERE pr.token = ? LIMIT 1'
        );
        $stmt->execute([$token]);
        $row = $stmt->fetch();

        if (!$row || $row['used_at']) {
            $error = 'This reset link is invalid or has already been used.';
        } elseif (strtotime($row['expires_at']) < time()) {
            $error = 'This reset link has expired. Please request a new one.';
        } elseif ($row['status'] !== 'active') {
            $error = 'Account is deactivated and cannot reset password.';
        } else {
            $hash = password_hash($password, PASSWORD_BCRYPT);
            $pdo->prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?')->execute([$hash, $row['user_id']]);
            $pdo->prepare('UPDATE password_resets SET used_at = NOW() WHERE id = ?')->execute([$row['id']]);
            log_activity('PASSWORD_RESET_COMPLETED', 'User successfully reset their password via reset link.', 'user', (int)$row['user_id'], ['id' => $row['user_id'], 'full_name' => $row['full_name'], 'role' => $row['role']]);
            set_flash('success', 'Your password has been updated. Please sign in.');
            redirect('index.php');
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Set New Password — DORMLINK</title>
  <link rel="stylesheet" href="assets/style.css" />
</head>
<body style="display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;">
  <div class="auth-box">
    <div class="auth-card">
      <h2 style="font-size:19px;">Set New Password</h2>
      <p style="font-size:12.5px;color:var(--muted);margin:4px 0 16px;">DORMLINK Account Recovery (FR-09)</p>

      <?php if ($error): ?>
        <div class="alert alert-error" style="margin-bottom:14px;"><?= h($error) ?></div>
      <?php endif; ?>

      <form method="post">
        <input type="hidden" name="token" value="<?= h($token) ?>" />
        <div class="form-group">
          <label>New Password *</label>
          <input type="password" name="password" class="input" required minlength="6" />
        </div>
        <div class="form-group">
          <label>Confirm New Password *</label>
          <input type="password" name="confirm" class="input" required minlength="6" />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;padding:10px;">Update Password</button>
      </form>
      <div style="text-align:center;margin-top:14px;font-size:12.5px;">
        <a href="index.php">&larr; Back to Sign In</a>
      </div>
    </div>
  </div>
</body>
</html>

<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

if (current_user()) {
    redirect('dashboard.php');
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim($_POST['username'] ?? '');
    $password = $_POST['password'] ?? '';

    if ($username === '' || $password === '') {
        $error = 'Please enter both username and password.';
    } else {
        $pdo = get_db();
        $stmt = $pdo->prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1');
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user) {
            log_activity('LOGIN_FAILED', "Failed login attempt for unknown username \"{$username}\".", 'auth', null, ['id' => null, 'full_name' => $username, 'role' => 'unknown']);
            $error = 'Invalid username or password.';
        } elseif ($user['status'] !== 'active') {
            // BR-09: Deactivated account cannot log in
            log_activity('LOGIN_BLOCKED_INACTIVE', 'Deactivated account attempted to log in (BR-09).', 'user', (int)$user['id'], $user);
            $error = 'This account has been deactivated and cannot log in. Contact the Administrator (BR-09).';
        } elseif ($user['locked_until'] && strtotime($user['locked_until']) > time()) {
            // FR-02: 15-minute lockout check
            $mins = (int)ceil((strtotime($user['locked_until']) - time()) / 60);
            $error = "Account is locked due to 5 consecutive failed login attempts. Try again in {$mins} minute(s).";
        } else {
            if ($user['locked_until'] && strtotime($user['locked_until']) <= time()) {
                $pdo->prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?')->execute([$user['id']]);
                $user['failed_attempts'] = 0;
            }

            if (!password_verify($password, $user['password_hash'])) {
                $attempts = (int)$user['failed_attempts'] + 1;
                if ($attempts >= 5) {
                    $lockUntil = date('Y-m-d H:i:s', time() + 15 * 60);
                    $pdo->prepare('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?')->execute([$attempts, $lockUntil, $user['id']]);
                    log_activity('ACCOUNT_LOCKED', 'Account locked for 15 minutes after 5 consecutive failed login attempts (FR-02).', 'user', (int)$user['id'], $user);
                    $error = 'Account locked for 15 minutes after 5 consecutive failed login attempts.';
                } else {
                    $pdo->prepare('UPDATE users SET failed_attempts = ? WHERE id = ?')->execute([$attempts, $user['id']]);
                    log_activity('LOGIN_FAILED', "Failed login attempt {$attempts}/5.", 'user', (int)$user['id'], $user);
                    $left = 5 - $attempts;
                    $error = "Invalid username or password. ({$left} attempt(s) remaining before 15-minute lockout.)";
                }
            } else {
                // Successful login
                $pdo->prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?')->execute([$user['id']]);
                session_regenerate_id(true);
                $_SESSION['user_id'] = (int)$user['id'];
                log_activity('LOGIN', "{$user['full_name']} ({$user['role']}) logged in.", 'user', (int)$user['id'], $user);
                redirect('dashboard.php');
            }
        }
    }
}
$flash = get_flash();
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sign In — DORMLINK</title>
  <link rel="stylesheet" href="assets/style.css" />
</head>
<body>
<div class="auth-page">
  <div class="auth-hero">
    <div style="display:flex;align-items:center;gap:12px;">
      <div class="brand-icon" style="width:46px;height:46px;font-size:22px;">&#127970;</div>
      <div>
        <div style="font-size:20px;font-weight:800;letter-spacing:.3px;">DORMLINK</div>
        <div style="font-size:12px;color:#cbd5e1;">IT353A · BSIT 3C · Group 1 — DYNAMITE</div>
      </div>
    </div>

    <div>
      <h1>Integrated Dormitory Management &amp; Student Accommodation</h1>
      <p class="lead">Manage rooms, applications, check-ins, monthly billing with immutable receipts, maintenance requests, visitor logs, and PDF reports — powered by PHP &amp; MySQL (XAMPP / phpMyAdmin).</p>
      <div class="hero-features">
        <div class="hero-feat">&#128719; Live Vacant Bed Tracking</div>
        <div class="hero-feat">&#128179; Auto Billing &amp; Receipts</div>
        <div class="hero-feat">&#128295; Maintenance Dispatch</div>
        <div class="hero-feat">&#128274; Role-Based Access Control</div>
      </div>
    </div>

    <div style="font-size:12px;color:#94a3b8;">University Student Housing System · PHP 8 + MySQL (InnoDB)</div>
  </div>

  <div class="auth-panel">
    <div class="auth-box">
      <div class="auth-card">
        <h2 style="font-size:21px;">Welcome Back</h2>
        <p style="font-size:12.5px;color:var(--muted);margin-top:4px;margin-bottom:18px;">Sign in with your DORMLINK username and password.</p>

        <?php if ($flash): ?>
          <div class="alert alert-<?= h($flash['type']) ?>" style="margin-bottom:14px;"><?= h($flash['message']) ?></div>
        <?php endif; ?>
        <?php if ($error): ?>
          <div class="alert alert-error" style="margin-bottom:14px;"><?= h($error) ?></div>
        <?php endif; ?>

        <form method="post">
          <div class="form-group">
            <label for="loginUsername">Username</label>
            <input id="loginUsername" name="username" type="text" class="input" required placeholder="Enter your username" value="<?= h($_POST['username'] ?? '') ?>" />
          </div>
          <div class="form-group">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <label for="loginPassword">Password</label>
              <a href="forgot_password.php" style="font-size:11.5px;font-weight:600;">Forgot password?</a>
            </div>
            <input id="loginPassword" name="password" type="password" class="input" required placeholder="Enter your password" />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;margin-top:4px;">Sign In</button>
        </form>

        <div style="text-align:center;margin-top:16px;font-size:12.5px;color:var(--muted);">
          New student resident? <a href="register.php" style="font-weight:700;">Create a Student Account</a>
        </div>
      </div>
    </div>
  </div>
</div>
<script src="assets/app.js"></script>
</body>
</html>

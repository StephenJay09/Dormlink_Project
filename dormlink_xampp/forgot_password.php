<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$message = '';
$previewLink = null;
$targetEmail = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $email = strtolower(trim($_POST['email'] ?? ''));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $message = 'Please enter a valid registered email address.';
    } else {
        $pdo = get_db();
        $stmt = $pdo->prepare("SELECT id, full_name, email, role, status FROM users WHERE LOWER(email) = ? LIMIT 1");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        $message = 'If an active account is registered with that email, a password reset link has been generated.';
        if ($user && $user['status'] === 'active') {
            $token = bin2hex(random_bytes(24));
            $expires = date('Y-m-d H:i:s', time() + 3600);
            $pdo->prepare('INSERT INTO password_resets (user_id, token, expires_at) VALUES (?, ?, ?)')->execute([$user['id'], $token, $expires]);
            log_activity('PASSWORD_RESET_REQUESTED', "Password reset link generated for {$user['email']}.", 'user', (int)$user['id'], $user);
            $previewLink = 'reset_password.php?token=' . urlencode($token);
            $targetEmail = $user['email'];
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Forgot Password — DORMLINK</title>
  <link rel="stylesheet" href="assets/style.css" />
</head>
<body style="display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;">
  <div class="auth-box">
    <div class="auth-card">
      <h2 style="font-size:19px;">Reset Your Password</h2>
      <p style="font-size:12.5px;color:var(--muted);margin:4px 0 16px;">Enter your registered email address to receive a password reset link (FR-09).</p>

      <?php if ($message): ?>
        <div class="alert alert-success" style="margin-bottom:14px;"><?= h($message) ?></div>
      <?php endif; ?>

      <form method="post">
        <div class="form-group">
          <label>Registered Email Address</label>
          <input type="email" name="email" class="input" required placeholder="e.g. juan.delacruz@example.edu.ph" />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;padding:10px;">Send Reset Link</button>
      </form>

      <?php if ($previewLink): ?>
        <div class="alert alert-info" style="margin-top:14px;">
          <div style="font-weight:700;font-size:12px;margin-bottom:4px;">&#9993; Localhost Reset Link Preview (SMTP Not Configured)</div>
          <div style="font-size:12px;"><strong>To:</strong> <?= h($targetEmail) ?></div>
          <div style="font-size:12px;margin-bottom:8px;"><strong>Subject:</strong> DORMLINK — Password Reset Request</div>
          <a href="<?= h($previewLink) ?>" class="btn btn-success btn-sm">Open Password Reset Link &rarr;</a>
        </div>
      <?php endif; ?>

      <div style="text-align:center;margin-top:14px;font-size:12.5px;">
        <a href="index.php">&larr; Back to Sign In</a>
      </div>
    </div>
  </div>
</body>
</html>

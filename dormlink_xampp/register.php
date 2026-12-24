<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

if (current_user()) {
    redirect('dashboard.php');
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $sid = trim($_POST['student_id_number'] ?? '');
    $fullName = trim($_POST['full_name'] ?? '');
    $email = strtolower(trim($_POST['email'] ?? ''));
    $username = strtolower(trim($_POST['username'] ?? '')) ?: strtolower($sid);
    $phone = trim($_POST['phone'] ?? '');
    $password = $_POST['password'] ?? '';

    if ($sid === '' || $fullName === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        $error = 'Please fill in all required fields. Email must be valid and password at least 6 characters.';
    } else {
        $pdo = get_db();
        $chk = $pdo->prepare('SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ? OR student_id_number = ?');
        $chk->execute([$username, $email, $sid]);
        if ($chk->fetch()) {
            $error = 'An account with that Student ID, username, or email address already exists.';
        } else {
            $hash = password_hash($password, PASSWORD_BCRYPT);
            $stmt = $pdo->prepare(
                "INSERT INTO users (username, password_hash, full_name, email, student_id_number, phone, role, status)
                 VALUES (?, ?, ?, ?, ?, ?, 'student', 'active')"
            );
            $stmt->execute([$username, $hash, $fullName, $email, $sid, $phone ?: null]);
            $newId = (int)$pdo->lastInsertId();
            $newUser = ['id' => $newId, 'full_name' => $fullName, 'role' => 'student'];
            log_activity('REGISTER_STUDENT', "Student self-registered: {$fullName} ({$sid}).", 'user', $newId, $newUser);
            $_SESSION['user_id'] = $newId;
            set_flash('success', "Welcome to DORMLINK, {$fullName}! Your student account has been created.");
            redirect('dashboard.php');
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Student Registration — DORMLINK</title>
  <link rel="stylesheet" href="assets/style.css" />
</head>
<body style="display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;">
  <div class="auth-box">
    <div class="auth-card">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;">
        <div class="brand-icon" style="background:var(--navy-900);border:none;">&#127970;</div>
        <div>
          <h2 style="font-size:19px;">Student Registration</h2>
          <p style="font-size:12px;color:var(--muted);">Create your DORMLINK student account (FR-04)</p>
        </div>
      </div>

      <?php if ($error): ?>
        <div class="alert alert-error" style="margin-bottom:14px;"><?= h($error) ?></div>
      <?php endif; ?>

      <form method="post">
        <div class="form-grid">
          <div class="form-group">
            <label>Student ID Number *</label>
            <input name="student_id_number" class="input" required placeholder="2026-00201" value="<?= h($_POST['student_id_number'] ?? '') ?>" />
          </div>
          <div class="form-group">
            <label>Username (optional)</label>
            <input name="username" class="input" placeholder="Defaults to ID no." value="<?= h($_POST['username'] ?? '') ?>" />
          </div>
        </div>
        <div class="form-group">
          <label>Full Name *</label>
          <input name="full_name" class="input" required placeholder="Juan Dela Cruz" value="<?= h($_POST['full_name'] ?? '') ?>" />
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label>Email Address *</label>
            <input name="email" type="email" class="input" required placeholder="student@dormlink.edu.ph" value="<?= h($_POST['email'] ?? '') ?>" />
          </div>
          <div class="form-group">
            <label>Phone Number</label>
            <input name="phone" class="input" placeholder="09XX-XXX-XXXX" value="<?= h($_POST['phone'] ?? '') ?>" />
          </div>
        </div>
        <div class="form-group">
          <label>Password * (min 6 chars)</label>
          <input name="password" type="password" class="input" required minlength="6" />
        </div>
        <button type="submit" class="btn btn-success" style="width:100%;padding:11px;">Create Student Account</button>
      </form>

      <div style="text-align:center;margin-top:14px;font-size:12.5px;">
        <a href="index.php">&larr; Back to Sign In</a>
      </div>
    </div>
  </div>
</body>
</html>

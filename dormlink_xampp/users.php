<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$me = require_role(['admin']);
$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf();
    $action = $_POST['action'] ?? '';

    if ($action === 'create') {
        $username = strtolower(trim($_POST['username'] ?? ''));
        $fullName = trim($_POST['full_name'] ?? '');
        $email = strtolower(trim($_POST['email'] ?? ''));
        $phone = trim($_POST['phone'] ?? '');
        $role = $_POST['role'] ?? 'manager';
        $password = $_POST['password'] ?? '';

        if (!in_array($role, ['admin','manager','maintenance'], true) || $username === '' || $fullName === '' || strlen($password) < 6) {
            set_flash('error', 'Please fill in all required fields (password min 6 characters).');
        } else {
            $chk = $pdo->prepare('SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?');
            $chk->execute([$username, $email]);
            if ($chk->fetch()) {
                set_flash('error', 'Username or email is already in use.');
            } else {
                $stmt = $pdo->prepare(
                    "INSERT INTO users (username, password_hash, full_name, email, phone, role, status)
                     VALUES (?, ?, ?, ?, ?, ?, 'active')"
                );
                $stmt->execute([$username, password_hash($password, PASSWORD_BCRYPT), $fullName, $email, $phone ?: null, $role]);
                log_activity('CREATE_USER', "Created {$role} account for {$fullName} (@{$username}).", 'user', (int)$pdo->lastInsertId());
                set_flash('success', "Created {$role} account for {$fullName}.");
            }
        }
    } elseif ($action === 'edit') {
        $id = (int)($_POST['user_id'] ?? 0);
        $fullName = trim($_POST['full_name'] ?? '');
        $email = strtolower(trim($_POST['email'] ?? ''));
        $phone = trim($_POST['phone'] ?? '');
        $sid = trim($_POST['student_id_number'] ?? '');
        $role = $_POST['role'] ?? 'student';
        $password = trim($_POST['password'] ?? '');

        $dup = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?');
        $dup->execute([$email, $id]);
        if ($dup->fetch()) {
            set_flash('error', 'Email address is already used by another account.');
        } else {
            if ($password !== '') {
                $stmt = $pdo->prepare('UPDATE users SET full_name=?, email=?, phone=?, student_id_number=?, role=?, password_hash=? WHERE id=?');
                $stmt->execute([$fullName, $email, $phone ?: null, $sid ?: null, $role, password_hash($password, PASSWORD_BCRYPT), $id]);
            } else {
                $stmt = $pdo->prepare('UPDATE users SET full_name=?, email=?, phone=?, student_id_number=?, role=? WHERE id=?');
                $stmt->execute([$fullName, $email, $phone ?: null, $sid ?: null, $role, $id]);
            }
            log_activity('UPDATE_USER', "Updated account details for {$fullName} (role: {$role}).", 'user', $id);
            set_flash('success', 'User account updated successfully.');
        }
    } elseif ($action === 'status') {
        $id = (int)($_POST['user_id'] ?? 0);
        $next = $_POST['status'] === 'inactive' ? 'inactive' : 'active';
        if ($id === (int)$me['id'] && $next === 'inactive') {
            set_flash('error', 'You cannot deactivate your own currently logged-in account.');
        } else {
            $pdo->prepare('UPDATE users SET status=?, failed_attempts=0, locked_until=NULL WHERE id=?')->execute([$next, $id]);
            log_activity($next === 'inactive' ? 'DEACTIVATE_USER' : 'REACTIVATE_USER', "Set user #{$id} status to {$next} (past records preserved per BR-09).", 'user', $id);
            set_flash('success', $next === 'inactive' ? 'Account deactivated. All past records are preserved (BR-09).' : 'Account reactivated.');
        }
    } elseif ($action === 'unlock') {
        $id = (int)($_POST['user_id'] ?? 0);
        $pdo->prepare('UPDATE users SET failed_attempts=0, locked_until=NULL WHERE id=?')->execute([$id]);
        log_activity('UNLOCK_USER', "Cleared login lockout for user #{$id}.", 'user', $id);
        set_flash('success', 'Account unlocked.');
    }
    redirect('users.php');
}

$roleFilter = $_GET['role'] ?? 'all';
$statusFilter = $_GET['status'] ?? 'all';
$search = trim($_GET['search'] ?? '');

$conds = [];
$params = [];
if ($roleFilter !== 'all') { $conds[] = 'role = ?'; $params[] = $roleFilter; }
if ($statusFilter !== 'all') { $conds[] = 'status = ?'; $params[] = $statusFilter; }
if ($search !== '') {
    $q = "%{$search}%";
    $conds[] = "(full_name LIKE ? OR username LIKE ? OR email LIKE ? OR COALESCE(student_id_number,'') LIKE ?)";
    array_push($params, $q, $q, $q, $q);
}
$where = $conds ? 'WHERE ' . implode(' AND ', $conds) : '';
$stmt = $pdo->prepare("SELECT * FROM users {$where} ORDER BY id DESC");
$stmt->execute($params);
$users = $stmt->fetchAll();

$pageTitle = 'User Accounts';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div>
    <h2>User Accounts</h2>
    <p>Create Dorm Manager &amp; Maintenance Staff accounts, edit details, or deactivate accounts (past records preserved per BR-09).</p>
  </div>
  <button type="button" class="btn btn-primary" onclick="openModal('createUserModal')">+ Create Staff Account</button>
</div>

<form method="get" class="filter-bar">
  <input name="search" class="input" style="max-width:260px;" placeholder="Search name, username, email, ID..." value="<?= h($search) ?>" />
  <select name="role" class="input" style="width:auto;">
    <option value="all">All Roles</option>
    <?php foreach (['admin'=>'Administrator','manager'=>'Dorm Manager','student'=>'Student','maintenance'=>'Maintenance Staff'] as $k=>$v): ?>
      <option value="<?= $k ?>" <?= $roleFilter===$k?'selected':'' ?>><?= $v ?></option>
    <?php endforeach; ?>
  </select>
  <select name="status" class="input" style="width:auto;">
    <option value="all">All Statuses</option>
    <option value="active" <?= $statusFilter==='active'?'selected':'' ?>>Active</option>
    <option value="inactive" <?= $statusFilter==='inactive'?'selected':'' ?>>Inactive</option>
  </select>
  <button class="btn btn-outline btn-sm" type="submit">Filter</button>
  <span class="spacer"><?= count($users) ?> account(s)</span>
</form>

<div class="card">
  <div class="table-wrap">
    <table>
      <thead><tr><th>User</th><th>Username / ID</th><th>Role</th><th>Status</th><th>Created</th><th class="text-right">Actions</th></tr></thead>
      <tbody>
        <?php foreach ($users as $u):
          $isLocked = $u['locked_until'] && strtotime($u['locked_until']) > time();
        ?>
          <tr>
            <td>
              <div class="cell-title"><?= h($u['full_name']) ?></div>
              <div class="cell-sub"><?= h($u['email']) ?></div>
            </td>
            <td>
              <div class="mono" style="font-size:12px;">@<?= h($u['username']) ?></div>
              <?php if ($u['student_id_number']): ?><div class="cell-sub"><?= h($u['student_id_number']) ?></div><?php endif; ?>
            </td>
            <td><?= badge_html($u['role']) ?></td>
            <td>
              <?= badge_html($u['status']) ?>
              <?php if ($isLocked): ?><span class="badge badge-red">Locked</span><?php endif; ?>
            </td>
            <td class="cell-sub"><?= format_date($u['created_at']) ?></td>
            <td class="text-right">
              <div class="actions">
                <?php if ($isLocked): ?>
                  <form method="post" style="display:inline;">
                    <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
                    <input type="hidden" name="action" value="unlock" />
                    <input type="hidden" name="user_id" value="<?= (int)$u['id'] ?>" />
                    <button class="btn btn-outline btn-sm" type="submit">Unlock</button>
                  </form>
                <?php endif; ?>
                <button type="button" class="btn btn-outline btn-sm" onclick='openEditUser(<?= json_encode([
                  'id'=>(int)$u['id'],'full_name'=>$u['full_name'],'email'=>$u['email'],'phone'=>$u['phone']??'',
                  'student_id_number'=>$u['student_id_number']??'','role'=>$u['role']
                ], JSON_HEX_APOS|JSON_HEX_QUOT) ?>)'>Edit</button>
                <form method="post" style="display:inline;" onsubmit="return confirm('Change status for <?= h(addslashes($u['full_name'])) ?>? Deactivated accounts cannot log in, and past records remain preserved.');">
                  <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
                  <input type="hidden" name="action" value="status" />
                  <input type="hidden" name="user_id" value="<?= (int)$u['id'] ?>" />
                  <input type="hidden" name="status" value="<?= $u['status']==='active'?'inactive':'active' ?>" />
                  <button class="btn btn-sm <?= $u['status']==='active'?'btn-outline-danger':'btn-success' ?>" type="submit">
                    <?= $u['status']==='active'?'Deactivate':'Reactivate' ?>
                  </button>
                </form>
              </div>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>

<!-- Create Staff Modal -->
<div class="modal-overlay" id="createUserModal" onclick="if(event.target===this) closeModal('createUserModal')">
  <div class="modal">
    <div class="modal-head"><div><h3>Create Staff Account</h3><p>Add a Dorm Manager, Maintenance Staff, or Admin account (FR-05).</p></div><button class="modal-close" onclick="closeModal('createUserModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="create" />
        <div class="form-grid">
          <div class="form-group"><label>Username *</label><input name="username" class="input" required /></div>
          <div class="form-group"><label>Role *</label>
            <select name="role" class="input">
              <option value="manager">Dorm Manager</option>
              <option value="maintenance">Maintenance Staff</option>
              <option value="admin">Administrator</option>
            </select>
          </div>
        </div>
        <div class="form-group"><label>Full Name *</label><input name="full_name" class="input" required /></div>
        <div class="form-grid">
          <div class="form-group"><label>Email *</label><input type="email" name="email" class="input" required /></div>
          <div class="form-group"><label>Phone</label><input name="phone" class="input" /></div>
        </div>
        <div class="form-group"><label>Password * (min 6 chars)</label><input type="password" name="password" class="input" required minlength="6" /></div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" onclick="closeModal('createUserModal')">Cancel</button>
          <button type="submit" class="btn btn-primary">Create Account</button>
        </div>
      </form>
    </div>
  </div>
</div>

<!-- Edit User Modal -->
<div class="modal-overlay" id="editUserModal" onclick="if(event.target===this) closeModal('editUserModal')">
  <div class="modal">
    <div class="modal-head"><div><h3>Edit User Account</h3><p>Leave password blank to keep current password (FR-06).</p></div><button class="modal-close" onclick="closeModal('editUserModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="edit" />
        <input type="hidden" name="user_id" id="eu_id" />
        <div class="form-group"><label>Full Name *</label><input name="full_name" id="eu_name" class="input" required /></div>
        <div class="form-grid">
          <div class="form-group"><label>Email *</label><input type="email" name="email" id="eu_email" class="input" required /></div>
          <div class="form-group"><label>Phone</label><input name="phone" id="eu_phone" class="input" /></div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label>Role</label>
            <select name="role" id="eu_role" class="input">
              <option value="admin">Administrator</option>
              <option value="manager">Dorm Manager</option>
              <option value="student">Student</option>
              <option value="maintenance">Maintenance Staff</option>
            </select>
          </div>
          <div class="form-group"><label>Student ID (optional)</label><input name="student_id_number" id="eu_sid" class="input" /></div>
        </div>
        <div class="form-group"><label>New Password (optional)</label><input type="password" name="password" class="input" minlength="6" placeholder="Leave blank to keep unchanged" /></div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" onclick="closeModal('editUserModal')">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    </div>
  </div>
</div>

<script>
function openEditUser(u) {
  document.getElementById('eu_id').value = u.id;
  document.getElementById('eu_name').value = u.full_name;
  document.getElementById('eu_email').value = u.email;
  document.getElementById('eu_phone').value = u.phone;
  document.getElementById('eu_role').value = u.role;
  document.getElementById('eu_sid').value = u.student_id_number;
  openModal('editUserModal');
}
</script>
<?php include __DIR__ . '/includes/footer.php'; ?>

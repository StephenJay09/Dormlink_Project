<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

$user = require_login();
$isManager = $user['role'] === 'manager';
$pdo = get_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isManager) {
    verify_csrf();
    $action = $_POST['action'] ?? '';
    if ($action === 'post') {
        $title = trim($_POST['title'] ?? '');
        $msg = trim($_POST['message'] ?? '');
        $cat = $_POST['category'] ?? 'General';
        $pinned = isset($_POST['is_pinned']) ? 1 : 0;
        if (strlen($title) < 3 || strlen($msg) < 5) {
            set_flash('error', 'Title and message are required.');
        } else {
            $pdo->prepare('INSERT INTO announcements (title, message, category, is_pinned, posted_by) VALUES (?, ?, ?, ?, ?)')
                ->execute([$title, $msg, $cat, $pinned, $user['id']]);
            log_activity('POST_ANNOUNCEMENT', "Posted announcement: {$title}", 'announcement', (int)$pdo->lastInsertId());
            set_flash('success', 'Announcement posted.');
        }
    } elseif ($action === 'delete') {
        $id = (int)($_POST['id'] ?? 0);
        $pdo->prepare('DELETE FROM announcements WHERE id=?')->execute([$id]);
        log_activity('DELETE_ANNOUNCEMENT', "Deleted announcement #{$id}.", 'announcement', $id);
        set_flash('info', 'Announcement deleted.');
    }
    redirect('announcements.php');
}

$items = $pdo->query(
    'SELECT a.*, u.full_name posted_by_name FROM announcements a JOIN users u ON u.id = a.posted_by ORDER BY a.is_pinned DESC, a.id DESC'
)->fetchAll();

$pageTitle = 'Announcements';
include __DIR__ . '/includes/header.php';
?>
<div class="page-head">
  <div><h2>Announcements</h2><p>Official dormitory notices, schedules, and reminders (FR-45, FR-46).</p></div>
  <?php if ($isManager): ?>
    <button type="button" class="btn btn-primary" onclick="openModal('postAnnModal')">+ Post Announcement</button>
  <?php endif; ?>
</div>

<?php if (empty($items)): ?>
  <div class="card empty-state">No announcements posted yet.</div>
<?php else: foreach ($items as $a): ?>
  <div class="card card-pad" style="<?= $a['is_pinned'] ? 'border-color:#fcd34d;background:#fffdf5;' : '' ?>">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
      <div style="flex:1;">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
          <?php if ($a['is_pinned']): ?><span class="badge badge-amber">Pinned</span><?php endif; ?>
          <span class="badge badge-gray"><?= h($a['category']) ?></span>
          <span class="cell-sub"><?= format_datetime($a['created_at']) ?> · Posted by <?= h($a['posted_by_name']) ?></span>
        </div>
        <h3 style="font-size:17px;margin-bottom:6px;"><?= h($a['title']) ?></h3>
        <p style="font-size:13.5px;color:#334155;white-space:pre-line;"><?= h($a['message']) ?></p>
      </div>
      <?php if ($isManager): ?>
        <form method="post" onsubmit="return confirm('Delete this announcement?');">
          <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
          <input type="hidden" name="action" value="delete" />
          <input type="hidden" name="id" value="<?= (int)$a['id'] ?>" />
          <button type="submit" class="btn btn-outline-danger btn-sm">Delete</button>
        </form>
      <?php endif; ?>
    </div>
  </div>
<?php endforeach; endif; ?>

<?php if ($isManager): ?>
<div class="modal-overlay" id="postAnnModal" onclick="if(event.target===this) closeModal('postAnnModal')">
  <div class="modal">
    <div class="modal-head"><h3>Post New Announcement</h3><button class="modal-close" onclick="closeModal('postAnnModal')">&times;</button></div>
    <div class="modal-body">
      <form method="post">
        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>" />
        <input type="hidden" name="action" value="post" />
        <div class="form-group"><label>Title *</label><input name="title" class="input" required /></div>
        <div class="form-grid" style="align-items:center;">
          <div class="form-group"><label>Category</label><select name="category" class="input"><option>General</option><option>Maintenance</option><option>Billing</option><option>Policy</option><option>Event</option></select></div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;margin-top:8px;cursor:pointer;"><input type="checkbox" name="is_pinned" /> Pin to top</label>
        </div>
        <div class="form-group"><label>Message *</label><textarea name="message" rows="4" class="input" required></textarea></div>
        <div class="modal-foot"><button type="button" class="btn btn-outline" onclick="closeModal('postAnnModal')">Cancel</button><button type="submit" class="btn btn-primary">Post</button></div>
      </form>
    </div>
  </div>
</div>
<?php endif; ?>
<?php include __DIR__ . '/includes/footer.php'; ?>

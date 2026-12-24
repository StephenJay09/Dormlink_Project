<?php
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/functions.php';

$user = current_user();
$currentScript = basename($_SERVER['PHP_SELF']);

// Handle marking notifications read (all or single) from any page
if (isset($_GET['mark_read']) && $user) {
    $stmt = get_db()->prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?');
    $stmt->execute([$user['id']]);
    redirect($currentScript);
}
if (isset($_GET['read_notif']) && $user) {
    $nid = (int)$_GET['read_notif'];
    $stmt = get_db()->prepare('SELECT link FROM notifications WHERE id = ? AND user_id = ?');
    $stmt->execute([$nid, $user['id']]);
    $link = $stmt->fetchColumn();
    if ($link !== false) {
        get_db()->prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')->execute([$nid, $user['id']]);
        redirect($link ?: 'dashboard.php');
    }
    redirect($currentScript);
}

$navItems = [
    ['file' => 'dashboard.php',     'label' => 'Dashboard',          'icon' => '&#9635;',  'roles' => ['admin','manager','student','maintenance']],
    ['file' => 'users.php',         'label' => 'User Accounts',      'icon' => '&#128101;','roles' => ['admin']],
    ['file' => 'rooms.php',         'label' => 'Rooms & Dorms',      'icon' => '&#128719;','roles' => ['admin','manager','student']],
    ['file' => 'applications.php',  'label' => 'Applications',       'icon' => '&#128196;','roles' => ['admin','manager','student']],
    ['file' => 'occupancy.php',     'label' => 'Occupancy',          'icon' => '&#128682;','roles' => ['admin','manager','student']],
    ['file' => 'billing.php',       'label' => 'Billing & Payments', 'icon' => '&#128179;','roles' => ['admin','manager','student']],
    ['file' => 'maintenance.php',   'label' => 'Maintenance',        'icon' => '&#128295;','roles' => ['admin','manager','student','maintenance']],
    ['file' => 'visitors.php',      'label' => 'Visitor Log',        'icon' => '&#128100;','roles' => ['admin','manager']],
    ['file' => 'announcements.php', 'label' => 'Announcements',      'icon' => '&#128227;','roles' => ['admin','manager','student','maintenance']],
    ['file' => 'violations.php',    'label' => 'Rule Violations',    'icon' => '&#9888;',  'roles' => ['admin','manager','student']],
    ['file' => 'reports.php',       'label' => 'Reports',            'icon' => '&#128202;','roles' => ['admin','manager']],
    ['file' => 'activity_logs.php', 'label' => 'Activity Logs',      'icon' => '&#128337;','roles' => ['admin']],
];

$notifData = $user ? unread_notifications((int)$user['id']) : ['items' => [], 'unread' => 0];
$flash = get_flash();
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title><?= h($pageTitle ?? 'Dashboard') ?> — DORMLINK</title>
  <link rel="stylesheet" href="assets/style.css" />
</head>
<body>
<div class="app-shell">
  <!-- Sidebar (FR-10: Role-filtered navigation) -->
  <aside class="sidebar" id="sidebar">
    <div class="brand">
      <div class="brand-icon">&#127970;</div>
      <div>
        <div class="brand-name">DORMLINK</div>
        <div class="brand-sub">Housing Portal</div>
      </div>
    </div>

    <nav class="nav-list">
      <?php foreach ($navItems as $item): ?>
        <?php if ($user && in_array($user['role'], $item['roles'], true)): ?>
          <a href="<?= h($item['file']) ?>" class="nav-link <?= $currentScript === $item['file'] ? 'active' : '' ?>">
            <span class="nav-ico"><?= $item['icon'] ?></span>
            <span><?= h($item['label']) ?></span>
          </a>
        <?php endif; ?>
      <?php endforeach; ?>
    </nav>

    <?php if ($user): ?>
      <div class="sidebar-user">
        <div class="avatar"><?= h(strtoupper(substr($user['full_name'], 0, 1))) ?></div>
        <div class="user-meta">
          <div class="user-name"><?= h($user['full_name']) ?></div>
          <div class="user-handle">@<?= h($user['username']) ?></div>
        </div>
        <a href="logout.php" class="btn-logout">Sign Out</a>
      </div>
    <?php endif; ?>
  </aside>

  <div class="sidebar-backdrop" id="sidebarBackdrop" onclick="toggleSidebar(false)"></div>

  <!-- Main Workspace -->
  <div class="main-area">
    <header class="topbar">
      <div class="topbar-left">
        <button class="menu-btn" type="button" onclick="toggleSidebar(true)" aria-label="Open menu">&#9776;</button>
        <h1 class="page-title"><?= h($pageTitle ?? 'Dashboard') ?></h1>
      </div>
      <?php if ($user): ?>
        <div class="topbar-right">
          <?= badge_html($user['role']) ?>
          <div class="notif-wrap">
            <button type="button" class="notif-btn" onclick="toggleNotif()" aria-label="Notifications">
              &#128276;
              <?php if ($notifData['unread'] > 0): ?>
                <span class="notif-count"><?= $notifData['unread'] > 9 ? '9+' : $notifData['unread'] ?></span>
              <?php endif; ?>
            </button>
            <div class="notif-panel" id="notifPanel">
              <div class="notif-head">
                <strong>Notifications</strong>
                <?php if ($notifData['unread'] > 0): ?>
                  <a href="<?= h($currentScript) ?>?mark_read=1">Mark all read</a>
                <?php endif; ?>
              </div>
              <div class="notif-body">
                <?php if (empty($notifData['items'])): ?>
                  <div class="notif-empty">No notifications yet.</div>
                <?php else: ?>
                  <?php foreach ($notifData['items'] as $n): ?>
                    <a href="<?= h($currentScript) ?>?read_notif=<?= (int)$n['id'] ?>" class="notif-item <?= !$n['is_read'] ? 'unread' : '' ?>">
                      <div class="notif-title"><?= h($n['title']) ?></div>
                      <div class="notif-msg"><?= h($n['message']) ?></div>
                      <div class="notif-time"><?= format_datetime($n['created_at']) ?></div>
                    </a>
                  <?php endforeach; ?>
                <?php endif; ?>
              </div>
            </div>
          </div>
        </div>
      <?php endif; ?>
    </header>

    <main class="content">
      <?php if ($flash): ?>
        <div class="alert alert-<?= h($flash['type']) ?>">
          <?= h($flash['message']) ?>
        </div>
      <?php endif; ?>

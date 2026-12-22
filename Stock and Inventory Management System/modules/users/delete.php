<?php
require_once __DIR__ . '/../../includes/auth.php';
require_admin();
check_csrf();

$id = (int)($_POST['id'] ?? 0);

if ($id === (int)$_SESSION['user_id']) {
    flash('danger', 'You cannot delete your own account.');
    redirect('index.php');
}

db()->prepare('DELETE FROM users WHERE id = ?')->execute([$id]);
flash('success', 'User deleted.');
redirect('index.php');
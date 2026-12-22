<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

$id = (int)($_POST['id'] ?? 0);
$st = db()->prepare('DELETE FROM categories WHERE id = ?');
$st->execute([$id]);

flash('success', 'Category deleted.');
redirect('index.php');
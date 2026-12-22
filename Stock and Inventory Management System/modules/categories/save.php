<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

$id   = (int)($_POST['id'] ?? 0);
$name = trim($_POST['name'] ?? '');
$desc = trim($_POST['description'] ?? '');

if ($name === '') {
    flash('danger', 'Category name is required.');
    redirect('index.php');
}

try {
    if ($id > 0) {
        $st = db()->prepare('UPDATE categories SET name = ?, description = ? WHERE id = ?');
        $st->execute([$name, $desc, $id]);
        flash('success', 'Category updated.');
    } else {
        $st = db()->prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
        $st->execute([$name, $desc]);
        flash('success', 'Category added.');
    }
} catch (PDOException $e) {
    $dup = ($e->errorInfo[1] ?? 0) === 1062;
    flash('danger', $dup ? 'That category name already exists.' : 'Error: ' . $e->getMessage());
}

redirect('index.php');
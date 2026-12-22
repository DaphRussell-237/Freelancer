<?php
require_once __DIR__ . '/../../includes/auth.php';
require_admin();
check_csrf();

$id       = (int)($_POST['id'] ?? 0);
$name     = trim($_POST['name'] ?? '');
$email    = trim($_POST['email'] ?? '');
$password = $_POST['password'] ?? '';
$role     = in_array($_POST['role'] ?? '', ['admin','staff'], true) ? $_POST['role'] : 'staff';

if ($name === '' || $email === '') {
    flash('danger', 'Name and email are required.');
    redirect('index.php');
}
if ($id === 0 && $password === '') {
    flash('danger', 'Password is required for new users.');
    redirect('index.php');
}

try {
    if ($id > 0) {
        if ($password !== '') {
            $st = db()->prepare('UPDATE users SET name=?, email=?, role=?, password=? WHERE id=?');
            $st->execute([$name, $email, $role, password_hash($password, PASSWORD_DEFAULT), $id]);
        } else {
            $st = db()->prepare('UPDATE users SET name=?, email=?, role=? WHERE id=?');
            $st->execute([$name, $email, $role, $id]);
        }
        flash('success', 'User updated.');
    } else {
        $st = db()->prepare('INSERT INTO users (name, email, password, role) VALUES (?,?,?,?)');
        $st->execute([$name, $email, password_hash($password, PASSWORD_DEFAULT), $role]);
        flash('success', 'User created.');
    }
} catch (PDOException $e) {
    $dup = ($e->errorInfo[1] ?? 0) === 1062;
    flash('danger', $dup ? 'That email is already registered.' : 'Error: ' . $e->getMessage());
}

redirect('index.php');
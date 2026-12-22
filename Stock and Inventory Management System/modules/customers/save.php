<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

$id      = (int)($_POST['id'] ?? 0);
$name    = trim($_POST['name'] ?? '');
$phone   = trim($_POST['phone'] ?? '');
$email   = trim($_POST['email'] ?? '');
$address = trim($_POST['address'] ?? '');

if ($name === '') {
    flash('danger', 'Customer name is required.');
    redirect('index.php');
}

if ($id > 0) {
    db()->prepare('UPDATE customers SET name=?, phone=?, email=?, address=? WHERE id=?')
        ->execute([$name, $phone, $email, $address, $id]);
    flash('success', 'Customer updated.');
} else {
    db()->prepare('INSERT INTO customers (name, phone, email, address) VALUES (?,?,?,?)')
        ->execute([$name, $phone, $email, $address]);
    flash('success', 'Customer added.');
}

redirect('index.php');
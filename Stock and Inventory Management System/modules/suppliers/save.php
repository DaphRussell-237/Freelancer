<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

$id      = (int)($_POST['id'] ?? 0);
$name    = trim($_POST['name'] ?? '');
$contact = trim($_POST['contact_person'] ?? '');
$phone   = trim($_POST['phone'] ?? '');
$email   = trim($_POST['email'] ?? '');
$address = trim($_POST['address'] ?? '');

if ($name === '') {
    flash('danger', 'Supplier name is required.');
    redirect('index.php');
}

if ($id > 0) {
    $st = db()->prepare(
        'UPDATE suppliers SET name=?, contact_person=?, phone=?, email=?, address=? WHERE id=?'
    );
    $st->execute([$name, $contact, $phone, $email, $address, $id]);
    flash('success', 'Supplier updated.');
} else {
    $st = db()->prepare(
        'INSERT INTO suppliers (name, contact_person, phone, email, address) VALUES (?,?,?,?,?)'
    );
    $st->execute([$name, $contact, $phone, $email, $address]);
    flash('success', 'Supplier added.');
}

redirect('index.php');
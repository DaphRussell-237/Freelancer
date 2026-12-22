<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

db()->prepare('DELETE FROM customers WHERE id = ?')->execute([(int)($_POST['id'] ?? 0)]);
flash('success', 'Customer deleted.');
redirect('index.php');
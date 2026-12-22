<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

try {
    db()->prepare('DELETE FROM products WHERE id = ?')->execute([(int)($_POST['id'] ?? 0)]);
    flash('success', 'Product deleted.');
} catch (PDOException $e) {
    flash('danger', 'Cannot delete: this product is referenced by existing sales.');
}

redirect('index.php');
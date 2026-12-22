<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

$id  = (int)($_POST['id'] ?? 0);
$pdo = db();

try {
    $pdo->beginTransaction();

    $st = $pdo->prepare('SELECT * FROM sale_items WHERE sale_id = ?');
    $st->execute([$id]);
    $items = $st->fetchAll();

    $restore = $pdo->prepare('UPDATE products SET quantity = quantity + ? WHERE id = ?');
    $log     = $pdo->prepare(
        "INSERT INTO stock_movements (product_id, type, quantity, reason, reference, user_id)
         VALUES (?, 'in', ?, 'void sale', ?, ?)"
    );

    foreach ($items as $it) {
        $restore->execute([$it['quantity'], $it['product_id']]);
        $log->execute([$it['product_id'], $it['quantity'], 'VOID-' . $id, $_SESSION['user_id']]);
    }

    $pdo->prepare('DELETE FROM sales WHERE id = ?')->execute([$id]);

    $pdo->commit();
    flash('success', 'Sale voided and stock restored.');
} catch (Throwable $e) {
    $pdo->rollBack();
    flash('danger', 'Could not void sale: ' . $e->getMessage());
}

redirect('index.php');
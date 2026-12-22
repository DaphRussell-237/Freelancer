<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

$productId = (int)($_POST['product_id'] ?? 0);
$type      = $_POST['type'] ?? '';
$qty       = (int)($_POST['quantity'] ?? 0);
$reason    = trim($_POST['reason'] ?? '');
$reference = trim($_POST['reference'] ?? '');
$note      = trim($_POST['note'] ?? '');

if ($productId <= 0 || !in_array($type, ['in','out','adjustment'], true) || $qty < 0) {
    flash('danger', 'Invalid stock movement data.');
    redirect('index.php');
}

$pdo = db();

try {
    $pdo->beginTransaction();

    $st = $pdo->prepare('SELECT name, quantity FROM products WHERE id = ? FOR UPDATE');
    $st->execute([$productId]);
    $product = $st->fetch();

    if (!$product) {
        throw new Exception('Product not found.');
    }

    $current = (int)$product['quantity'];

    switch ($type) {
        case 'in':
            $newQty = $current + $qty;
            break;
        case 'out':
            if ($qty > $current) {
                throw new Exception("Insufficient stock for {$product['name']}. Available: $current.");
            }
            $newQty = $current - $qty;
            break;
        default: // adjustment
            $newQty = $qty;
    }

    $upd = $pdo->prepare('UPDATE products SET quantity = ? WHERE id = ?');
    $upd->execute([$newQty, $productId]);

    $ins = $pdo->prepare(
        'INSERT INTO stock_movements (product_id, type, quantity, reason, reference, note, user_id)
         VALUES (?,?,?,?,?,?,?)'
    );
    $ins->execute([$productId, $type, $qty, $reason, $reference, $note, $_SESSION['user_id']]);

    $pdo->commit();
    flash('success', 'Stock movement recorded. New quantity: ' . $newQty);
} catch (Throwable $e) {
    $pdo->rollBack();
    flash('danger', $e->getMessage());
}

redirect('index.php');
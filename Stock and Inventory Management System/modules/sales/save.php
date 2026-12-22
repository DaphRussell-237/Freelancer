<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

$customerId = (int)($_POST['customer_id'] ?? 0) ?: null;
$paidInput  = (float)($_POST['paid_amount'] ?? 0);
$method     = $_POST['payment_method'] ?? 'cash';
$items      = json_decode($_POST['items'] ?? '[]', true);

if (!is_array($items) || count($items) === 0) {
    flash('danger', 'Please add at least one item to the cart.');
    redirect('create.php');
}

$pdo = db();

try {
    $pdo->beginTransaction();

    $normalized = [];
    $total      = 0.0;

    foreach ($items as $item) {
        $pid = (int)($item['id'] ?? 0);
        $qty = (int)($item['qty'] ?? 0);
        if ($pid <= 0 || $qty <= 0) continue;

        $st = $pdo->prepare('SELECT * FROM products WHERE id = ? FOR UPDATE');
        $st->execute([$pid]);
        $p = $st->fetch();

        if (!$p) throw new Exception('A product in the cart no longer exists.');
        if ($p['quantity'] < $qty) {
            throw new Exception("Insufficient stock for {$p['name']}. Available: {$p['quantity']}.");
        }

        $price = (float)$p['selling_price'];
        $sub   = $price * $qty;
        $total += $sub;

        $normalized[] = ['id' => $pid, 'qty' => $qty, 'price' => $price, 'sub' => $sub];
    }

    if (!$normalized) throw new Exception('No valid items in the cart.');

    $invoice = 'INV-' . date('Ymd-His') . '-' . random_int(100, 999);
    $paid    = $paidInput > 0 ? $paidInput : $total;

    $insSale = $pdo->prepare(
        'INSERT INTO sales (invoice_no, customer_id, user_id, total_amount, paid_amount, payment_method)
         VALUES (?,?,?,?,?,?)'
    );
    $insSale->execute([$invoice, $customerId, $_SESSION['user_id'], $total, $paid, $method]);
    $saleId = (int)$pdo->lastInsertId();

    $insItem = $pdo->prepare(
        'INSERT INTO sale_items (sale_id, product_id, quantity, price, subtotal) VALUES (?,?,?,?,?)'
    );
    $updProd = $pdo->prepare('UPDATE products SET quantity = quantity - ? WHERE id = ?');
    $insMove = $pdo->prepare(
        "INSERT INTO stock_movements (product_id, type, quantity, reason, reference, user_id)
         VALUES (?, 'out', ?, 'sale', ?, ?)"
    );

    foreach ($normalized as $n) {
        $insItem->execute([$saleId, $n['id'], $n['qty'], $n['price'], $n['sub']]);
        $updProd->execute([$n['qty'], $n['id']]);
        $insMove->execute([$n['id'], $n['qty'], $invoice, $_SESSION['user_id']]);
    }

    $pdo->commit();

    flash('success', "Sale $invoice completed. Total: ₱" . money($total));
    redirect('view.php?id=' . $saleId);
} catch (Throwable $e) {
    $pdo->rollBack();
    flash('danger', $e->getMessage());
    redirect('create.php');
}
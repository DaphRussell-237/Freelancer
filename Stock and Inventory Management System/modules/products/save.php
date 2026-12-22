<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();
check_csrf();

$id       = (int)($_POST['id'] ?? 0);
$sku      = trim($_POST['sku'] ?? '');
$name     = trim($_POST['name'] ?? '');
$catId    = (int)($_POST['category_id'] ?? 0) ?: null;
$supId    = (int)($_POST['supplier_id'] ?? 0) ?: null;
$unit     = trim($_POST['unit'] ?? 'pcs');
$cost     = (float)($_POST['cost_price'] ?? 0);
$price    = (float)($_POST['selling_price'] ?? 0);
$qty      = (int)($_POST['quantity'] ?? 0);
$reorder  = (int)($_POST['reorder_level'] ?? 5);

if ($sku === '' || $name === '') {
    flash('danger', 'SKU and product name are required.');
    redirect('index.php');
}

try {
    if ($id > 0) {
        // Adjust stock movement record if quantity is manually changed
        $st = db()->prepare('SELECT quantity FROM products WHERE id = ?');
        $st->execute([$id]);
        $oldQty = (int)$st->fetchColumn();

        $upd = db()->prepare(
            'UPDATE products
             SET sku=?, name=?, category_id=?, supplier_id=?, unit=?,
                 cost_price=?, selling_price=?, quantity=?, reorder_level=?
             WHERE id=?'
        );
        $upd->execute([$sku, $name, $catId, $supId, $unit, $cost, $price, $qty, $reorder, $id]);

        if ($oldQty !== $qty) {
            $mv = db()->prepare(
                "INSERT INTO stock_movements (product_id, type, quantity, reason, note, user_id)
                 VALUES (?, 'adjustment', ?, 'manual edit', ?, ?)"
            );
            $mv->execute([$id, $qty, "Changed from $oldQty to $qty", $_SESSION['user_id']]);
        }
        flash('success', 'Product updated.');
    } else {
        $ins = db()->prepare(
            'INSERT INTO products
             (sku, name, category_id, supplier_id, unit, cost_price, selling_price, quantity, reorder_level)
             VALUES (?,?,?,?,?,?,?,?,?)'
        );
        $ins->execute([$sku, $name, $catId, $supId, $unit, $cost, $price, $qty, $reorder]);
        $newId = (int)db()->lastInsertId();

        if ($qty > 0) {
            $mv = db()->prepare(
                "INSERT INTO stock_movements (product_id, type, quantity, reason, note, user_id)
                 VALUES (?, 'in', ?, 'initial stock', 'Opening balance', ?)"
            );
            $mv->execute([$newId, $qty, $_SESSION['user_id']]);
        }
        flash('success', 'Product added.');
    }
} catch (PDOException $e) {
    $dup = ($e->errorInfo[1] ?? 0) === 1062;
    flash('danger', $dup ? 'That SKU already exists.' : 'Error: ' . $e->getMessage());
}

redirect('index.php');
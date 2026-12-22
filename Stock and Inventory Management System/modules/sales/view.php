<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Sale Details';
$active    = 'sales';

$id = (int)($_GET['id'] ?? 0);

$st = db()->prepare(
    "SELECT s.*, c.name AS customer_name, c.phone AS customer_phone, u.name AS user_name
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     LEFT JOIN users u ON u.id = s.user_id
     WHERE s.id = ?"
);
$st->execute([$id]);
$sale = $st->fetch();

if (!$sale) {
    flash('danger', 'Sale not found.');
    redirect('index.php');
}

$st = db()->prepare(
    'SELECT si.*, p.name AS product_name, p.sku
     FROM sale_items si JOIN products p ON p.id = si.product_id
     WHERE si.sale_id = ?'
);
$st->execute([$id]);
$items = $st->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card invoice">
  <div class="card-head">
    <h2>Invoice <?= e($sale['invoice_no']) ?></h2>
    <div class="actions">
      <button class="btn" onclick="window.print()">Print</button>
      <a class="btn" href="index.php">Back</a>
    </div>
  </div>

  <div class="invoice-meta padded">
    <div>
      <strong>Date:</strong> <?= e(date('M d, Y H:i', strtotime($sale['sale_date']))) ?><br>
      <strong>Cashier:</strong> <?= e($sale['user_name'] ?? '—') ?><br>
      <strong>Payment:</strong> <?= e(ucfirst($sale['payment_method'])) ?>
    </div>
    <div>
      <strong>Customer:</strong> <?= e($sale['customer_name'] ?? 'Walk-in Customer') ?><br>
      <strong>Phone:</strong> <?= e($sale['customer_phone'] ?? '—') ?>
    </div>
  </div>

  <div class="table-wrap">
    <table>
      <thead><tr><th>SKU</th><th>Product</th><th>Price</th><th>Qty</th><th>Subtotal</th></tr></thead>
      <tbody>
      <?php foreach ($items as $it): ?>
        <tr>
          <td><?= e($it['sku']) ?></td>
          <td><?= e($it['product_name']) ?></td>
          <td>₱<?= money($it['price']) ?></td>
          <td><?= (int)$it['quantity'] ?></td>
          <td>₱<?= money($it['subtotal']) ?></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table>
  </div>

  <div class="totals padded">
    <div><span>Total</span><strong>₱<?= money($sale['total_amount']) ?></strong></div>
    <div><span>Paid</span><strong>₱<?= money($sale['paid_amount']) ?></strong></div>
    <div><span>Change</span><strong>₱<?= money(max(0, $sale['paid_amount'] - $sale['total_amount'])) ?></strong></div>
  </div>
</div>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
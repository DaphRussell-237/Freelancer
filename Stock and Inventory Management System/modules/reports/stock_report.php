<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Stock Report';
$active    = 'reports';

$rows = db()->query(
    "SELECT p.sku, p.name, c.name AS category, p.unit,
            p.quantity, p.cost_price, p.selling_price,
            (p.quantity * p.cost_price) AS stock_cost,
            (p.quantity * p.selling_price) AS stock_retail
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     ORDER BY p.name"
)->fetchAll();

$totalCost   = array_sum(array_column($rows, 'stock_cost'));
$totalRetail = array_sum(array_column($rows, 'stock_retail'));
$totalUnits  = array_sum(array_column($rows, 'quantity'));

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="stats-grid">
  <div class="stat-card"><span class="stat-label">Total Units</span><span class="stat-value"><?= number_format($totalUnits) ?></span></div>
  <div class="stat-card"><span class="stat-label">Value at Cost</span><span class="stat-value">₱<?= money($totalCost) ?></span></div>
  <div class="stat-card"><span class="stat-label">Value at Retail</span><span class="stat-value">₱<?= money($totalRetail) ?></span></div>
  <div class="stat-card"><span class="stat-label">Potential Profit</span><span class="stat-value">₱<?= money($totalRetail - $totalCost) ?></span></div>
</div>

<div class="card">
  <div class="card-head">
    <h2>Current Stock Valuation</h2>
    <button class="btn" onclick="window.print()">Print</button>
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>SKU</th><th>Product</th><th>Category</th><th>Qty</th>
            <th>Cost</th><th>Retail</th><th>Stock (cost)</th><th>Stock (retail)</th></tr>
      </thead>
      <tbody>
      <?php foreach ($rows as $r): ?>
        <tr>
          <td><?= e($r['sku']) ?></td>
          <td><?= e($r['name']) ?></td>
          <td><?= e($r['category'] ?? '—') ?></td>
          <td><?= (int)$r['quantity'] ?> <?= e($r['unit']) ?></td>
          <td>₱<?= money($r['cost_price']) ?></td>
          <td>₱<?= money($r['selling_price']) ?></td>
          <td>₱<?= money($r['stock_cost']) ?></td>
          <td>₱<?= money($r['stock_retail']) ?></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
      <tfoot>
        <tr>
          <th colspan="6">TOTALS</th>
          <th>₱<?= money($totalCost) ?></th>
          <th>₱<?= money($totalRetail) ?></th>
        </tr>
      </tfoot>
    </table>
  </div>
</div>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
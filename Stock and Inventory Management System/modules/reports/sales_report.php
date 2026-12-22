<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Sales Report';
$active    = 'reports';

$from = $_GET['from'] ?? date('Y-m-01');
$to   = $_GET['to']   ?? date('Y-m-d');

$st = db()->prepare(
    "SELECT s.*, c.name AS customer_name, u.name AS user_name,
            (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     LEFT JOIN users u ON u.id = s.user_id
     WHERE DATE(s.sale_date) BETWEEN ? AND ?
     ORDER BY s.sale_date DESC"
);
$st->execute([$from, $to]);
$rows = $st->fetchAll();

$total = array_sum(array_column($rows, 'total_amount'));

// Top selling products in range
$st = db()->prepare(
    "SELECT p.name, p.sku, SUM(si.quantity) AS qty, SUM(si.subtotal) AS revenue
     FROM sale_items si
     JOIN sales s ON s.id = si.sale_id
     JOIN products p ON p.id = si.product_id
     WHERE DATE(s.sale_date) BETWEEN ? AND ?
     GROUP BY p.id
     ORDER BY qty DESC
     LIMIT 10"
);
$st->execute([$from, $to]);
$top = $st->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card">
  <div class="card-head"><h2>Filter</h2></div>
  <form method="get" class="filter-bar padded">
    <label>From <input type="date" name="from" value="<?= e($from) ?>"></label>
    <label>To <input type="date" name="to" value="<?= e($to) ?>"></label>
    <button class="btn btn-primary">Generate</button>
    <button type="button" class="btn" onclick="window.print()">Print</button>
  </form>
</div>

<div class="stats-grid">
  <div class="stat-card"><span class="stat-label">Transactions</span><span class="stat-value"><?= count($rows) ?></span></div>
  <div class="stat-card"><span class="stat-label">Total Sales</span><span class="stat-value">₱<?= money($total) ?></span></div>
  <div class="stat-card"><span class="stat-label">Average Sale</span><span class="stat-value">₱<?= money($rows ? $total / count($rows) : 0) ?></span></div>
</div>

<div class="card">
  <div class="card-head"><h2>Sales from <?= e($from) ?> to <?= e($to) ?></h2></div>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Cashier</th></tr></thead>
      <tbody>
      <?php foreach ($rows as $s): ?>
        <tr>
          <td><?= e($s['invoice_no']) ?></td>
          <td><?= e(date('M d, Y H:i', strtotime($s['sale_date']))) ?></td>
          <td><?= e($s['customer_name'] ?? 'Walk-in') ?></td>
          <td><?= (int)$s['item_count'] ?></td>
          <td>₱<?= money($s['total_amount']) ?></td>
          <td><?= e($s['user_name'] ?? '—') ?></td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$rows): ?>
        <tr><td colspan="6" class="empty">No sales in this period.</td></tr>
      <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<div class="card">
  <div class="card-head"><h2>Top 10 Best Sellers</h2></div>
  <div class="table-wrap">
    <table>
      <thead><tr><th>SKU</th><th>Product</th><th>Qty Sold</th><th>Revenue</th></tr></thead>
      <tbody>
      <?php foreach ($top as $t): ?>
        <tr>
          <td><?= e($t['sku']) ?></td>
          <td><?= e($t['name']) ?></td>
          <td><?= (int)$t['qty'] ?></td>
          <td>₱<?= money($t['revenue']) ?></td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$top): ?>
        <tr><td colspan="4" class="empty">No data for this period.</td></tr>
      <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
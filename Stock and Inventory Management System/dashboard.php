<?php
require_once __DIR__ . '/includes/auth.php';
require_login();

$pageTitle = 'Dashboard';
$active    = 'dashboard';

$pdo = db();

$totalProducts = (int)$pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
$totalStock    = (int)$pdo->query('SELECT COALESCE(SUM(quantity),0) FROM products')->fetchColumn();
$stockValue    = (float)$pdo->query('SELECT COALESCE(SUM(quantity*cost_price),0) FROM products')->fetchColumn();
$lowStockCount = (int)$pdo->query('SELECT COUNT(*) FROM products WHERE quantity <= reorder_level')->fetchColumn();

$todaySales = (float)$pdo->query(
    "SELECT COALESCE(SUM(total_amount),0) FROM sales WHERE DATE(sale_date) = CURDATE()"
)->fetchColumn();

$monthSales = (float)$pdo->query(
    "SELECT COALESCE(SUM(total_amount),0) FROM sales
     WHERE YEAR(sale_date)=YEAR(CURDATE()) AND MONTH(sale_date)=MONTH(CURDATE())"
)->fetchColumn();

$lowStock = $pdo->query(
    "SELECT id, sku, name, quantity, reorder_level FROM products
     WHERE quantity <= reorder_level ORDER BY quantity ASC LIMIT 8"
)->fetchAll();

$recent = $pdo->query(
    "SELECT m.*, p.name AS product_name, u.name AS user_name
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN users u ON u.id = m.user_id
     ORDER BY m.id DESC LIMIT 8"
)->fetchAll();

require_once __DIR__ . '/includes/header.php';
?>

<div class="stats-grid">
  <div class="stat-card">
    <span class="stat-label">Products</span>
    <span class="stat-value"><?= number_format($totalProducts) ?></span>
  </div>
  <div class="stat-card">
    <span class="stat-label">Total Units in Stock</span>
    <span class="stat-value"><?= number_format($totalStock) ?></span>
  </div>
  <div class="stat-card">
    <span class="stat-label">Stock Value (cost)</span>
    <span class="stat-value">₱<?= money($stockValue) ?></span>
  </div>
  <div class="stat-card <?= $lowStockCount ? 'warn' : '' ?>">
    <span class="stat-label">Low Stock Items</span>
    <span class="stat-value"><?= number_format($lowStockCount) ?></span>
  </div>
  <div class="stat-card">
    <span class="stat-label">Sales Today</span>
    <span class="stat-value">₱<?= money($todaySales) ?></span>
  </div>
  <div class="stat-card">
    <span class="stat-label">Sales This Month</span>
    <span class="stat-value">₱<?= money($monthSales) ?></span>
  </div>
</div>

<div class="grid-2">
  <div class="card">
    <div class="card-head">
      <h2>Low Stock Alerts</h2>
      <a class="btn btn-sm" href="<?= BASE_URL ?>/modules/reports/low_stock.php">View all</a>
    </div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>SKU</th><th>Product</th><th>Qty</th><th>Reorder</th></tr></thead>
        <tbody>
        <?php foreach ($lowStock as $p): ?>
          <tr>
            <td><?= e($p['sku']) ?></td>
            <td><?= e($p['name']) ?></td>
            <td><span class="badge badge-danger"><?= (int)$p['quantity'] ?></span></td>
            <td><?= (int)$p['reorder_level'] ?></td>
          </tr>
        <?php endforeach; ?>
        <?php if (!$lowStock): ?>
          <tr><td colspan="4" class="empty">All stock levels are healthy 🎉</td></tr>
        <?php endif; ?>
        </tbody>
      </table>
    </div>
  </div>

  <div class="card">
    <div class="card-head"><h2>Recent Stock Activity</h2></div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Date</th><th>Product</th><th>Type</th><th>Qty</th></tr></thead>
        <tbody>
        <?php foreach ($recent as $m): ?>
          <tr>
            <td><?= e(date('M d, H:i', strtotime($m['created_at']))) ?></td>
            <td><?= e($m['product_name']) ?></td>
            <td><span class="badge badge-<?= $m['type'] === 'in' ? 'success' : ($m['type'] === 'out' ? 'danger' : 'warning') ?>">
              <?= e(strtoupper($m['type'])) ?></span></td>
            <td><?= (int)$m['quantity'] ?></td>
          </tr>
        <?php endforeach; ?>
        <?php if (!$recent): ?>
          <tr><td colspan="4" class="empty">No movements recorded yet.</td></tr>
        <?php endif; ?>
        </tbody>
      </table>
    </div>
  </div>
</div>

<?php require_once __DIR__ . '/includes/footer.php'; ?>
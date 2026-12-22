<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Low Stock Report';
$active    = 'reports';

$rows = db()->query(
    "SELECT p.*, c.name AS category, s.name AS supplier
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN suppliers s ON s.id = p.supplier_id
     WHERE p.quantity <= p.reorder_level
     ORDER BY (p.quantity - p.reorder_level) ASC"
)->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card">
  <div class="card-head">
    <h2>Items Needing Restock (<?= count($rows) ?>)</h2>
    <button class="btn" onclick="window.print()">Print</button>
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>SKU</th><th>Product</th><th>Category</th><th>Supplier</th>
            <th>On Hand</th><th>Reorder Level</th><th>Suggested Order</th></tr>
      </thead>
      <tbody>
      <?php foreach ($rows as $r): ?>
        <tr>
          <td><?= e($r['sku']) ?></td>
          <td><?= e($r['name']) ?></td>
          <td><?= e($r['category'] ?? '—') ?></td>
          <td><?= e($r['supplier'] ?? '—') ?></td>
          <td><span class="badge badge-danger"><?= (int)$r['quantity'] ?></span></td>
          <td><?= (int)$r['reorder_level'] ?></td>
          <td><?= max(0, $r['reorder_level'] * 2 - $r['quantity']) ?> <?= e($r['unit']) ?></td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$rows): ?>
        <tr><td colspan="7" class="empty">All products are above their reorder levels.</td></tr>
      <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
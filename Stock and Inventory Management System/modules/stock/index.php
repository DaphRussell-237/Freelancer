<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Stock Movements';
$active    = 'stock';

$pdo = db();

$products = $pdo->query('SELECT id, sku, name, quantity, unit FROM products ORDER BY name')->fetchAll();

$filterProduct = (int)($_GET['product'] ?? 0);
$filterType    = $_GET['type'] ?? '';

$sql = "SELECT m.*, p.name AS product_name, p.sku, p.unit, u.name AS user_name
        FROM stock_movements m
        JOIN products p ON p.id = m.product_id
        LEFT JOIN users u ON u.id = m.user_id
        WHERE 1 = 1";
$params = [];
if ($filterProduct) { $sql .= ' AND m.product_id = ?'; $params[] = $filterProduct; }
if (in_array($filterType, ['in','out','adjustment'], true)) { $sql .= ' AND m.type = ?'; $params[] = $filterType; }
$sql .= ' ORDER BY m.id DESC LIMIT 300';

$st = $pdo->prepare($sql);
$st->execute($params);
$movements = $st->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="grid-2">
  <div class="card">
    <div class="card-head"><h2>Record Stock Movement</h2></div>
    <form method="post" action="save.php" class="padded">
      <?= csrf_field() ?>
      <label>Product *
        <select name="product_id" required>
          <option value="">— select product —</option>
          <?php foreach ($products as $p): ?>
            <option value="<?= (int)$p['id'] ?>">
              <?= e($p['sku']) ?> — <?= e($p['name']) ?> (<?= (int)$p['quantity'] ?> <?= e($p['unit']) ?>)
            </option>
          <?php endforeach; ?>
        </select>
      </label>

      <label>Movement Type *
        <select name="type" id="mvType" required onchange="toggleQtyLabel()">
          <option value="in">Stock In (+)</option>
          <option value="out">Stock Out (−)</option>
          <option value="adjustment">Adjustment (set exact qty)</option>
        </select>
      </label>

      <label><span id="qtyLabel">Quantity *</span>
        <input type="number" name="quantity" min="0" required>
      </label>

      <label>Reason
        <select name="reason">
          <option value="purchase">Purchase / Restock</option>
          <option value="return">Customer Return</option>
          <option value="damage">Damaged / Expired</option>
          <option value="transfer">Transfer</option>
          <option value="correction">Stock Count Correction</option>
          <option value="other">Other</option>
        </select>
      </label>

      <label>Reference No.<input type="text" name="reference" placeholder="e.g. PO-1024"></label>
      <label>Note<textarea name="note" rows="2"></textarea></label>

      <button class="btn btn-primary btn-block">Save Movement</button>
    </form>
  </div>

  <div class="card">
    <div class="card-head">
      <h2>Movement History</h2>
    </div>
    <form method="get" class="filter-bar padded">
      <select name="product">
        <option value="0">All products</option>
        <?php foreach ($products as $p): ?>
          <option value="<?= (int)$p['id'] ?>" <?= $filterProduct === (int)$p['id'] ? 'selected' : '' ?>>
            <?= e($p['name']) ?>
          </option>
        <?php endforeach; ?>
      </select>
      <select name="type">
        <option value="">All types</option>
        <?php foreach (['in','out','adjustment'] as $t): ?>
          <option value="<?= $t ?>" <?= $filterType === $t ? 'selected' : '' ?>><?= strtoupper($t) ?></option>
        <?php endforeach; ?>
      </select>
      <button class="btn">Filter</button>
    </form>

    <div class="table-wrap scroll-y">
      <table>
        <thead>
          <tr><th>Date</th><th>Product</th><th>Type</th><th>Qty</th><th>Reason</th><th>Ref</th><th>By</th></tr>
        </thead>
        <tbody>
        <?php foreach ($movements as $m): ?>
          <tr>
            <td><?= e(date('M d, Y H:i', strtotime($m['created_at']))) ?></td>
            <td><?= e($m['product_name']) ?></td>
            <td><span class="badge badge-<?= $m['type'] === 'in' ? 'success' : ($m['type'] === 'out' ? 'danger' : 'warning') ?>">
              <?= e(strtoupper($m['type'])) ?></span></td>
            <td><?= (int)$m['quantity'] ?> <?= e($m['unit']) ?></td>
            <td><?= e($m['reason']) ?></td>
            <td><?= e($m['reference']) ?></td>
            <td><?= e($m['user_name'] ?? '—') ?></td>
          </tr>
        <?php endforeach; ?>
        <?php if (!$movements): ?>
          <tr><td colspan="7" class="empty">No movements recorded.</td></tr>
        <?php endif; ?>
        </tbody>
      </table>
    </div>
  </div>
</div>

<script>
function toggleQtyLabel() {
  const t = document.getElementById('mvType').value;
  document.getElementById('qtyLabel').textContent =
    t === 'adjustment' ? 'New Quantity *' : 'Quantity *';
}
</script>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
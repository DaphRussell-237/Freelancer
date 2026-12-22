<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Products';
$active    = 'products';

$q   = trim($_GET['q'] ?? '');
$cat = (int)($_GET['category'] ?? 0);

$sql = "SELECT p.*, c.name AS category_name, s.name AS supplier_name
        FROM products p
        LEFT JOIN categories c ON c.id = p.category_id
        LEFT JOIN suppliers  s ON s.id = p.supplier_id
        WHERE 1 = 1";
$params = [];

if ($q !== '') {
    $sql .= " AND (p.name LIKE ? OR p.sku LIKE ?)";
    $params[] = "%$q%";
    $params[] = "%$q%";
}
if ($cat > 0) {
    $sql .= " AND p.category_id = ?";
    $params[] = $cat;
}
$sql .= " ORDER BY p.name";

$st = db()->prepare($sql);
$st->execute($params);
$products = $st->fetchAll();

$categories = db()->query('SELECT id, name FROM categories ORDER BY name')->fetchAll();
$suppliers  = db()->query('SELECT id, name FROM suppliers ORDER BY name')->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card">
  <div class="card-head">
    <h2>Product List</h2>
    <button class="btn btn-primary" onclick="openProduct()">+ Add Product</button>
  </div>

  <form method="get" class="filter-bar">
    <input type="text" name="q" placeholder="Search name or SKU..." value="<?= e($q) ?>">
    <select name="category">
      <option value="0">All categories</option>
      <?php foreach ($categories as $c): ?>
        <option value="<?= (int)$c['id'] ?>" <?= $cat === (int)$c['id'] ? 'selected' : '' ?>>
          <?= e($c['name']) ?>
        </option>
      <?php endforeach; ?>
    </select>
    <button class="btn">Filter</button>
    <a class="btn" href="index.php">Reset</a>
  </form>

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>SKU</th><th>Product</th><th>Category</th><th>Supplier</th>
          <th>Cost</th><th>Price</th><th>Qty</th><th>Reorder</th><th>Actions</th>
        </tr>
      </thead>
      <tbody>
      <?php foreach ($products as $p): ?>
        <tr>
          <td><?= e($p['sku']) ?></td>
          <td><?= e($p['name']) ?></td>
          <td><?= e($p['category_name'] ?? '—') ?></td>
          <td><?= e($p['supplier_name'] ?? '—') ?></td>
          <td>₱<?= money($p['cost_price']) ?></td>
          <td>₱<?= money($p['selling_price']) ?></td>
          <td>
            <span class="badge <?= $p['quantity'] <= $p['reorder_level'] ? 'badge-danger' : 'badge-success' ?>">
              <?= (int)$p['quantity'] ?> <?= e($p['unit']) ?>
            </span>
          </td>
          <td><?= (int)$p['reorder_level'] ?></td>
          <td class="actions">
            <button class="btn btn-sm"
              onclick='editProduct(<?= json_encode($p, JSON_HEX_APOS | JSON_HEX_QUOT) ?>)'>Edit</button>
            <form method="post" action="delete.php"
                  onsubmit="return confirm('Delete this product? Its stock history will also be removed.')">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$p['id'] ?>">
              <button class="btn btn-sm btn-danger">Delete</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$products): ?>
        <tr><td colspan="9" class="empty">No products found.</td></tr>
      <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<div class="modal" id="prodModal">
  <div class="modal-box wide">
    <h3 id="prodTitle">Add Product</h3>
    <form method="post" action="save.php">
      <?= csrf_field() ?>
      <input type="hidden" name="id" id="p_id">
      <div class="form-grid">
        <label>SKU *<input type="text" name="sku" id="p_sku" required></label>
        <label>Name *<input type="text" name="name" id="p_name" required></label>
        <label>Category
          <select name="category_id" id="p_category">
            <option value="">— none —</option>
            <?php foreach ($categories as $c): ?>
              <option value="<?= (int)$c['id'] ?>"><?= e($c['name']) ?></option>
            <?php endforeach; ?>
          </select>
        </label>
        <label>Supplier
          <select name="supplier_id" id="p_supplier">
            <option value="">— none —</option>
            <?php foreach ($suppliers as $s): ?>
              <option value="<?= (int)$s['id'] ?>"><?= e($s['name']) ?></option>
            <?php endforeach; ?>
          </select>
        </label>
        <label>Unit<input type="text" name="unit" id="p_unit" value="pcs"></label>
        <label>Cost Price<input type="number" step="0.01" min="0" name="cost_price" id="p_cost" required></label>
        <label>Selling Price<input type="number" step="0.01" min="0" name="selling_price" id="p_price" required></label>
        <label>Quantity<input type="number" min="0" name="quantity" id="p_qty" value="0" required></label>
        <label>Reorder Level<input type="number" min="0" name="reorder_level" id="p_reorder" value="5" required></label>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn" onclick="closeModal('prodModal')">Cancel</button>
        <button class="btn btn-primary">Save Product</button>
      </div>
    </form>
  </div>
</div>

<script>
function openProduct() {
  document.getElementById('prodTitle').textContent = 'Add Product';
  document.getElementById('p_id').value = '';
  ['p_sku','p_name','p_unit','p_cost','p_price'].forEach(i => document.getElementById(i).value = '');
  document.getElementById('p_unit').value = 'pcs';
  document.getElementById('p_qty').value = 0;
  document.getElementById('p_reorder').value = 5;
  document.getElementById('p_category').value = '';
  document.getElementById('p_supplier').value = '';
  openModal('prodModal');
}
function editProduct(p) {
  document.getElementById('prodTitle').textContent = 'Edit Product';
  document.getElementById('p_id').value = p.id;
  document.getElementById('p_sku').value = p.sku;
  document.getElementById('p_name').value = p.name;
  document.getElementById('p_category').value = p.category_id || '';
  document.getElementById('p_supplier').value = p.supplier_id || '';
  document.getElementById('p_unit').value = p.unit;
  document.getElementById('p_cost').value = p.cost_price;
  document.getElementById('p_price').value = p.selling_price;
  document.getElementById('p_qty').value = p.quantity;
  document.getElementById('p_reorder').value = p.reorder_level;
  openModal('prodModal');
}
</script>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
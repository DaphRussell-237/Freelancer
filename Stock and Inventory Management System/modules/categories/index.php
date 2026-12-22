<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Categories';
$active    = 'categories';

$cats = db()->query(
    "SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
     FROM categories c ORDER BY c.name"
)->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card">
  <div class="card-head">
    <h2>All Categories</h2>
    <button class="btn btn-primary" onclick="openCategory()">+ Add Category</button>
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>#</th><th>Name</th><th>Description</th><th>Products</th><th>Actions</th></tr>
      </thead>
      <tbody>
      <?php foreach ($cats as $i => $c): ?>
        <tr>
          <td><?= $i + 1 ?></td>
          <td><?= e($c['name']) ?></td>
          <td><?= e($c['description']) ?></td>
          <td><span class="badge"><?= (int)$c['product_count'] ?></span></td>
          <td class="actions">
            <button class="btn btn-sm"
              onclick='editCategory(<?= json_encode($c, JSON_HEX_APOS | JSON_HEX_QUOT) ?>)'>Edit</button>
            <form method="post" action="delete.php"
                  onsubmit="return confirm('Delete this category?')">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$c['id'] ?>">
              <button class="btn btn-sm btn-danger">Delete</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$cats): ?>
        <tr><td colspan="5" class="empty">No categories yet.</td></tr>
      <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<div class="modal" id="catModal">
  <div class="modal-box">
    <h3 id="catTitle">Add Category</h3>
    <form method="post" action="save.php">
      <?= csrf_field() ?>
      <input type="hidden" name="id" id="cat_id">
      <label>Name *<input type="text" name="name" id="cat_name" required></label>
      <label>Description<textarea name="description" id="cat_desc" rows="3"></textarea></label>
      <div class="modal-foot">
        <button type="button" class="btn" onclick="closeModal('catModal')">Cancel</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  </div>
</div>

<script>
function openCategory() {
  document.getElementById('catTitle').textContent = 'Add Category';
  document.getElementById('cat_id').value = '';
  document.getElementById('cat_name').value = '';
  document.getElementById('cat_desc').value = '';
  openModal('catModal');
}
function editCategory(c) {
  document.getElementById('catTitle').textContent = 'Edit Category';
  document.getElementById('cat_id').value = c.id;
  document.getElementById('cat_name').value = c.name;
  document.getElementById('cat_desc').value = c.description || '';
  openModal('catModal');
}
</script>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
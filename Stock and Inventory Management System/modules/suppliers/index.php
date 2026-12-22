<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Suppliers';
$active    = 'suppliers';

$rows = db()->query(
    "SELECT s.*, (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.id) AS product_count
     FROM suppliers s ORDER BY s.name"
)->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card">
  <div class="card-head">
    <h2>All Suppliers</h2>
    <button class="btn btn-primary" onclick="openSupplier()">+ Add Supplier</button>
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>#</th><th>Name</th><th>Contact</th><th>Phone</th><th>Email</th><th>Products</th><th>Actions</th></tr>
      </thead>
      <tbody>
      <?php foreach ($rows as $i => $s): ?>
        <tr>
          <td><?= $i + 1 ?></td>
          <td><?= e($s['name']) ?></td>
          <td><?= e($s['contact_person']) ?></td>
          <td><?= e($s['phone']) ?></td>
          <td><?= e($s['email']) ?></td>
          <td><span class="badge"><?= (int)$s['product_count'] ?></span></td>
          <td class="actions">
            <button class="btn btn-sm"
              onclick='editSupplier(<?= json_encode($s, JSON_HEX_APOS | JSON_HEX_QUOT) ?>)'>Edit</button>
            <form method="post" action="delete.php" onsubmit="return confirm('Delete this supplier?')">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$s['id'] ?>">
              <button class="btn btn-sm btn-danger">Delete</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$rows): ?>
        <tr><td colspan="7" class="empty">No suppliers yet.</td></tr>
      <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<div class="modal" id="supModal">
  <div class="modal-box">
    <h3 id="supTitle">Add Supplier</h3>
    <form method="post" action="save.php">
      <?= csrf_field() ?>
      <input type="hidden" name="id" id="sup_id">
      <label>Name *<input type="text" name="name" id="sup_name" required></label>
      <label>Contact Person<input type="text" name="contact_person" id="sup_contact"></label>
      <label>Phone<input type="text" name="phone" id="sup_phone"></label>
      <label>Email<input type="email" name="email" id="sup_email"></label>
      <label>Address<textarea name="address" id="sup_address" rows="2"></textarea></label>
      <div class="modal-foot">
        <button type="button" class="btn" onclick="closeModal('supModal')">Cancel</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  </div>
</div>

<script>
function openSupplier() {
  document.getElementById('supTitle').textContent = 'Add Supplier';
  ['sup_id','sup_name','sup_contact','sup_phone','sup_email','sup_address']
    .forEach(id => document.getElementById(id).value = '');
  openModal('supModal');
}
function editSupplier(s) {
  document.getElementById('supTitle').textContent = 'Edit Supplier';
  document.getElementById('sup_id').value = s.id;
  document.getElementById('sup_name').value = s.name;
  document.getElementById('sup_contact').value = s.contact_person || '';
  document.getElementById('sup_phone').value = s.phone || '';
  document.getElementById('sup_email').value = s.email || '';
  document.getElementById('sup_address').value = s.address || '';
  openModal('supModal');
}
</script>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Customers';
$active    = 'customers';

$rows = db()->query(
    "SELECT c.*, (SELECT COUNT(*) FROM sales s WHERE s.customer_id = c.id) AS sale_count
     FROM customers c ORDER BY c.name"
)->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card">
  <div class="card-head">
    <h2>All Customers</h2>
    <button class="btn btn-primary" onclick="openCustomer()">+ Add Customer</button>
  </div>
  <div class="table-wrap">
    <table>
      <thead><tr><th>#</th><th>Name</th><th>Phone</th><th>Email</th><th>Purchases</th><th>Actions</th></tr></thead>
      <tbody>
      <?php foreach ($rows as $i => $c): ?>
        <tr>
          <td><?= $i + 1 ?></td>
          <td><?= e($c['name']) ?></td>
          <td><?= e($c['phone']) ?></td>
          <td><?= e($c['email']) ?></td>
          <td><span class="badge"><?= (int)$c['sale_count'] ?></span></td>
          <td class="actions">
            <button class="btn btn-sm"
              onclick='editCustomer(<?= json_encode($c, JSON_HEX_APOS | JSON_HEX_QUOT) ?>)'>Edit</button>
            <form method="post" action="delete.php" onsubmit="return confirm('Delete this customer?')">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$c['id'] ?>">
              <button class="btn btn-sm btn-danger">Delete</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$rows): ?>
        <tr><td colspan="6" class="empty">No customers yet.</td></tr>
      <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<div class="modal" id="custModal">
  <div class="modal-box">
    <h3 id="custTitle">Add Customer</h3>
    <form method="post" action="save.php">
      <?= csrf_field() ?>
      <input type="hidden" name="id" id="cust_id">
      <label>Name *<input type="text" name="name" id="cust_name" required></label>
      <label>Phone<input type="text" name="phone" id="cust_phone"></label>
      <label>Email<input type="email" name="email" id="cust_email"></label>
      <label>Address<textarea name="address" id="cust_address" rows="2"></textarea></label>
      <div class="modal-foot">
        <button type="button" class="btn" onclick="closeModal('custModal')">Cancel</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  </div>
</div>

<script>
function openCustomer() {
  document.getElementById('custTitle').textContent = 'Add Customer';
  ['cust_id','cust_name','cust_phone','cust_email','cust_address']
    .forEach(id => document.getElementById(id).value = '');
  openModal('custModal');
}
function editCustomer(c) {
  document.getElementById('custTitle').textContent = 'Edit Customer';
  document.getElementById('cust_id').value = c.id;
  document.getElementById('cust_name').value = c.name;
  document.getElementById('cust_phone').value = c.phone || '';
  document.getElementById('cust_email').value = c.email || '';
  document.getElementById('cust_address').value = c.address || '';
  openModal('custModal');
}
</script>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
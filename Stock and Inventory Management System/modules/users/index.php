<?php
require_once __DIR__ . '/../../includes/auth.php';
require_admin();

$pageTitle = 'Users';
$active    = 'users';

$rows = db()->query('SELECT id, name, email, role, created_at FROM users ORDER BY name')->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card">
  <div class="card-head">
    <h2>System Users</h2>
    <button class="btn btn-primary" onclick="openUser()">+ Add User</button>
  </div>
  <div class="table-wrap">
    <table>
      <thead><tr><th>#</th><th>Name</th><th>Email</th><th>Role</th><th>Created</th><th>Actions</th></tr></thead>
      <tbody>
      <?php foreach ($rows as $i => $u): ?>
        <tr>
          <td><?= $i + 1 ?></td>
          <td><?= e($u['name']) ?></td>
          <td><?= e($u['email']) ?></td>
          <td><span class="badge <?= $u['role'] === 'admin' ? 'badge-warning' : '' ?>"><?= e($u['role']) ?></span></td>
          <td><?= e(date('M d, Y', strtotime($u['created_at']))) ?></td>
          <td class="actions">
            <button class="btn btn-sm" onclick='editUser(<?= json_encode($u, JSON_HEX_APOS | JSON_HEX_QUOT) ?>)'>Edit</button>
            <?php if ((int)$u['id'] !== (int)$_SESSION['user_id']): ?>
              <form method="post" action="delete.php" onsubmit="return confirm('Delete this user?')">
                <?= csrf_field() ?>
                <input type="hidden" name="id" value="<?= (int)$u['id'] ?>">
                <button class="btn btn-sm btn-danger">Delete</button>
              </form>
            <?php endif; ?>
          </td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>

<div class="modal" id="userModal">
  <div class="modal-box">
    <h3 id="userTitle">Add User</h3>
    <form method="post" action="save.php">
      <?= csrf_field() ?>
      <input type="hidden" name="id" id="u_id">
      <label>Name *<input type="text" name="name" id="u_name" required></label>
      <label>Email *<input type="email" name="email" id="u_email" required></label>
      <label>Password <small>(leave blank to keep current)</small>
        <input type="password" name="password" id="u_password">
      </label>
      <label>Role
        <select name="role" id="u_role">
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
      </label>
      <div class="modal-foot">
        <button type="button" class="btn" onclick="closeModal('userModal')">Cancel</button>
        <button class="btn btn-primary">Save</button>
      </div>
    </form>
  </div>
</div>

<script>
function openUser() {
  document.getElementById('userTitle').textContent = 'Add User';
  ['u_id','u_name','u_email','u_password'].forEach(i => document.getElementById(i).value = '');
  document.getElementById('u_role').value = 'staff';
  openModal('userModal');
}
function editUser(u) {
  document.getElementById('userTitle').textContent = 'Edit User';
  document.getElementById('u_id').value = u.id;
  document.getElementById('u_name').value = u.name;
  document.getElementById('u_email').value = u.email;
  document.getElementById('u_password').value = '';
  document.getElementById('u_role').value = u.role;
  openModal('userModal');
}
</script>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
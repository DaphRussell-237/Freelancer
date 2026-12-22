<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'Sales';
$active    = 'sales';

$rows = db()->query(
    "SELECT s.*, c.name AS customer_name, u.name AS user_name,
            (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) AS item_count
     FROM sales s
     LEFT JOIN customers c ON c.id = s.customer_id
     LEFT JOIN users u ON u.id = s.user_id
     ORDER BY s.id DESC LIMIT 200"
)->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="card">
  <div class="card-head">
    <h2>Sales Transactions</h2>
    <a class="btn btn-primary" href="create.php">+ New Sale</a>
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Items</th>
            <th>Total</th><th>Paid</th><th>Cashier</th><th>Actions</th></tr>
      </thead>
      <tbody>
      <?php foreach ($rows as $s): ?>
        <tr>
          <td><code><?= e($s['invoice_no']) ?></code></td>
          <td><?= e(date('M d, Y H:i', strtotime($s['sale_date']))) ?></td>
          <td><?= e($s['customer_name'] ?? 'Walk-in') ?></td>
          <td><?= (int)$s['item_count'] ?></td>
          <td>₱<?= money($s['total_amount']) ?></td>
          <td>₱<?= money($s['paid_amount']) ?></td>
          <td><?= e($s['user_name'] ?? '—') ?></td>
          <td class="actions">
            <a class="btn btn-sm" href="view.php?id=<?= (int)$s['id'] ?>">View</a>
            <form method="post" action="delete.php"
                  onsubmit="return confirm('Void this sale? Stock will be restored.')">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$s['id'] ?>">
              <button class="btn btn-sm btn-danger">Void</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      <?php if (!$rows): ?>
        <tr><td colspan="8" class="empty">No sales recorded yet.</td></tr>
      <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
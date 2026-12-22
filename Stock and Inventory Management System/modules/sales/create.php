<?php
require_once __DIR__ . '/../../includes/auth.php';
require_login();

$pageTitle = 'New Sale';
$active    = 'sales';

$customers = db()->query('SELECT id, name FROM customers ORDER BY name')->fetchAll();
$products  = db()->query(
    'SELECT id, sku, name, selling_price, quantity, unit FROM products WHERE quantity > 0 ORDER BY name'
)->fetchAll();

require_once __DIR__ . '/../../includes/header.php';
?>

<div class="grid-2 sale-layout">
  <div class="card">
    <div class="card-head"><h2>Add Items</h2></div>
    <div class="padded">
      <label>Product
        <select id="productSelect">
          <option value="">— select product —</option>
          <?php foreach ($products as $p): ?>
            <option value="<?= (int)$p['id'] ?>"
                    data-name="<?= e($p['sku'] . ' — ' . $p['name']) ?>"
                    data-price="<?= e($p['selling_price']) ?>"
                    data-stock="<?= (int)$p['quantity'] ?>"
                    data-unit="<?= e($p['unit']) ?>">
              <?= e($p['sku']) ?> — <?= e($p['name']) ?>
              (₱<?= money($p['selling_price']) ?>, stock: <?= (int)$p['quantity'] ?>)
            </option>
          <?php endforeach; ?>
        </select>
      </label>
      <button type="button" class="btn btn-primary btn-block" onclick="addToCart()">+ Add to Cart</button>
    </div>
  </div>

  <div class="card">
    <div class="card-head"><h2>Cart</h2></div>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Item</th><th>Price</th><th>Qty</th><th>Subtotal</th><th></th></tr></thead>
        <tbody id="cartBody">
          <tr><td colspan="5" class="empty">Cart is empty.</td></tr>
        </tbody>
      </table>
    </div>

    <form method="post" action="save.php" id="saleForm" class="padded">
      <?= csrf_field() ?>
      <input type="hidden" name="items" id="itemsInput">

      <label>Customer
        <select name="customer_id">
          <option value="">Walk-in Customer</option>
          <?php foreach ($customers as $c): ?>
            <option value="<?= (int)$c['id'] ?>"><?= e($c['name']) ?></option>
          <?php endforeach; ?>
        </select>
      </label>

      <label>Payment Method
        <select name="payment_method">
          <option value="cash">Cash</option>
          <option value="card">Card</option>
          <option value="ewallet">E-Wallet</option>
        </select>
      </label>

      <label>Amount Paid
        <input type="number" step="0.01" min="0" name="paid_amount" id="paidInput" value="0">
      </label>

      <div class="totals">
        <div><span>Total</span><strong id="totalDisplay">₱0.00</strong></div>
        <div><span>Change</span><strong id="changeDisplay">₱0.00</strong></div>
      </div>

      <button class="btn btn-primary btn-block" id="checkoutBtn" disabled>Complete Sale</button>
    </form>
  </div>
</div>

<script>
const cart = [];

function addToCart() {
  const sel = document.getElementById('productSelect');
  const id = parseInt(sel.value, 10);
  if (!id) return;

  const opt   = sel.options[sel.selectedIndex];
  const stock = parseInt(opt.dataset.stock, 10);
  const name  = opt.dataset.name;
  const price = parseFloat(opt.dataset.price);

  const existing = cart.find(i => i.id === id);
  if (existing) {
    if (existing.qty + 1 > stock) { alert('Not enough stock available.'); return; }
    existing.qty++;
  } else {
    cart.push({ id, name, price, qty: 1, stock });
  }
  renderCart();
}

function removeItem(id) {
  const idx = cart.findIndex(i => i.id === id);
  if (idx > -1) cart.splice(idx, 1);
  renderCart();
}

function changeQty(id, value) {
  const item = cart.find(i => i.id === id);
  if (!item) return;
  let q = parseInt(value, 10);
  if (isNaN(q) || q < 1) q = 1;
  if (q > item.stock) { alert('Only ' + item.stock + ' in stock.'); q = item.stock; }
  item.qty = q;
  renderCart();
}

function renderCart() {
  const body = document.getElementById('cartBody');
  body.innerHTML = '';

  if (cart.length === 0) {
    body.innerHTML = '<tr><td colspan="5" class="empty">Cart is empty.</td></tr>';
  }

  let total = 0;
  cart.forEach(item => {
    const sub = item.price * item.qty;
    total += sub;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${item.name}</td>
      <td>₱${item.price.toFixed(2)}</td>
      <td><input type="number" min="1" max="${item.stock}" value="${item.qty}"
                 style="width:70px"
                 onchange="changeQty(${item.id}, this.value)"></td>
      <td>₱${sub.toFixed(2)}</td>
      <td><button type="button" class="btn btn-sm btn-danger"
                  onclick="removeItem(${item.id})">✕</button></td>`;
    body.appendChild(tr);
  });

  document.getElementById('totalDisplay').textContent = '₱' + total.toFixed(2);
  document.getElementById('checkoutBtn').disabled = cart.length === 0;
  updateChange();
}

function updateChange() {
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const paid  = parseFloat(document.getElementById('paidInput').value) || 0;
  document.getElementById('changeDisplay').textContent = '₱' + Math.max(0, paid - total).toFixed(2);
}

document.getElementById('paidInput').addEventListener('input', updateChange);

document.getElementById('saleForm').addEventListener('submit', function (e) {
  if (cart.length === 0) { e.preventDefault(); return; }
  document.getElementById('itemsInput').value = JSON.stringify(
    cart.map(i => ({ id: i.id, qty: i.qty }))
  );
});
</script>

<?php require_once __DIR__ . '/../../includes/footer.php'; ?>
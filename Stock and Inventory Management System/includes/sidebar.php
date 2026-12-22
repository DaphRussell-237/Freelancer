<?php
$menu = [
    ['dashboard',  'Dashboard',       '/dashboard.php',              '▦'],
    ['products',   'Products',        '/modules/products/index.php', '📦'],
    ['categories', 'Categories',      '/modules/categories/index.php','🏷'],
    ['stock',      'Stock Movements', '/modules/stock/index.php',    '🔄'],
    ['sales',      'Sales',           '/modules/sales/index.php',    '🧾'],
    ['customers',  'Customers',       '/modules/customers/index.php','👤'],
    ['suppliers',  'Suppliers',       '/modules/suppliers/index.php','🚚'],
    ['reports',    'Reports',         '/modules/reports/stock_report.php', '📊'],
    ['users',      'Users',           '/modules/users/index.php',    '🔑'],
];
?>
<aside class="sidebar" id="sidebar">
  <div class="brand"><?= APP_NAME ?></div>
  <nav>
    <?php foreach ($menu as [$key, $label, $url, $icon]): ?>
      <?php if ($key === 'users' && !is_admin()) continue; ?>
      <a href="<?= BASE_URL . $url ?>"
         class="nav-link <?= $active === $key ? 'active' : '' ?>">
        <span class="nav-icon"><?= $icon ?></span><?= $label ?>
      </a>
    <?php endforeach; ?>
  </nav>
  <div class="sidebar-foot">v1.0</div>
</aside>
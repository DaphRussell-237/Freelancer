<?php
require_once __DIR__ . '/auth.php';
require_login();

$pageTitle = $pageTitle ?? 'Dashboard';
$active    = $active ?? '';
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($pageTitle) ?> · <?= APP_NAME ?></title>
<link rel="stylesheet" href="<?= BASE_URL ?>/assets/css/style.css">
</head>
<body>
<div class="layout">
  <?php include __DIR__ . '/sidebar.php'; ?>

  <div class="main">
    <header class="topbar">
      <button class="menu-toggle" id="menuToggle">☰</button>
      <h1><?= e($pageTitle) ?></h1>
      <div class="user-info">
        <span class="user-name"><?= e($_SESSION['user_name']) ?>
          <small>(<?= e($_SESSION['user_role']) ?>)</small>
        </span>
        <a href="<?= BASE_URL ?>/logout.php" class="btn btn-sm btn-danger">Logout</a>
      </div>
    </header>

    <div class="content">
      <?php foreach (get_flashes() as $f): ?>
        <div class="alert alert-<?= e($f['type']) ?>"><?= e($f['msg']) ?></div>
      <?php endforeach; ?>
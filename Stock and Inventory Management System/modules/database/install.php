<?php
require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../config/database.php';

$email = 'admin@inventory.test';
$pass  = 'admin123';

$st = db()->prepare('SELECT id FROM users WHERE email = ?');
$st->execute([$email]);

if ($st->fetch()) {
    exit('Admin user already exists.');
}

$hash = password_hash($pass, PASSWORD_DEFAULT);
$ins = db()->prepare("INSERT INTO users (name, email, password, role) VALUES (?,?,?,'admin')");
$ins->execute(['Administrator', $email, $hash]);

echo "<h2>Install complete</h2>
      <p>Email: <b>$email</b><br>Password: <b>$pass</b></p>
      <p><a href='../login.php'>Go to login</a></p>
      <p style='color:red'>Delete this file (database/install.php) now.</p>";
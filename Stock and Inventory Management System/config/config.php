<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

define('APP_NAME', 'StockMaster');
define('APP_ROOT', dirname(__DIR__));

// Auto-detect BASE_URL (e.g. "/stock-inventory-system")
$docRoot = rtrim(str_replace('\\', '/', realpath($_SERVER['DOCUMENT_ROOT'] ?? '')), '/');
$appRoot = str_replace('\\', '/', APP_ROOT);
$base    = ($docRoot && str_starts_with($appRoot, $docRoot))
         ? substr($appRoot, strlen($docRoot)) : '';
define('BASE_URL', rtrim($base, '/'));

date_default_timezone_set('UTC'); // change to your zone, e.g. 'Asia/Manila'
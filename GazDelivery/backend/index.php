<?php
// GazDelivery REST API — single entry point. Routes:
//  POST /api/auth/register {role,name,phone,email,password}
//  POST /api/auth/login {phone,password}  |  {email,password}
//  POST /api/auth/fcm {token}
//  GET  /api/stations?lat=&lng=&q=         (approved, open; optional geo sort)
//  GET  /api/stations/:id                  (with cylinders)
//  POST /api/stations (role=station) {name,address,phone,lat,lng}
//  GET  /api/orders?mine=1&as=station|rider|admin&status=
//  POST /api/orders (customer) {station_id,items:[{cylinder_id,qty}],pay_method,pay_phone,address,lat,lng,client_key}
//  PATCH /api/orders/:id/status {status}   (role-guarded transitions)
//  POST /api/orders/:id/assign {rider_id}  (station)
//  GET  /api/orders/:id/track              (latest rider location + order)
//  POST /api/rider/location {lat,lng,order_id?,is_online?}
//  POST /api/rider/online {online:bool}
//  GET  /api/riders/available?station_id=  (station)
//  GET  /api/cylinders?station_id=         POST/PUT /api/cylinders (station owner)
//  POST /api/reviews {station_id,order_id?,rider_id?,rating,comment}
//  POST /api/complaints {subject,message,order_id?}
//  GET  /api/admin/stats | /admin/users | /admin/stations | /admin/orders (admin)
//  PATCH /api/admin/stations/:id {is_approved} | /admin/users/:id {is_active}
//  POST /api/payments/initiate {order_id,provider,phone}  GET /api/payments/:id/status
error_reporting(E_ALL & ~E_DEPRECATED & ~E_NOTICE);
$config = require __DIR__ . '/config.php';
require __DIR__ . '/lib/db.php';
require __DIR__ . '/lib/response.php';
require __DIR__ . '/lib/payments.php';

try { $pdo = db($config); } catch (Exception $e) { fail('Database unavailable: ' . $e->getMessage(), 500); }

$method = $_SERVER['REQUEST_METHOD'];
$path = '/' . trim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
// strip optional /api prefix so it works behind any rewrite setup
// strip /api and any deployment prefix (e.g. /gazdelivery/backend when under htdocs subfolder)
$path = preg_replace('#^.*?(?:/index\.php)(?=/|$)#', '', $path, 1);
$path = preg_replace('#^.*?(?:/(?:api|backend))(?=/|$)#', '', $path, 1);
$path = preg_replace('#^.*?(?:/(?:api|backend)|/index\.php)(?=/|$)#', '', $path, 1);
if ($path === '' || $path === null) $path = '/';
$get = function ($k, $d = null) { return $_GET[$k] ?? $d; };
$int = function ($v) { return is_numeric($v) ? (int)$v : 0; };

function user_row(PDO $pdo, $id) {
  $s = $pdo->prepare("SELECT u.id,u.role_id,r.name AS role,u.name,u.phone,u.email,u.is_online,u.is_active,u.current_lat,u.current_lng
                      FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=?");
  $s->execute([$id]); return $s->fetch() ?: null;
}
function public_user($u) {
  if (!$u) return null;
  return ['id'=>(int)$u['id'],'role'=>$u['role'],'name'=>$u['name'],'phone'=>$u['phone'],'email'=>$u['email'],
          'is_online'=>(bool)$u['is_online'],'is_active'=>(bool)$u['is_active'],
          'lat'=>$u['current_lat']!==null?(float)$u['current_lat']:null,'lng'=>$u['current_lng']!==null?(float)$u['current_lng']:null];
}
function station_of_user(PDO $pdo, $userId) {
  $s = $pdo->prepare("SELECT * FROM stations WHERE user_id=? LIMIT 1"); $s->execute([$userId]); return $s->fetch() ?: null;
}
function order_row(PDO $pdo, $id) {
  $s = $pdo->prepare("SELECT o.*, u.name AS customer_name FROM orders o JOIN users u ON u.id=o.customer_id WHERE o.id=?");
  $s->execute([$id]); $o = $s->fetch(); if (!$o) return null;
  $o['items'] = json_decode($o['items_json'] ?: '[]', true);
  unset($o['items_json']);
  foreach (['subtotal','delivery_fee','total'] as $k) $o[$k] = (float)$o[$k];
  $o['id'] = (int)$o['id']; $o['customer_id'] = (int)$o['customer_id']; $o['station_id'] = (int)$o['station_id'];
  $o['rider_id'] = $o['rider_id'] !== null ? (int)$o['rider_id'] : null;
  return $o;
}
function notify_user(PDO $pdo, array $config, $userId, $title, $body, $data = []) {
  $s = $pdo->prepare("SELECT fcm_token FROM users WHERE id=? AND fcm_token IS NOT NULL AND fcm_token<>' '"); $s->execute([$userId]);
  $t = $s->fetchColumn(); if (!$t) return;
  $r = fcm_send($config, $t, $title, $body, $data);
  if ($r === 'invalid_token') { $pdo->prepare("UPDATE users SET fcm_token=NULL WHERE id=?")->execute([$userId]); }
}

/* ---------------- auth ---------------- */
if ($path === '/health' && $method === 'GET') {
  $n = $pdo->query("SELECT (SELECT COUNT(*) FROM stations) s,(SELECT COUNT(*) FROM orders) o,(SELECT COUNT(*) FROM users) u")->fetch();
  ok(['ok'=>true,'stations'=>(int)$n['s'],'orders'=>(int)$n['o'],'users'=>(int)$n['u']]);
}
// Service wiring status (booleans only — never returns secrets). Shows whether a
// provider will run LIVE or fall back to simulation. Public so ops can check setup.
if ($path === '/services/status' && $method === 'GET') {
  $mtn = $config['mtn'] ?? []; $om = $config['orange'] ?? [];
  $mtnLive = !empty($mtn['api_key']) && !empty($mtn['api_user']);
  $omLive = !empty($om['client_secret']) && !empty($om['client_id']);
  $fcmV1 = !empty($config['fcm_service_account']) && !empty($config['fcm_project_id']);
  ok([
    'mtn_momo' => ['mode' => $mtnLive ? 'live' : 'simulated', 'target_environment' => $mtn['target_environment'] ?? 'sandbox', 'base' => $mtn['base'] ?? 'https://sandbox.momodeveloper.mtn.com'],
    'orange_money' => ['mode' => $omLive ? 'live' : 'simulated', 'base' => $om['base'] ?? 'https://api-sandbox.orange.com'],
    'fcm' => ['mode' => $fcmV1 ? 'http_v1' : (!empty($config['fcm_server_key']) ? 'legacy_key' : 'disabled_noop'), 'project_id_set' => !empty($config['fcm_project_id'])],
    'callback_url_set' => !empty($config['callback_url']),
    'php' => ['curl' => function_exists('curl_init'), 'openssl' => function_exists('openssl_pkey_get_private')],
  ]);
}
if ($path === '/auth/register' && $method === 'POST') {
  $b = body_json();
  $roles = ['customer'=>1,'station'=>2,'rider'=>3];
  $role = $roles[$b['role'] ?? 'customer'] ?? null;
  if (!$role) fail('Invalid role (customer|station|rider)');
  if (empty($b['name']) || empty($b['phone']) || empty($b['password']) || strlen($b['password']) < 6) fail('name, phone and password (6+) required');
  $s = $pdo->prepare("SELECT id FROM users WHERE phone=?"); $s->execute([$b['phone']]); if ($s->fetch()) fail('Phone already registered', 409);
  $pdo->prepare("INSERT INTO users (role_id,name,phone,email,password_hash) VALUES (?,?,?,?,?)")
      ->execute([$role, $b['name'], $b['phone'], $b['email'] ?? null, password_hash($b['password'], PASSWORD_BCRYPT)]);
  $id = (int)$pdo->lastInsertId();
  $u = user_row($pdo, $id);
  $tok = jwt_encode(['sub'=>$id,'role'=>$u['role'],'name'=>$u['name'],'exp'=>time()+$config['jwt_ttl']], $config['jwt_secret']);
  ok(['token'=>$tok,'user'=>public_user($u)], 201);
}
if ($path === '/auth/login' && $method === 'POST') {
  $b = body_json();
  $idField = !empty($b['email']) ? 'email' : 'phone';
  $idVal = $b[$idField] ?? '';
  if ($idVal === '' || empty($b['password'])) fail('email/phone and password required');
  $s = $pdo->prepare("SELECT * FROM users WHERE $idField = ?"); $s->execute([$idVal]);
  $u = $s->fetch();
  if (!$u || !password_verify($b['password'], $u['password_hash']) || !$u['is_active']) fail('Invalid credentials', 401);
  $full = user_row($pdo, $u['id']);
  $tok = jwt_encode(['sub'=>(int)$u['id'],'role'=>$full['role'],'name'=>$full['name'],'exp'=>time()+$config['jwt_ttl']], $config['jwt_secret']);
  ok(['token'=>$tok,'user'=>public_user($full)]);
}
if ($path === '/auth/fcm' && $method === 'POST') {
  $me = require_auth($config); $b = body_json();
  if (empty($b['token'])) fail('token required');
  $pdo->prepare("UPDATE users SET fcm_token=? WHERE id=?")->execute([$b['token'], $me['sub']]);
  ok(['saved'=>true]);
}
if ($path === '/auth/me' && $method === 'GET') {
  $me = require_auth($config); ok(public_user(user_row($pdo, $me['sub'])));
}

/* ---------------- stations & cylinders ---------------- */
if ($path === '/stations/mine' && $method === 'GET') {
  $me = require_auth($config); require_role($me, ['station','admin']);
  $st = station_of_user($pdo, $me['sub']);
  if (!$st) fail('No station for this account — register one first', 404);
  $c = $pdo->prepare("SELECT id,name,size_kg,price,stock,is_available FROM cylinders WHERE station_id=? ORDER BY size_kg");
  $c->execute([$st['id']]); $st['cylinders'] = $c->fetchAll();
  foreach ($st['cylinders'] as &$cy) { $cy['id']=(int)$cy['id']; $cy['size_kg']=(float)$cy['size_kg']; $cy['price']=(float)$cy['price']; $cy['stock']=(int)$cy['stock']; $cy['is_available']=(bool)$cy['is_available']; }
  $st['id']=(int)$st['id']; $st['lat']=(float)$st['lat']; $st['lng']=(float)$st['lng'];
  $st['is_approved']=(bool)$st['is_approved']; $st['is_open']=(bool)$st['is_open'];
  ok($st);
}
if ($path === '/stations' && $method === 'GET') {
  $lat = $get('lat'); $lng = $get('lng'); $q = $get('q','');
  $dist = "6371 * ACOS(LEAST(1,GREATEST(-1, COS(RADIANS(?)) * COS(RADIANS(lat)) * COS(RADIANS(lng)-RADIANS(?)) + SIN(RADIANS(?)) * SIN(RADIANS(lat)))))";
  $sql = "SELECT *, $dist AS distance_km FROM stations s WHERE is_approved=1 AND is_open=1";
  $params = [];
  if ($lat !== null && $lng !== null && is_numeric($lat) && is_numeric($lng)) { $params = [(float)$lat,(float)$lng,(float)$lat]; }
  else { $sql = "SELECT *, NULL AS distance_km FROM stations s WHERE is_approved=1 AND is_open=1"; }
  if ($q !== '') { $sql .= " AND name LIKE ?"; $params[] = "%$q%"; }
  $sql .= ($lat !== null && $lng !== null && is_numeric($lat)) ? " ORDER BY distance_km ASC" : " ORDER BY name ASC";
  $s = $pdo->prepare($sql); $s->execute($params); $rows = $s->fetchAll();
  foreach ($rows as &$r) { $r['id']=(int)$r['id']; $r['lat']=(float)$r['lat']; $r['lng']=(float)$r['lng']; $r['is_approved']=(bool)$r['is_approved']; $r['is_open']=(bool)$r['is_open']; $r['distance_km']=$r['distance_km']===null?null:round((float)$r['distance_km'],2); }
  ok($rows);
}
if (preg_match('#^/stations/(\d+)$#', $path, $m) && $method === 'GET') {
  $s = $pdo->prepare("SELECT * FROM stations WHERE id=?"); $s->execute([$m[1]]); $st = $s->fetch();
  if (!$st) fail('Station not found', 404);
  $c = $pdo->prepare("SELECT id,name,size_kg,price,stock,is_available FROM cylinders WHERE station_id=? ORDER BY size_kg");
  $c->execute([$m[1]]); $st['cylinders'] = $c->fetchAll();
  foreach ($st['cylinders'] as &$cy) { $cy['id']=(int)$cy['id']; $cy['price']=(float)$cy['price']; $cy['stock']=(int)$cy['stock']; $cy['is_available']=(bool)$cy['is_available']; }
  $st['id']=(int)$st['id']; $st['lat']=(float)$st['lat']; $st['lng']=(float)$st['lng'];
  ok($st);
}
if ($path === '/stations' && $method === 'POST') {
  $me = require_auth($config); require_role($me, ['station']);
  $b = body_json();
  if (empty($b['name']) || !isset($b['lat']) || !isset($b['lng'])) fail('name, lat, lng required');
  $pdo->prepare("INSERT INTO stations (user_id,name,address,phone,lat,lng) VALUES (?,?,?,?,?,?)")
      ->execute([$me['sub'], $b['name'], $b['address'] ?? '', $b['phone'] ?? '', (float)$b['lat'], (float)$b['lng']]);
  ok(['id'=>(int)$pdo->lastInsertId()], 201);
}
if ($path === '/cylinders' && $method === 'GET') {
  $sid = $int($get('station_id')); if (!$sid) fail('station_id required');
  $s = $pdo->prepare("SELECT * FROM cylinders WHERE station_id=? ORDER BY size_kg"); $s->execute([$sid]);
  ok($s->fetchAll());
}
if (($path === '/cylinders' && $method === 'POST') || (preg_match('#^/cylinders/(\d+)$#', $path, $m) && ($method === 'PUT' || $method === 'PATCH'))) {
  $me = require_auth($config); require_role($me, ['station','admin']);
  $b = body_json(); $isUpdate = $method !== 'POST';
  $ownStation = station_of_user($pdo, $me['sub']); // admins may edit any
  if ($method === 'POST') {
    $sid = $int($b['station_id'] ?? ($ownStation['id'] ?? 0));
    if (!$sid || ($me['role']==='station' && (!$ownStation || (int)$ownStation['id'] !== $sid))) fail('Station required/owned by you', 403);
    if (empty($b['name']) || !isset($b['price'])) fail('name and price required');
    $pdo->prepare("INSERT INTO cylinders (station_id,name,size_kg,price,stock,is_available) VALUES (?,?,?,?,?,?)")
        ->execute([$sid, $b['name'], (float)($b['size_kg']??0), (float)$b['price'], $int($b['stock']??0), (isset($b['is_available']) ? ($b['is_available'] ? 1 : 0) : 1)]);
    ok(['id'=>(int)$pdo->lastInsertId()], 201);
  } else {
    $s = $pdo->prepare("SELECT * FROM cylinders WHERE id=?"); $s->execute([$m[1]]); $cy = $s->fetch();
    if (!$cy) fail('Cylinder not found', 404);
    if ($me['role']==='station' && (!$ownStation || (int)$ownStation['id'] !== (int)$cy['station_id'])) fail('Not your cylinder', 403);
    $sql = "UPDATE cylinders SET name=?,size_kg=?,price=?,stock=?,is_available=? WHERE id=?";
    $pdo->prepare($sql)->execute([
      $b['name'] ?? $cy['name'], (float)($b['size_kg'] ?? $cy['size_kg']), (float)($b['price'] ?? $cy['price']),
      $int($b['stock'] ?? $cy['stock']), isset($b['is_available']) ? ($b['is_available']?1:0) : $cy['is_available'], $m[1]]);
    ok(['updated'=>true]);
  }
}

/* ---------------- orders ---------------- */
if ($path === '/orders' && $method === 'POST') {
  $me = require_auth($config); require_role($me, ['customer']);
  $b = body_json();
  $sid = $int($b['station_id'] ?? 0);
  if (!$sid) fail('station_id required');
  if (empty($b['items']) || !is_array($b['items'])) fail('items required');
  if (!empty($b['client_key'])) {
    $s = $pdo->prepare("SELECT id FROM orders WHERE client_key=? AND customer_id=?"); $s->execute([$b['client_key'], $me['sub']]);
    if ($row = $s->fetch()) ok(order_row($pdo, $row['id']));
  }
  $pay = in_array($b['pay_method'] ?? 'cash', ['mtn_momo','orange_money','cash'], true) ? $b['pay_method'] : 'cash';
  $fee = (float)$config['delivery_fee'];

  // Atomic: validate + lock stock + insert order + initiate payment, all-or-nothing.
  // Payment is initiated INSIDE the transaction so a failed provider call cannot
  // leave a paid-but-unstocked (or stocked-but-unpaid-recorded) order behind.
  $oid = 0; $paymentResult = null;
  try {
    $pdo->beginTransaction();
    $s = $pdo->prepare("SELECT id FROM stations WHERE id=? AND is_approved=1 AND is_open=1 FOR UPDATE"); $s->execute([$sid]);
    if (!$s->fetch()) { $pdo->rollBack(); fail('Station not found/approved/open', 404); }
    $subtotal = 0; $lines = [];
    $find = $pdo->prepare("SELECT * FROM cylinders WHERE id=? AND station_id=? AND is_available=1 FOR UPDATE");
    $dec  = $pdo->prepare("UPDATE cylinders SET stock = stock - ? WHERE id=? AND stock >= ?");
    foreach ($b['items'] as $it) {
      $qty = $int($it['qty'] ?? 0);
      if ($qty < 1 || $qty > 9) { $pdo->rollBack(); fail('Quantity must be 1-9'); }
      $find->execute([$int($it['cylinder_id'] ?? 0), $sid]); $cy = $find->fetch();
      if (!$cy) { $pdo->rollBack(); fail('Unknown/unavailable cylinder ' . ($it['cylinder_id'] ?? '')); }
      if ((int)$cy['stock'] < $qty) { $pdo->rollBack(); fail($cy['name'] . ' is out of stock'); }
      if (!$dec->execute([$qty, (int)$cy['id'], $qty]) || $dec->rowCount() === 0) { $pdo->rollBack(); fail($cy['name'] . ' is out of stock'); }
      $subtotal += $qty * (float)$cy['price'];
      $lines[] = ['cylinder_id'=>(int)$cy['id'],'name'=>$cy['name'],'qty'=>$qty,'price'=>(float)$cy['price']];
    }
    $total = $subtotal + $fee;
    $ins = $pdo->prepare("INSERT INTO orders (customer_id,station_id,status,items_json,subtotal,delivery_fee,total,pay_method,customer_lat,customer_lng,address,note,client_key)
                   VALUES (?,?, 'pending', ?,?,?,?,?,?,?,?,?,?)");
    $ins->execute([$me['sub'], $sid, json_encode($lines), $subtotal, $fee, $total, $pay,
                   isset($b['lat'])?(float)$b['lat']:null, isset($b['lng'])?(float)$b['lng']:null,
                   $b['address'] ?? '', $b['note'] ?? null, $b['client_key'] ?? null]);
    $oid = (int)$pdo->lastInsertId();
    if ($pay !== 'cash') $paymentResult = initiate_payment($config, $pdo, $oid, $pay, $total, $b['pay_phone'] ?? '');
    $pdo->commit();
  } catch (PDOException $ex) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    // Duplicate client_key (concurrent retry) — return the existing order.
    if (!empty($b['client_key']) && strpos($ex->getMessage(), 'Duplicate entry') !== false) {
      $s = $pdo->prepare("SELECT id FROM orders WHERE client_key=? AND customer_id=?"); $s->execute([$b['client_key'], $me['sub']]);
      if ($row = $s->fetch()) ok(order_row($pdo, $row['id']));
    }
    fail('Order failed: ' . $ex->getMessage(), 500);
  }
  $order = order_row($pdo, $oid);
  if ($paymentResult !== null) $order['payment'] = $paymentResult;
  $ss = $pdo->prepare("SELECT user_id FROM stations WHERE id=?"); $ss->execute([$sid]); $owner = $ss->fetchColumn();
  if ($owner) notify_user($pdo, $config, $owner, 'New order #' . $oid, 'A customer placed a gas order.', ['order_id'=>(string)$oid]);
  ok($order, 201);
}
if ($path === '/orders' && $method === 'GET') {
  $me = require_auth($config);
  $as = $get('as', $me['role']); $status = $get('status');
  $cond = ''; $params = [];
  if ($as === 'station' && $me['role'] === 'station') {
    $own = station_of_user($pdo, $me['sub']); if (!$own) fail('No station for this account', 404);
    $cond = 'o.station_id=?'; $params[] = $own['id'];
  } elseif ($as === 'rider' && $me['role'] === 'rider') {
    $cond = "o.rider_id=?"; $params[] = $me['sub'];
    if ($status === 'available') { $cond = "o.status='accepted' AND o.rider_id IS NULL"; $params = []; }
  } elseif ($me['role'] === 'admin' && $as === 'admin') { $cond = '1=1'; }
  else { $cond = 'o.customer_id=?'; $params[] = $me['sub']; }
  if ($status && $status !== 'available') { $cond .= ' AND o.status=?'; $params[] = $status; }
  $s = $pdo->prepare("SELECT o.id,o.customer_id,o.station_id,o.rider_id,o.status,o.subtotal,o.delivery_fee,o.total,o.pay_method,o.pay_status,o.address,o.created_at,u.name AS customer_name
                      FROM orders o JOIN users u ON u.id=o.customer_id WHERE $cond ORDER BY o.id DESC LIMIT 200");
  $s->execute($params); $rows = $s->fetchAll();
  foreach ($rows as &$r) { $r['id']=(int)$r['id']; $r['total']=(float)$r['total']; }
  ok($rows);
}
// transitions: customer cancel(pending) | station accept/reject/assign | rider picked_up/on_the_way/delivered | admin any
if (preg_match('#^/orders/(\d+)/status$#', $path, $m) && $method === 'PATCH') {
  $me = require_auth($config); $b = body_json(); $new = $b['status'] ?? '';
  $allowed = ['pending','accepted','rejected','assigned','picked_up','on_the_way','delivered','cancelled'];
  if (!in_array($new, $allowed, true)) fail('Invalid status');
  $role = $me['role']; $uid = $me['sub'];

  // Atomic transition: conditional UPDATE on expected states, so concurrent
  // double-actions (e.g. station rejects while customer cancels) cannot
  // restore stock twice or overwrite a terminal status.
  try {
    $pdo->beginTransaction();
    $o = order_row($pdo, $m[1]); if (!$o) { $pdo->rollBack(); fail('Order not found', 404); }
    $cur = $o['status'];

    // 1) Role + ownership check (who may request this transition at all?)
    $can = false; $fromStates = null;
    if ($role === 'admin') { $can = true; $fromStates = ['pending','accepted','assigned','picked_up','on_the_way']; }
    elseif ($new === 'cancelled' && $role === 'customer' && (int)$o['customer_id'] === $uid) {
      $can = true; $fromStates = ['pending','accepted'];
    } elseif (in_array($new, ['accepted','rejected'], true) && $role === 'station') {
      $own = station_of_user($pdo, $uid);
      if ($own && (int)$own['id'] === (int)$o['station_id']) { $can = true; $fromStates = [$new === 'accepted' ? 'pending' : 'pending']; }
    } elseif ($role === 'rider' && (int)$o['rider_id'] === $uid) {
      $riderMap = ['picked_up'=>['assigned'], 'on_the_way'=>['picked_up'], 'delivered'=>['on_the_way']];
      if (isset($riderMap[$new])) { $can = true; $fromStates = $riderMap[$new]; }
    }
    if (!$can) { $pdo->rollBack(); fail('Forbidden transition for your role/status', 403); }

    // 2) State-machine check: current status must be a legal predecessor.
    if (!in_array($cur, $fromStates, true)) { $pdo->rollBack(); fail("Invalid transition: $cur -> $new", 409); }

    // 3) Conditional update on the predecessor(s) — race-safe.
    $placeholders = implode(',', array_fill(0, count($fromStates), '?'));
    $upd = $pdo->prepare("UPDATE orders SET status=? WHERE id=? AND status IN ($placeholders)");
    $upd->execute(array_merge([$new, $o['id']], $fromStates));
    if ($upd->rowCount() === 0) { $pdo->rollBack(); fail("Invalid transition: $cur -> $new (concurrent change)", 409); }

    // 4) Side-effects on reject/cancel: restore stock once, refund if paid.
    if ($new === 'rejected' || $new === 'cancelled') {
      $rest = $pdo->prepare("UPDATE cylinders SET stock = stock + ? WHERE id=?");
      foreach ($o['items'] as $l) $rest->execute([$l['qty'], $l['cylinder_id']]);
      $pdo->prepare("UPDATE orders SET pay_status=IF(pay_status='paid','refunded',pay_status) WHERE id=?")->execute([$o['id']]);
    }
    $fresh = order_row($pdo, $o['id']);
    $pdo->commit();
  } catch (PDOException $ex) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    fail('Transition failed: ' . $ex->getMessage(), 500);
  }
  notify_user($pdo, $config, (int)$fresh['customer_id'], 'Order #' . $fresh['id'] . ' ' . $new, 'Status updated: ' . $new, ['order_id'=>(string)$fresh['id']]);
  if ($fresh['rider_id']) notify_user($pdo, $config, (int)$fresh['rider_id'], 'Order #' . $fresh['id'] . ' ' . $new, 'Delivery update', ['order_id'=>(string)$fresh['id']]);
  ok($fresh);
}
if (preg_match('#^/orders/(\d+)/assign$#', $path, $m) && $method === 'POST') {
  $me = require_auth($config); require_role($me, ['station','admin']);
  $b = body_json(); $rider = $int($b['rider_id'] ?? 0); if (!$rider) fail('rider_id required');
  $o = order_row($pdo, $m[1]); if (!$o) fail('Order not found', 404);
  if ($me['role'] === 'station') { $own = station_of_user($pdo, $me['sub']); if (!$own || (int)$own['id'] !== (int)$o['station_id']) fail('Not your station order', 403); }
  $s = $pdo->prepare("SELECT * FROM users WHERE id=? AND role_id=3"); $s->execute([$rider]); if (!$s->fetch()) fail('Rider not found', 404);
  if (!in_array($o['status'], ['accepted','assigned'], true)) fail('Order must be accepted first', 409);
  $pdo->prepare("UPDATE orders SET rider_id=?, status='assigned' WHERE id=?")->execute([$rider, $o['id']]);
  notify_user($pdo, $config, $rider, 'Delivery request #' . $o['id'], 'Tap to accept this delivery.', ['order_id'=>(string)$o['id']]);
  ok(order_row($pdo, $o['id']));
}
if (preg_match('#^/orders/(\d+)/track$#', $path, $m) && $method === 'GET') {
  $me = require_auth($config);
  $o = order_row($pdo, $m[1]); if (!$o) fail('Order not found', 404);
  if ($me['role'] === 'customer' && (int)$o['customer_id'] !== $me['sub']) fail('Forbidden', 403);
  $loc = null;
  if ($o['rider_id']) {
    $s = $pdo->prepare("SELECT lat,lng,created_at FROM rider_locations WHERE rider_id=? ORDER BY id DESC LIMIT 1");
    $s->execute([$o['rider_id']]); $loc = $s->fetch() ?: null;
    if ($loc) { $loc['lat']=(float)$loc['lat']; $loc['lng']=(float)$loc['lng']; }
  }
  ok(['order'=>$o,'rider_location'=>$loc]);
}

/* ---------------- rider ---------------- */
if ($path === '/rider/online' && $method === 'POST') {
  $me = require_auth($config); require_role($me, ['rider']); $b = body_json();
  $on = !empty($b['online']) ? 1 : 0;
  $pdo->prepare("UPDATE users SET is_online=? WHERE id=?")->execute([$on, $me['sub']]);
  ok(['is_online'=>(bool)$on]);
}
if ($path === '/rider/location' && $method === 'POST') {
  $me = require_auth($config); require_role($me, ['rider']); $b = body_json();
  if (!isset($b['lat']) || !isset($b['lng'])) fail('lat,lng required');
  $oid = isset($b['order_id']) && $b['order_id'] !== '' ? $int($b['order_id']) : null;
  $pdo->prepare("INSERT INTO rider_locations (rider_id,order_id,lat,lng) VALUES (?,?,?,?)")
      ->execute([$me['sub'], $oid, (float)$b['lat'], (float)$b['lng']]);
  $pdo->prepare("UPDATE users SET current_lat=?,current_lng=?,is_online=1 WHERE id=?")
      ->execute([(float)$b['lat'], (float)$b['lng'], $me['sub']]);
  ok(['saved'=>true]);
}
if ($path === '/riders/available' && $method === 'GET') {
  $me = require_auth($config); require_role($me, ['station','admin']);
  $s = $pdo->query("SELECT id,name,phone,current_lat,current_lng FROM users WHERE role_id=3 AND is_online=1 AND is_active=1");
  ok($s->fetchAll());
}

/* ---------------- reviews, complaints, payments ---------------- */
if ($path === '/reviews' && $method === 'POST') {
  $me = require_auth($config); require_role($me, ['customer']); $b = body_json();
  $rating = $int($b['rating'] ?? 0); if ($rating < 1 || $rating > 5) fail('rating 1-5 required');
  if (empty($b['station_id'])) fail('station_id required');
  $pdo->prepare("INSERT INTO reviews (customer_id,station_id,order_id,rider_id,rating,comment) VALUES (?,?,?,?,?,?)")
      ->execute([$me['sub'], $int($b['station_id']), !empty($b['order_id'])?$int($b['order_id']):null,
                 !empty($b['rider_id'])?$int($b['rider_id']):null, $rating, $b['comment'] ?? null]);
  $pdo->prepare("UPDATE stations SET rating_avg = (SELECT COALESCE(AVG(rating),0) FROM reviews WHERE station_id=stations.id) WHERE id=?")
      ->execute([$int($b['station_id'])]);
  ok(['id'=>(int)$pdo->lastInsertId()], 201);
}
if ($path === '/complaints' && $method === 'POST') {
  $me = require_auth($config); $b = body_json();
  if (empty($b['subject']) || empty($b['message'])) fail('subject and message required');
  $pdo->prepare("INSERT INTO complaints (user_id,order_id,subject,message) VALUES (?,?,?,?)")
      ->execute([$me['sub'], !empty($b['order_id'])?$int($b['order_id']):null, $b['subject'], $b['message']]);
  ok(['id'=>(int)$pdo->lastInsertId()], 201);
}
if ($path === '/payments/initiate' && $method === 'POST') {
  $me = require_auth($config); $b = body_json();
  $o = order_row($pdo, $int($b['order_id'] ?? 0)); if (!$o) fail('Order not found', 404);
  if ($me['role'] !== 'admin' && (int)$o['customer_id'] !== $me['sub']) fail('Forbidden', 403);
  $provider = in_array($b['provider'] ?? '', ['mtn_momo','orange_money'], true) ? $b['provider'] : fail('provider mtn_momo|orange_money required');
  ok(initiate_payment($config, $pdo, $o['id'], $provider, (float)$o['total'], $b['phone'] ?? ''));
}
if (preg_match('#^/payments/(\d+)/status$#', $path, $m) && $method === 'GET') {
  $me = require_auth($config);
  $s = $pdo->prepare("SELECT p.id,p.order_id,p.provider,p.amount,p.status,p.provider_ref,o.customer_id,o.station_id
                      FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.id=?");
  $s->execute([$m[1]]); $p = $s->fetch(); if (!$p) fail('Payment not found', 404);
  $isOwner   = (int)$p['customer_id'] === $me['sub'];
  $isStation = false;
  if ($me['role'] === 'station') { $own = station_of_user($pdo, $me['sub']); $isStation = $own && (int)$own['id'] === (int)$p['station_id']; }
  if (!$isOwner && !$isStation && $me['role'] !== 'admin') fail('Forbidden', 403);
  refresh_payment_status($config, $pdo, $p['id']); // live: poll provider, settle if finished
  $s = $pdo->prepare("SELECT p.id,p.order_id,p.provider,p.amount,p.status,p.provider_ref,p.raw_response FROM payments p WHERE p.id=?");
  $s->execute([$p['id']]); $p = $s->fetch();
  $raw = json_decode($p['raw_response'] ?? '', true);
  $p['simulated'] = is_array($raw) && !empty($raw['simulated']);
  unset($p['raw_response']);
  ok($p);
}

if ($path === '/payments/webhook' && $method === 'POST') {
  // MTN/Orange async notification. Verify by re-reading provider status — never
  // trust the callback body alone (spoofing would mark unpaid orders paid).
  $b = body_json();
  $ref = $b['reference_id'] ?? $b['provider_ref'] ?? $b['reference'] ?? '';
  if ($ref === '') fail('reference required');
  $s = $pdo->prepare("SELECT id FROM payments WHERE provider_ref=?"); $s->execute([$ref]);
  $pid = $s->fetchColumn(); if (!$pid) fail('Unknown reference', 404);
  $p = refresh_payment_status($config, $pdo, $pid);
  ok(['payment_id' => (int)$pid, 'status' => $p['status'] ?? 'pending']);
}
if (preg_match('#^/payments/(\d+)/simulate$#', $path, $m) && $method === 'POST') {
  $me = require_auth($config); $b = body_json();
  $s = $pdo->prepare("SELECT p.*,o.customer_id,o.station_id FROM payments p JOIN orders o ON o.id=p.order_id WHERE p.id=?");
  $s->execute([$m[1]]); $row = $s->fetch(); if (!$row) fail('Payment not found', 404);
  $isOwner = (int)$row['customer_id'] === $me['sub'];
  $own = station_of_user($pdo, $me['sub']);
  $isStation = $me['role'] === 'station' && $own && (int)$own['id'] === (int)$row['station_id'];
  if (!$isOwner && !$isStation && $me['role'] !== 'admin') fail('Forbidden', 403);
  $action = in_array($b['action'] ?? '', ['approve', 'reject'], true) ? $b['action'] : fail('action approve|reject required');
  // Only simulated (sandbox) payments can be settled this way — live ones end via provider poll/webhook.
  $isSim = strpos((string)$row['provider_ref'], '-SIM-') !== false || (isset($row['raw_response']) && strpos($row['raw_response'], '"simulated"') !== false);
  if (!$isSim) fail('Only simulated payments can be approved here', 409);
  $p = simulate_payment($pdo, (int)$row['id'], $action);
  ok(['payment_id' => (int)$p['id'], 'status' => $p['status'], 'order_id' => (int)$p['order_id'], 'provider' => $p['provider']]);
}
/* ---------------- admin ---------------- */
if (strpos($path, '/admin/') === 0) {
  $me = require_auth($config); require_role($me, ['admin']);
  if ($path === '/admin/stats' && $method === 'GET') {
    $q = function($sql) use ($pdo) { return $pdo->query($sql)->fetchColumn(); };
    ok([
      'users' => (int)$q("SELECT COUNT(*) FROM users"),
      'customers' => (int)$q("SELECT COUNT(*) FROM users WHERE role_id=1"),
      'stations_pending' => (int)$q("SELECT COUNT(*) FROM stations WHERE is_approved=0"),
      'stations' => (int)$q("SELECT COUNT(*) FROM stations"),
      'riders_online' => (int)$q("SELECT COUNT(*) FROM users WHERE role_id=3 AND is_online=1"),
      'orders' => (int)$q("SELECT COUNT(*) FROM orders"),
      'orders_today' => (int)$q("SELECT COUNT(*) FROM orders WHERE DATE(created_at)=CURDATE()"),
      'revenue_paid' => (float)$q("SELECT COALESCE(SUM(total),0) FROM orders WHERE pay_status='paid'"),
      'complaints_open' => (int)$q("SELECT COUNT(*) FROM complaints WHERE status='open'"),
    ]);
  }
  if ($path === '/admin/users' && $method === 'GET') {
    $s = $pdo->query("SELECT u.id,r.name AS role,u.name,u.phone,u.email,u.is_active,u.is_online,u.created_at FROM users u JOIN roles r ON r.id=u.role_id ORDER BY u.id DESC LIMIT 500");
    ok($s->fetchAll());
  }
  if ($path === '/admin/stations' && $method === 'GET') {
    $s = $pdo->query("SELECT * FROM stations ORDER BY id DESC"); ok($s->fetchAll());
  }
  if (preg_match('#^/admin/stations/(\d+)$#', $path, $m) && $method === 'PATCH') {
    $b = body_json();
    if (isset($b['is_approved'])) $pdo->prepare("UPDATE stations SET is_approved=? WHERE id=?")->execute([$b['is_approved']?1:0, $m[1]]);
    if (isset($b['is_open'])) $pdo->prepare("UPDATE stations SET is_open=? WHERE id=?")->execute([$b['is_open']?1:0, $m[1]]);
    ok(['updated'=>true]);
  }
  if (preg_match('#^/admin/users/(\d+)$#', $path, $m) && $method === 'PATCH') {
    $b = body_json();
    if (isset($b['is_active'])) $pdo->prepare("UPDATE users SET is_active=? WHERE id=?")->execute([$b['is_active']?1:0, $m[1]]);
    ok(['updated'=>true]);
  }
  if ($path === '/admin/orders' && $method === 'GET') {
    $s = $pdo->query("SELECT o.id,o.status,o.total,o.pay_status,o.station_id,o.customer_id,o.rider_id,o.created_at,u.name AS customer FROM orders o JOIN users u ON u.id=o.customer_id ORDER BY o.id DESC LIMIT 200");
    ok($s->fetchAll());
  }
  if ($path === '/admin/complaints' && $method === 'GET') {
    $s = $pdo->query("SELECT c.*, u.name AS user_name FROM complaints c JOIN users u ON u.id=c.user_id ORDER BY c.id DESC LIMIT 200");
    ok($s->fetchAll());
  }
  if (preg_match('#^/admin/complaints/(\d+)$#', $path, $m) && $method === 'PATCH') {
    $b = body_json();
    $st = in_array($b['status'] ?? '', ['open','in_progress','resolved','closed'], true) ? $b['status'] : fail('Invalid status');
    $pdo->prepare("UPDATE complaints SET status=? WHERE id=?")->execute([$st, $m[1]]);
    ok(['updated'=>true]);
  }
  fail('Unknown admin route', 404);
}
fail('Not found: ' . $method . ' ' . $path, 404);

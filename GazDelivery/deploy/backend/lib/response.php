<?php
// Tiny JSON response + JWT helpers (HS256, no libraries).
function send_json($data, $code = 200) {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($data);
  exit;
}
function ok($data = null, $code = 200) { send_json(['success' => true, 'data' => $data], $code); }
function fail($msg, $code = 400) { send_json(['success' => false, 'error' => $msg], $code); }

function b64url_enc($bin) { return rtrim(strtr(base64_encode($bin), '+/', '-_'), '='); }
function b64url_dec($s) { $s = strtr($s, '-_', '+/'); $pad = strlen($s) % 4; if ($pad) $s .= str_repeat('=', 4 - $pad); return base64_decode($s); }

function jwt_encode(array $payload, $secret) {
  $h = b64url_enc(json_encode(['alg'=>'HS256','typ'=>'JWT']));
  $p = b64url_enc(json_encode($payload));
  $sig = b64url_enc(hash_hmac('sha256', "$h.$p", $secret, true));
  return "$h.$p.$sig";
}
function jwt_decode($token, $secret) {
  $parts = explode('.', $token); if (count($parts) !== 3) return null;
  [$h, $p, $s] = $parts;
  $expect = b64url_enc(hash_hmac('sha256', "$h.$p", $secret, true));
  if (!hash_equals($expect, $s)) return null;
  $payload = json_decode(b64url_dec($p), true);
  if (!$payload || (isset($payload['exp']) && $payload['exp'] < time())) return null;
  return $payload;
}
function bearer_token() {
  // Apache on Windows often strips Authorization before PHP sees it.
  $h = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
  if (!$h && function_exists('getallheaders')) { foreach (getallheaders() as $k => $v) { if (strtolower($k) === 'authorization') { $h = $v; break; } } }
  if (preg_match('/Bearer\s+(.+)/i', $h, $m)) return trim($m[1]);
  return $_SERVER['HTTP_X_AUTH_TOKEN'] ?? '';
}
function require_auth($config) {
  $user = jwt_decode(bearer_token(), $config['jwt_secret']);
  if (!$user) fail('Unauthenticated', 401);
  return $user; // ['sub'=>userId,'role'=>name,'name'=>..]
}
function require_role($user, array $roles) {
  if (!in_array($user['role'] ?? '', $roles, true)) fail('Forbidden for role ' . ($user['role'] ?? '?'), 403);
}
function body_json() {
  $raw = file_get_contents('php://input');
  if ($raw === '' || $raw === false) return [];
  $j = json_decode($raw, true);
  return is_array($j) ? $j : [];
}
function fcm_access_token($config) {
  // Mint an OAuth2 access token from a Firebase service-account JSON key.
  $key = $config['fcm_service_account'] ?? null;
  if (!$key) return null;
  if (is_string($key) && is_file($key)) $key = json_decode(file_get_contents($key), true);
  if (!is_array($key) || empty($key['client_email']) || empty($key['private_key'])) return null;
  $now = time();
  $jwt = b64url_enc(json_encode(['alg' => 'RS256', 'typ' => 'JWT']))
       . '.' . b64url_enc(json_encode([
           'iss' => $key['client_email'], 'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
           'aud' => 'https://oauth2.googleapis.com/token', 'exp' => $now + 3600, 'iat' => $now,
         ]));
  $pk = openssl_pkey_get_private($key['private_key']);
  if (!$pk) return null;
  $sig = ''; openssl_sign($jwt, $sig, $pk, OPENSSL_ALGO_SHA256);
  $jwt .= '.' . b64url_enc($sig);
  $ch = curl_init('https://oauth2.googleapis.com/token');
  curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POSTFIELDS => http_build_query(['grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => $jwt]),
    CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded']]);
  $raw = curl_exec($ch); curl_close($ch);
  $j = $raw ? json_decode($raw, true) : null;
  return $j['access_token'] ?? null;
}
function fcm_send($config, $token, $title, $body, $data = []) {
  if (empty($token)) return false;
  $flat = [];
  foreach (array_merge($data, ['title' => $title, 'body' => $body]) as $k => $v) $flat[$k] = (string)$v;
  $msg = ['token' => $token, 'priority' => 'high',
          'notification' => ['title' => $title, 'body' => $body], 'data' => $flat];
  // Preferred: FCM HTTP v1 (OAuth2 + project id).
  $project = $config['fcm_project_id'] ?? '';
  if (!empty($config['fcm_service_account']) && $project) {
    $at = fcm_access_token($config);
    if (!$at) return false;
    $ch = curl_init('https://fcm.googleapis.com/v1/projects/' . urlencode($project) . '/messages:send');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,
      CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $at, 'Content-Type: application/json'],
      CURLOPT_POSTFIELDS => json_encode(['message' => $msg])]);
    $raw = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); curl_close($ch);
    if ($code === 404) { error_log('FCM: token not found / unregistered for project ' . $project); return 'invalid_token'; }
    if ($code >= 200 && $code < 300) return true;
    error_log('FCM: send failed HTTP ' . $code . ' - ' . substr((string)$raw, 0, 300));
    return false;
  }
  // Legacy server-key API was shut down by Google in 2024: a request here
  // would be rejected, so we intentionally do NOT call it. Instead we log a
  // clear warning so misconfiguration is visible in the PHP error log.
  if (!empty($config['fcm_service_account']) || !empty($config['fcm_project_id'])) {
    error_log('FCM: service_account/project_id partially configured - both are required for HTTP v1');
  } elseif (!empty($config['fcm_server_key'])) {
    error_log('FCM: only legacy fcm_server_key set (shut down by Google in 2024) - configure fcm_service_account + fcm_project_id for HTTP v1');
  }
  return false;
}

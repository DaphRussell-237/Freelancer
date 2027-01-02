<?php
// Payment initiation + status polling for MTN MoMo Collection and Orange Money (Cameroon).
// SANDBOX (no credentials): simulated auto-approval. LIVE MTN: OAuth token -> requesttopay
// (X-Reference-Id UUID, X-Target-Environment, Ocp-Apim-Subscription-Key), async, confirmed
// by polling requesttopay/{ref} or optional callback. LIVE Orange: OAuth2 -> create payment,
// confirmed by status polling / notification. Order stays pay_status='pending' until SUCCESSFUL.

function http_json($method, $url, $headers, $body = null, $timeout = 20) {
  $ch = curl_init($url);
  $opts = [CURLOPT_RETURNTRANSFER => true, CURLOPT_CUSTOMREQUEST => $method,
           CURLOPT_HTTPHEADER => $headers, CURLOPT_TIMEOUT => $timeout, CURLOPT_CONNECTTIMEOUT => 10];
  if ($body !== null) $opts[CURLOPT_POSTFIELDS] = is_string($body) ? $body : json_encode($body);
  curl_setopt_array($ch, $opts);
  $raw = curl_exec($ch);
  $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
  $err = curl_error($ch);
  curl_close($ch);
  return ['code' => $code, 'raw' => $raw === false ? '' : $raw,
          'json' => ($raw && ($j = json_decode($raw, true)) && is_array($j)) ? $j : [], 'error' => $err];
}
function oauth_cache_get($key) {
  $f = __DIR__ . '/../cache/' . preg_replace('/[^a-z0-9_]/i', '_', $key) . '.json';
  if (!is_file($f)) return null;
  $d = json_decode(file_get_contents($f), true);
  if (!$d || empty($d['token']) || ($d['exp'] ?? 0) < time() + 60) return null;
  return $d['token'];
}
function oauth_cache_put($key, $token, $ttl) {
  $dir = __DIR__ . '/../cache/';
  if (!is_dir($dir)) @mkdir($dir, 0775, true);
  file_put_contents($dir . preg_replace('/[^a-z0-9_]/i', '_', $key) . '.json', json_encode(['token' => $token, 'exp' => time() + max(60, $ttl)]), LOCK_EX);
}
function mtn_access_token(array $config) {
  $m = $config['mtn'] ?? [];
  if ($c = oauth_cache_get('mtn_token')) return $c;
  $r = http_json('POST', rtrim($m['base'] ?? 'https://sandbox.momodeveloper.mtn.com', '/') . '/collection/token/', [
    'Authorization: Basic ' . base64_encode(($m['api_user'] ?? '') . ':' . ($m['api_key'] ?? '')),
    'Ocp-Apim-Subscription-Key: ' . ($m['subscription_key'] ?? ''),
    'Content-Type: application/json',
  ], '');
  if ($r['code'] < 200 || $r['code'] >= 300 || empty($r['json']['access_token'])) throw new RuntimeException('MTN token failed HTTP ' . $r['code'] . ' ' . $r['raw']);
  oauth_cache_put('mtn_token', $r['json']['access_token'], (int)($r['json']['expires_in'] ?? 3600) - 120);
  return $r['json']['access_token'];
}
function orange_access_token(array $config) {
  $o = $config['orange'] ?? [];
  if ($c = oauth_cache_get('orange_token')) return $c;
  $r = http_json('POST', rtrim($o['base'] ?? 'https://api-sandbox.orange.com', '/') . '/om/v1/oauth/token', [
    'Authorization: Basic ' . base64_encode(($o['client_id'] ?? '') . ':' . ($o['client_secret'] ?? '')),
    'Content-Type: application/x-www-form-urlencoded',
  ], 'grant_type=client_credentials');
  if ($r['code'] < 200 || $r['code'] >= 300 || empty($r['json']['access_token'])) throw new RuntimeException('Orange token failed HTTP ' . $r['code'] . ' ' . $r['raw']);
  oauth_cache_put('orange_token', $r['json']['access_token'], (int)($r['json']['expires_in'] ?? 3600) - 120);
  return $r['json']['access_token'];
}
function initiate_payment(array $config, PDO $pdo, $orderId, $provider, $amount, $phone) {
  $stmt = $pdo->prepare("INSERT INTO payments (order_id, provider, amount, phone, status) VALUES (?,?,?,?, 'pending')");
  $stmt->execute([$orderId, $provider, $amount, $phone]);
  $pid = (int)$pdo->lastInsertId();
  $mtnLive = $provider === 'mtn_momo' && !empty($config['mtn']['api_key']) && !empty($config['mtn']['api_user']);
  $orangeLive = $provider === 'orange_money' && !empty($config['orange']['client_secret']) && !empty($config['orange']['client_id']);
  if (!$mtnLive && !$orangeLive) {
    // Realistic SIMULATION: payment starts PENDING (like a real USSD prompt).
    // The customer "approves" or "rejects" in the app prompt
    // (POST /payments/:id/simulate {action:approve|reject}), which settles it.
    $ref = strtoupper($provider === 'mtn_momo' ? 'MTNMO' : 'OM') . '-SIM-' . $pid;
    $sim = ['simulated' => true, 'provider_label' => $provider === 'mtn_momo' ? 'MTN Mobile Money' : 'Orange Money',
            'prompt' => 'SIMULATED prompt — approve or reject in the app', 'created_at' => date('c')];
    $pdo->prepare("UPDATE payments SET provider_ref=?, status='pending', raw_response=? WHERE id=?")->execute([$ref, json_encode($sim), $pid]);
    $pdo->prepare("UPDATE orders SET pay_status='pending', pay_ref=? WHERE id=?")->execute([$ref, $orderId]);
    return ['payment_id' => $pid, 'provider_ref' => $ref, 'status' => 'pending', 'sandbox' => true, 'simulated' => true,
            'provider_label' => $sim['provider_label'], 'prompt' => $sim['prompt']];
  }
  try {
    if ($provider === 'mtn_momo') {
      $m = $config['mtn'];
      $ref = sprintf('%08x-%04x-%04x-%04x-%012x', mt_rand(), mt_rand(0, 65535), mt_rand(0, 65535), mt_rand(0, 65535), mt_rand(0, 281474976710655));
      $headers = [
        'Authorization: Bearer ' . mtn_access_token($config),
        'X-Reference-Id: ' . $ref,
        'X-Target-Environment: ' . ($m['target_environment'] ?? 'sandbox'),
        'Ocp-Apim-Subscription-Key: ' . ($m['subscription_key'] ?? ''),
        'Content-Type: application/json',
      ];
      if (!empty($config['callback_url'])) $headers[] = 'X-Callback-Url: ' . $config['callback_url'];
      $body = [
        'amount' => number_format((float)$amount, 2, '.', ''),
        'currency' => $m['currency'] ?? 'XAF',
        'externalId' => (string)$orderId,
        'payer' => ['partyIdType' => 'MSISDN', 'partyId' => preg_replace('/\D+/', '', $phone)],
        'payerMessage' => 'GazDelivery order #' . $orderId,
        'payeeNote' => 'GazDelivery',
      ];
      $r = http_json('POST', rtrim($m['base'], '/') . '/collection/v1_0/requesttopay', $headers, $body);
      $accepted = in_array($r['code'], [200, 201, 202], true);
      $pdo->prepare("UPDATE payments SET provider_ref=?, status=?, raw_response=? WHERE id=?")->execute([$ref, $accepted ? 'pending' : 'failed', $r['raw'], $pid]);
      if ($accepted) {
        $pdo->prepare("UPDATE orders SET pay_status='pending', pay_ref=? WHERE id=?")->execute([$ref, $orderId]);
        return ['payment_id' => $pid, 'provider_ref' => $ref, 'status' => 'pending'];
      }
      return ['payment_id' => $pid, 'provider_ref' => $ref, 'status' => 'failed', 'error' => 'MTN rejected request HTTP ' . $r['code']];
    }
    $o = $config['orange'];
    $ref = 'GAZ' . $pid . '-' . strtoupper(substr(md5($pid . microtime(true)), 0, 8));
    $body = [
      'merchant_key' => $o['merchant_key'] ?? '',
      'currency' => $o['currency'] ?? 'XAF',
      'amount' => (int)round((float)$amount),
      'reference' => $ref,
      'order_id' => (string)$orderId,
      'return_url' => $config['callback_url'] ?? '',
      'notification_url' => $config['callback_url'] ?? '',
      'customer_phone' => preg_replace('/\D+/', '', $phone),
    ];
    $r = http_json('POST', rtrim($o['base'], '/') . '/om/v1/payments', [
      'Authorization: Bearer ' . orange_access_token($config),
      'Content-Type: application/json',
    ], $body);
    $accepted = in_array($r['code'], [200, 201, 202], true);
    $redirect = $r['json']['payment_url'] ?? ($r['json']['redirect_url'] ?? null);
    $pdo->prepare("UPDATE payments SET provider_ref=?, status=?, raw_response=? WHERE id=?")->execute([$ref, $accepted ? 'pending' : 'failed', $r['raw'], $pid]);
    if ($accepted) {
      $pdo->prepare("UPDATE orders SET pay_status='pending', pay_ref=? WHERE id=?")->execute([$ref, $orderId]);
      return ['payment_id' => $pid, 'provider_ref' => $ref, 'status' => 'pending', 'payment_url' => $redirect];
    }
    return ['payment_id' => $pid, 'provider_ref' => $ref, 'status' => 'failed', 'error' => 'Orange rejected request HTTP ' . $r['code']];
  } catch (Throwable $e) {
    $pdo->prepare("UPDATE payments SET status='failed', raw_response=? WHERE id=?")->execute([substr($e->getMessage(), 0, 500), $pid]);
    return ['payment_id' => $pid, 'status' => 'failed', 'error' => $e->getMessage()];
  }
}
function refresh_payment_status(array $config, PDO $pdo, $paymentId) {
  $s = $pdo->prepare("SELECT * FROM payments WHERE id=?"); $s->execute([$paymentId]); $p = $s->fetch();
  if (!$p || $p['status'] !== 'pending') return $p;
  try {
    if ($p['provider'] === 'mtn_momo' && !empty($config['mtn']['api_key'])) {
      $m = $config['mtn'];
      $r = http_json('GET', rtrim($m['base'], '/') . '/collection/v1_0/requesttopay/' . rawurlencode($p['provider_ref']), [
        'Authorization: Bearer ' . mtn_access_token($config),
        'X-Target-Environment: ' . ($m['target_environment'] ?? 'sandbox'),
        'Ocp-Apim-Subscription-Key: ' . ($m['subscription_key'] ?? ''),
      ]);
      $st = strtoupper($r['json']['status'] ?? '');
      if ($st === 'SUCCESSFUL') {
        $pdo->prepare("UPDATE payments SET status='paid', raw_response=? WHERE id=?")->execute([$r['raw'], $paymentId]);
        $pdo->prepare("UPDATE orders SET pay_status='paid' WHERE id=?")->execute([$p['order_id']]);
      } elseif ($st === 'FAILED' || $st === 'REJECTED') {
        $pdo->prepare("UPDATE payments SET status='failed', raw_response=? WHERE id=?")->execute([$r['raw'], $paymentId]);
        $pdo->prepare("UPDATE orders SET pay_status='failed' WHERE id=?")->execute([$p['order_id']]);
      }
    } elseif ($p['provider'] === 'orange_money' && !empty($config['orange']['client_secret'])) {
      $o = $config['orange'];
      $r = http_json('GET', rtrim($o['base'], '/') . '/om/v1/payments/' . rawurlencode($p['provider_ref']) . '/status', [
        'Authorization: Bearer ' . orange_access_token($config),
        'Content-Type: application/json',
      ]);
      $st = strtoupper($r['json']['status'] ?? ($r['json']['tx_status'] ?? ''));
      if (in_array($st, ['SUCCESS', 'SUCCESSFUL', 'PAID', 'COMPLETED'], true)) {
        $pdo->prepare("UPDATE payments SET status='paid', raw_response=? WHERE id=?")->execute([$r['raw'], $paymentId]);
        $pdo->prepare("UPDATE orders SET pay_status='paid' WHERE id=?")->execute([$p['order_id']]);
      } elseif (in_array($st, ['FAILED', 'ERROR', 'CANCELLED', 'EXPIRED'], true)) {
        $pdo->prepare("UPDATE payments SET status='failed', raw_response=? WHERE id=?")->execute([$r['raw'], $paymentId]);
        $pdo->prepare("UPDATE orders SET pay_status='failed' WHERE id=?")->execute([$p['order_id']]);
      }
    }
  } catch (Throwable $ignored) { /* next poll retries */ }
  $s = $pdo->prepare("SELECT * FROM payments WHERE id=?"); $s->execute([$paymentId]);
  return $s->fetch();
}
function simulate_payment(PDO $pdo, $paymentId, $action) {
  $s = $pdo->prepare("SELECT * FROM payments WHERE id=?"); $s->execute([$paymentId]); $p = $s->fetch();
  if (!$p) return null;
  if ($p['status'] !== 'pending') return $p;
  $prev = json_decode($p['raw_response'] ?: '{}', true); if (!is_array($prev)) $prev = [];
  if ($action === 'approve') {
    $done = array_merge($prev, ['simulated' => true, 'decision' => 'approved']);
    $pdo->prepare("UPDATE payments SET status='paid', raw_response=? WHERE id=?")->execute([json_encode($done), $paymentId]);
    $pdo->prepare("UPDATE orders SET pay_status='paid' WHERE id=?")->execute([$p['order_id']]);
  } elseif ($action === 'reject') {
    $done = array_merge($prev, ['simulated' => true, 'decision' => 'rejected']);
    $pdo->prepare("UPDATE payments SET status='failed', raw_response=? WHERE id=?")->execute([json_encode($done), $paymentId]);
    $pdo->prepare("UPDATE orders SET pay_status='failed' WHERE id=?")->execute([$p['order_id']]);
  } else { return $p; }
  $s = $pdo->prepare("SELECT * FROM payments WHERE id=?"); $s->execute([$paymentId]);
  return $s->fetch();
}

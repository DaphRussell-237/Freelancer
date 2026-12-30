<?php
require_once __DIR__ . '/../includes/auth.php';

$action = qparam('action', 'login');

function valid_new_password(string $p): void {
    if (strlen($p) < 10) json_err('Password must be at least 10 characters', 422);
}

if ($action === 'login') {
    require_method('POST');
    $d = body_json();
    $email = trim((string)($d['email'] ?? ''));
    $pass  = (string)($d['password'] ?? '');
    if ($email === '' || $pass === '') json_err('Email and password required', 422);
    if (!valid_email($email)) json_err('Invalid credentials', 401);

    $stmt = db()->prepare("SELECT * FROM users WHERE email = :e LIMIT 1");
    $stmt->execute([':e' => $email]);
    $row = $stmt->fetch();
    if (!$row) {
        // Dummy verify to keep timing comparable (avoid user enumeration).
        password_verify($pass, '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.Imm');
        audit_log('LOGIN_FAILED', null, null, ['email' => $email]);
        json_err('Invalid credentials', 401);
    }
    $u = $row;
    if ($u['locked_until'] && strtotime($u['locked_until']) > time()) {
        json_err('Account temporarily locked', 423);
    }
    if (!password_verify($pass, $u['password_hash'])) {
        db()->prepare("UPDATE users SET failed_attempts = failed_attempts + 1 WHERE id = :u")->execute([':u' => $u['id']]);
        if ((int)$u['failed_attempts'] + 1 >= 5) {
            db()->prepare("UPDATE users SET locked_until = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 15 MINUTE) WHERE id = :u")
                ->execute([':u' => $u['id']]);
        }
        audit_log('LOGIN_FAILED', 'user', $u['id'], ['email' => $email]);
        json_err('Invalid credentials', 401);
    }
    if ($u['status'] !== 'active' && $u['status'] !== 'invited') json_err('Account not active', 403);
    if ($u['status'] === 'invited') {
        // First login with temp password: activate + force change below.
        db()->prepare("UPDATE users SET status='active' WHERE id=:u")->execute([':u' => $u['id']]);
    }

    db()->prepare("UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login = UTC_TIMESTAMP() WHERE id = :u")
        ->execute([':u' => $u['id']]);
    $sess = issue_session($u['id']);
    audit_log('SIGNIN_SUCCESS', 'user', $u['id'], ['role' => $u['role_code']]);
    json_out([
        'user' => [
            'id' => $u['id'], 'email' => $u['email'], 'name' => $u['full_name'],
            'role' => $u['role_code'], 'school_id' => $u['school_id'],
            'must_change_password' => (bool)(int)($u['must_change_password'] ?? 0),
        ],
        'session' => $sess,
    ]);
}

if ($action === 'change_password') {
    require_method('POST');
    $u = auth_required();
    $d = body_json();
    $cur = (string)($d['current_password'] ?? '');
    $new = (string)($d['new_password'] ?? '');
    valid_new_password($new);
    $stmt = db()->prepare("SELECT password_hash FROM users WHERE id = :i");
    $stmt->execute([':i' => $u['id']]);
    $hash = $stmt->fetchColumn();
    if (!password_verify($cur, (string)$hash)) json_err('Current password incorrect', 401);
    db()->prepare("UPDATE users SET password_hash=:h, must_change_password=0 WHERE id=:i")
        ->execute([':h' => password_hash($new, PASSWORD_BCRYPT), ':i' => $u['id']]);
    invalidate_all_sessions($u['id']);
    $sess = issue_session($u['id']);
    audit_log('PASSWORD_CHANGED', 'user', $u['id']);
    json_out(['ok' => true, 'session' => $sess]);
}

if ($action === 'logout') {
    require_method('POST');
    $hdr = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (stripos($hdr, 'Bearer ') === 0) invalidate_session(substr($hdr, 7));
    json_out(['ok' => true]);
}

if ($action === 'me') {
    $u = auth_required();
    $perms = db()->prepare("SELECT permission_code FROM role_permissions WHERE role_code = :r");
    $perms->execute([':r' => $u['role']]);
    $codes = array_column($perms->fetchAll(), 'permission_code');
    json_out(['user' => $u, 'permissions' => $codes]);
}

if ($action === 'request_reset') {
    require_method('POST');
    $d = body_json();
    $email = trim((string)($d['email'] ?? ''));
    if ($email !== '' && valid_email($email)) {
        $stmt = db()->prepare("SELECT id FROM users WHERE email = :e LIMIT 1");
        $stmt->execute([':e' => $email]);
        $uid = $stmt->fetchColumn();
        if ($uid) {
            $raw = bin2hex(random_bytes(32));
            db()->prepare("DELETE FROM password_reset_tokens WHERE user_id = :u")->execute([':u' => $uid]);
            db()->prepare("INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES (:i,:u,:h,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR))")
                ->execute([':i' => uuid(), ':u' => $uid, ':h' => hash_token($raw)]);
            // Production: email $raw link. Never return/log the raw token in the response.
        }
    }
    audit_log('PASSWORD_RESET_REQUESTED', 'user', null, ['email' => $email]);
    json_out(['ok' => true, 'message' => 'If the account exists, a reset link has been sent.']);
}

if ($action === 'reset') {
    require_method('POST');
    $d = body_json();
    $token = trim((string)($d['token'] ?? ''));
    $new = (string)($d['new_password'] ?? '');
    valid_new_password($new);
    if ($token === '') json_err('token required', 422);
    $stmt = db()->prepare("SELECT * FROM password_reset_tokens WHERE token_hash = :h AND used_at IS NULL LIMIT 1");
    $stmt->execute([':h' => hash_token($token)]);
    $row = $stmt->fetch();
    if (!$row || strtotime((string)$row['expires_at']) < time()) json_err('Reset link invalid or expired', 400);
    db()->prepare("UPDATE users SET password_hash=:h, must_change_password=0, failed_attempts=0, locked_until=NULL, status='active' WHERE id=:u")
        ->execute([':h' => password_hash($new, PASSWORD_BCRYPT), ':u' => $row['user_id']]);
    db()->prepare("UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP() WHERE id=:i")->execute([':i' => $row['id']]);
    invalidate_all_sessions($row['user_id']);
    audit_log('PASSWORD_RESET_COMPLETED', 'user', $row['user_id']);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

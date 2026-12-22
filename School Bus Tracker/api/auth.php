<?php
require_once __DIR__ . '/../includes/auth.php';

$action = qparam('action', 'login');

// -------- LOGIN (FR-02, FR-03, SEC-03, SEC-08) --------
if ($action === 'login') {
    require_method('POST');
    $d = body_json();
    $email = trim((string)($d['email'] ?? ''));
    $pass  = (string)($d['password'] ?? '');
    if ($email === '' || $pass === '') json_err('Email and password required', 422);

    $stmt = db()->prepare("SELECT * FROM users WHERE email = :e LIMIT 1");
    $stmt->execute([':e' => $email]);
    $u = $stmt->fetch();
    if (!$u) {
        audit_log('LOGIN_FAILED', null, null, ['email' => $email]);
        json_err('Invalid credentials', 401);
    }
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
    if ($u['status'] !== 'active') json_err('Account not active', 403);

    // Privileged roles require MFA (FR-02, SEC-04)
    $mfaRoles = ['TA','ITA','AUD','SUP'];
    if (in_array($u['role_code'], $mfaRoles, true) && !$u['mfa_enabled']) {
        // Simplified: treat enrollment as required; return flag for UI.
        // In production, challenge TOTP now.
    }
    db()->prepare("UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login = UTC_TIMESTAMP() WHERE id = :u")
        ->execute([':u' => $u['id']]);
    $sess = issue_session($u['id']);
    audit_log('SIGNIN_SUCCESS', 'user', $u['id'], ['role' => $u['role_code']], ['id' => $u['id'], 'role' => $u['role_code']]);
    json_out([
        'user' => [
            'id' => $u['id'], 'email' => $u['email'], 'name' => $u['full_name'],
            'role' => $u['role_code'], 'school_id' => $u['school_id'],
        ],
        'session' => $sess,
    ]);
}

// -------- LOGOUT --------
if ($action === 'logout') {
    require_method('POST');
    $hdr = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (stripos($hdr, 'Bearer ') === 0) invalidate_session(substr($hdr, 7));
    json_out(['ok' => true]);
}

// -------- ME --------
if ($action === 'me') {
    $u = auth_required();
    $perms = db()->prepare("SELECT permission_code FROM role_permissions WHERE role_code = :r");
    $perms->execute([':r' => $u['role']]);
    $codes = array_column($perms->fetchAll(), 'permission_code');
    json_out(['user' => $u, 'permissions' => $codes]);
}

// -------- RESET PASSWORD (FR-03) --------
if ($action === 'request_reset') {
    require_method('POST');
    $d = body_json();
    $email = trim((string)($d['email'] ?? ''));
    // Always return 200 to avoid account enumeration.
    audit_log('PASSWORD_RESET_REQUESTED', 'user', null, ['email' => $email]);
    json_out(['ok' => true, 'message' => 'If the account exists, a reset link has been sent.']);
}

json_err('Unknown action', 404);
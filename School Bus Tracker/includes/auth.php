<?php
declare(strict_types=1);
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/audit.php';

/** Returns authenticated user or 401. Enforces session token, status, tenant. */
function auth_required(): array {
    $hdr = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (stripos($hdr, 'Bearer ') !== 0) {
        json_err('Missing bearer token', 401);
    }
    $token = substr($hdr, 7);
    $stmt = db()->prepare("
        SELECT u.*, s.token AS s_token, s.expires_at
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = :t
    ");
    $stmt->execute([':t' => $token]);
    $row = $stmt->fetch();
    if (!$row || strtotime($row['expires_at']) < time()) {
        json_err('Invalid or expired session', 401);
    }
    if ($row['status'] !== 'active') {
        json_err('Account not active', 403);
    }
    $u = [
        'id'       => $row['id'],
        'tenant_id'=> $row['tenant_id'],
        'school_id'=> $row['school_id'],
        'email'    => $row['email'],
        'name'     => $row['full_name'],
        'role'     => $row['role_code'],
        'phone'    => $row['phone'],
    ];
    $GLOBALS['AUTH_USER'] = $u;
    return $u;
}

function has_permission(string $code): bool {
    $u = $GLOBALS['AUTH_USER'] ?? null;
    if (!$u) return false;
    $stmt = db()->prepare("SELECT 1 FROM role_permissions WHERE role_code=:r AND permission_code=:p");
    $stmt->execute([':r' => $u['role'], ':p' => $code]);
    return (bool)$stmt->fetchColumn();
}

function require_permission(string $code): void {
    if (!has_permission($code)) {
        json_err('Forbidden', 403);
    }
}

function require_any_permission(array $codes): void {
    foreach ($codes as $c) if (has_permission($c)) return;
    json_err('Forbidden', 403);
}

/** Issue a session token; invalidates prior sessions when resetting. */
function issue_session(string $userId): array {
    $token = bin2hex(random_bytes(32));
    $ttl   = 60 * 60 * 8; // 8h default
    db()->prepare("INSERT INTO sessions (token,user_id,ip,user_agent,expires_at) VALUES (:t,:u,:ip,:ua,:e)")
        ->execute([
            ':t' => $token, ':u' => $userId,
            ':ip' => client_ip(), ':ua' => user_agent(),
            ':e' => gmdate('Y-m-d H:i:s', time() + $ttl),
        ]);
    return ['token' => $token, 'expires_at' => gmdate('c', time() + $ttl)];
}

function invalidate_all_sessions(string $userId): void {
    db()->prepare("DELETE FROM sessions WHERE user_id = :u")->execute([':u' => $userId]);
}

function invalidate_session(string $token): void {
    db()->prepare("DELETE FROM sessions WHERE token = :t")->execute([':t' => $token]);
}
<?php
declare(strict_types=1);
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/audit.php';

/** Returns authenticated user or 401. Session tokens are stored SHA-256 hashed. */
function auth_required(): array {
    $hdr = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? '');
    if (stripos($hdr, 'Bearer ') !== 0) {
        json_err('Missing bearer token', 401);
    }
    $raw = trim(substr($hdr, 7));
    if ($raw === '') json_err('Missing bearer token', 401);
    $hash = hash_token($raw);
    $stmt = db()->prepare("
        SELECT u.*, s.token AS s_token, s.expires_at
        FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = :t
    ");
    $stmt->execute([':t' => $hash]);
    $row = $stmt->fetch();
    if (!$row || strtotime((string)$row['expires_at']) < time()) {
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
        'must_change_password' => isset($row['must_change_password']) ? (int)$row['must_change_password'] : 0,
    ];
    $GLOBALS['AUTH_USER'] = $u;
    return $u;
}

function auth_user_or_null(): ?array {
    try { return auth_required(); } catch (Throwable $e) { return null; }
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

/** Issue a session: raw token returned once to client; only its SHA-256 hash is stored. */
function issue_session(string $userId): array {
    $raw = bin2hex(random_bytes(32));
    $hash = hash_token($raw);
    $ttl   = 60 * 60 * 8;
    db()->prepare("INSERT INTO sessions (token,user_id,ip,user_agent,expires_at) VALUES (:t,:u,:ip,:ua,:e)")
        ->execute([
            ':t' => $hash, ':u' => $userId,
            ':ip' => client_ip(), ':ua' => user_agent(),
            ':e' => gmdate('Y-m-d H:i:s', time() + $ttl),
        ]);
    return ['token' => $raw, 'expires_at' => gmdate('c', time() + $ttl)];
}

function invalidate_all_sessions(string $userId): void {
    db()->prepare("DELETE FROM sessions WHERE user_id = :u")->execute([':u' => $userId]);
}

function invalidate_session(string $rawToken): void {
    db()->prepare("DELETE FROM sessions WHERE token = :t")->execute([':t' => hash_token($rawToken)]);
}

/** Verify a uuid belongs to the caller's school; 404 otherwise. Returns the row. */
function school_row(string $table, string $id, string $schoolId): array {
    $allowed = ['schools','buses','drivers','routes','students','trips','seat_reservations','incidents','alerts'];
    if (!in_array($table, $allowed, true)) json_err('Invalid table', 400);
    $stmt = db()->prepare("SELECT * FROM $table WHERE id = :i AND school_id = :s");
    $stmt->execute([':i' => $id, ':s' => $schoolId]);
    $row = $stmt->fetch();
    if (!$row) json_err('Not found', 404);
    return $row;
}

/** Student record linked to the authenticated STU user (for scoped views). */
function own_student(array $u): ?array {
    if (($u['role'] ?? '') !== 'STU') return null;
    $stmt = db()->prepare("SELECT * FROM students WHERE user_id = :uid LIMIT 1");
    $stmt->execute([':uid' => $u['id']]);
    $row = $stmt->fetch();
    return $row ?: null;
}

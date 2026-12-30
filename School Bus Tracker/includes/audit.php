<?php
declare(strict_types=1);
require_once __DIR__ . '/helpers.php';

/** Immutable audit writer. Actor defaults to the authenticated user when available. */
function audit_log(string $action, ?string $entityType = null, ?string $entityId = null, array $detail = [], ?array $actor = null): void {
    if ($actor === null) {
        $actor = $GLOBALS['AUTH_USER'] ?? null;
    }
    // Never audit secrets.
    foreach (['password','password_hash','temp_password','token','new_password'] as $k) {
        unset($detail[$k]);
    }
    $stmt = db()->prepare("
        INSERT INTO audit_log (actor_user_id, actor_role, action, entity_type, entity_id, detail, ip, user_agent, occurred_at)
        VALUES (:uid,:role,:action,:et,:eid,:detail,:ip,:ua,:ts)
    ");
    $stmt->execute([
        ':uid'    => $actor['id'] ?? null,
        ':role'   => $actor['role'] ?? null,
        ':action' => $action,
        ':et'     => $entityType,
        ':eid'    => $entityId,
        ':detail' => $detail ? json_encode($detail, JSON_UNESCAPED_UNICODE) : null,
        ':ip'     => client_ip(),
        ':ua'     => user_agent(),
        ':ts'     => now_utc(),
    ]);
}

<?php
require_once __DIR__ . '/../includes/auth.php';

$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_permission('user.manage');
    $stmt = db()->prepare("SELECT id, email, full_name, role_code, status, phone, last_login, created_at FROM users WHERE tenant_id = :t ORDER BY created_at DESC");
    $stmt->execute([':t' => $u['tenant_id']]);
    json_out(['users' => $stmt->fetchAll()]);
}

if ($action === 'invite') {
    require_method('POST');
    require_permission('user.manage');
    $d = body_json();
    $email = trim((string)($d['email'] ?? ''));
    $name  = trim((string)($d['full_name'] ?? ''));
    $role  = (string)($d['role_code'] ?? '');
    if (!$email || !$name || !$role) json_err('email, full_name, role_code required', 422);

    // Generate random temp password; would be emailed in production.
    $temp = bin2hex(random_bytes(4));
    $hash = password_hash($temp, PASSWORD_BCRYPT);
    $id = uuid();
    db()->prepare("INSERT INTO users (id, tenant_id, school_id, email, password_hash, full_name, role_code, status)
                   VALUES (:id,:t,:s,:e,:h,:n,:r,'invited')")
        ->execute([
            ':id' => $id, ':t' => $u['tenant_id'], ':s' => $u['school_id'],
            ':e' => $email, ':h' => $hash, ':n' => $name, ':r' => $role,
        ]);
    audit_log('USER_INVITED', 'user', $id, ['email' => $email, 'role' => $role]);
    json_out(['id' => $id, 'temp_password' => $temp]);
}

if ($action === 'suspend') {
    require_method('POST');
    require_permission('user.manage');
    $d = body_json();
    db()->prepare("UPDATE users SET status = 'suspended' WHERE id = :i AND tenant_id = :t")
        ->execute([':i' => $d['id'], ':t' => $u['tenant_id']]);
    invalidate_all_sessions($d['id']);
    audit_log('USER_SUSPENDED', 'user', $d['id']);
    json_out(['ok' => true]);
}

if ($action === 'activate') {
    require_method('POST');
    require_permission('user.manage');
    $d = body_json();
    db()->prepare("UPDATE users SET status = 'active' WHERE id = :i AND tenant_id = :t")
        ->execute([':i' => $d['id'], ':t' => $u['tenant_id']]);
    audit_log('USER_ACTIVATED', 'user', $d['id']);
    json_out(['ok' => true]);
}

if ($action === 'roles') {
    json_out(['roles' => db()->query("SELECT code, name FROM roles")->fetchAll()]);
}

if ($action === 'permissions') {
    json_out(['permissions' => db()->query("SELECT code, description FROM permissions")->fetchAll()]);
}

json_err('Unknown action', 404);
<?php

require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

function check_bus_in_school($busId, string $schoolId): void {
    if ($busId === null || $busId === '') return;
    $c = db()->prepare("SELECT id FROM buses WHERE id=:b AND school_id=:s");
    $c->execute([':b' => $busId, ':s' => $schoolId]);
    if (!$c->fetch()) json_err('assigned_bus_id not found in your school', 404);
}
function valid_license_date($v): string {
    $v = (string)$v;
    $dt = DateTime::createFromFormat('Y-m-d', $v);
    if (!$dt || $dt->format('Y-m-d') !== $v) json_err('Invalid license_expiry (expected YYYY-MM-DD)', 422);
    return $v;
}

if ($action === 'list') {
    require_permission('driver.view');
    $stmt = db()->prepare("SELECT d.*, b.plate_no FROM drivers d LEFT JOIN buses b ON b.id = d.assigned_bus_id
                           WHERE d.school_id = :s ORDER BY d.full_name");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['drivers' => $stmt->fetchAll()]);
}

if ($action === 'create') {
    require_method('POST');
    require_permission('driver.manage');
    $d = body_json();
    require_fields($d, ['full_name', 'license_no', 'license_expiry']);
    check_bus_in_school($d['assigned_bus_id'] ?? null, (string)$u['school_id']);
    $id = uuid();
    db()->prepare("INSERT INTO drivers (id, school_id, full_name, phone, license_no, license_expiry, assigned_bus_id)
                   VALUES (:i,:s,:n,:ph,:ln,:le,:ab)")
        ->execute([
            ':i' => $id, ':s' => $u['school_id'],
            ':n' => str_limit($d['full_name'], 120),
            ':ph' => str_limit($d['phone'] ?? null, 30),
            ':ln' => str_limit($d['license_no'], 60),
            ':le' => valid_license_date($d['license_expiry']),
            ':ab' => ($d['assigned_bus_id'] ?? '') !== '' ? $d['assigned_bus_id'] : null,
        ]);
    audit_log('DRIVER_CREATED', 'driver', $id, ['full_name' => $d['full_name'], 'license_no' => $d['license_no']]);
    json_out(['id' => $id]);
}

if ($action === 'update') {
    require_method('POST');
    require_permission('driver.manage');
    $d = body_json();
    require_fields($d, ['id', 'full_name', 'license_no', 'license_expiry']);
    enum_in($d['status'] ?? 'active', ['active','inactive'], 'status');
    check_bus_in_school($d['assigned_bus_id'] ?? null, (string)$u['school_id']);
    db()->prepare("UPDATE drivers SET full_name=:n, phone=:ph, license_no=:ln, license_expiry=:le,
                   assigned_bus_id=:ab, status=:st WHERE id=:i AND school_id=:s")
        ->execute([
            ':n' => str_limit($d['full_name'], 120),
            ':ph' => str_limit($d['phone'] ?? null, 30),
            ':ln' => str_limit($d['license_no'], 60),
            ':le' => valid_license_date($d['license_expiry']),
            ':ab' => ($d['assigned_bus_id'] ?? '') !== '' ? $d['assigned_bus_id'] : null,
            ':st' => $d['status'] ?? 'active',
            ':i' => $d['id'], ':s' => $u['school_id'],
        ]);
    audit_log('DRIVER_UPDATED', 'driver', $d['id'], ['full_name' => $d['full_name']]);
    json_out(['ok' => true]);
}

if ($action === 'delete') {
    require_method('POST');
    require_permission('driver.manage');
    $d = body_json();
    require_fields($d, ['id']);
    db()->prepare("DELETE FROM drivers WHERE id=:i AND school_id=:s")->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    audit_log('DRIVER_DELETED', 'driver', $d['id']);
    json_out(['ok' => true]);
}

if ($action === 'expiring')  {
    require_permission('driver.view');
    $stmt = db()->prepare("SELECT * FROM drivers WHERE school_id=:s AND license_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) ORDER BY license_expiry");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['drivers' => $stmt->fetchAll()]);
}

json_err('Unknown action', 404);

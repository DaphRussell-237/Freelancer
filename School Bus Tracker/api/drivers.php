<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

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
    if (empty($d['full_name']) || empty($d['license_no']) || empty($d['license_expiry'])) json_err('full_name, license_no, license_expiry required', 422);
    $id = uuid();
    db()->prepare("INSERT INTO drivers (id, school_id, full_name, phone, license_no, license_expiry, assigned_bus_id)
                   VALUES (:i,:s,:n,:ph,:ln,:le,:ab)")
        ->execute([
            ':i' => $id, ':s' => $u['school_id'], ':n' => $d['full_name'],
            ':ph' => $d['phone'] ?? null, ':ln' => $d['license_no'],
            ':le' => $d['license_expiry'], ':ab' => $d['assigned_bus_id'] ?? null,
        ]);
    audit_log('DRIVER_CREATED', 'driver', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'update') {
    require_method('POST');
    require_permission('driver.manage');
    $d = body_json();
    db()->prepare("UPDATE drivers SET full_name=:n, phone=:ph, license_no=:ln, license_expiry=:le,
                   assigned_bus_id=:ab, status=:st WHERE id=:i AND school_id=:s")
        ->execute([
            ':n' => $d['full_name'], ':ph' => $d['phone'] ?? null,
            ':ln' => $d['license_no'], ':le' => $d['license_expiry'],
            ':ab' => $d['assigned_bus_id'] ?? null, ':st' => $d['status'] ?? 'active',
            ':i' => $d['id'], ':s' => $u['school_id'],
        ]);
    audit_log('DRIVER_UPDATED', 'driver', $d['id'], $d);
    json_out(['ok' => true]);
}

if ($action === 'expiring') {
    require_permission('driver.view');
    $stmt = db()->prepare("SELECT * FROM drivers WHERE school_id=:s AND license_expiry <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) ORDER BY license_expiry");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['drivers' => $stmt->fetchAll()]);
}

json_err('Unknown action', 404);
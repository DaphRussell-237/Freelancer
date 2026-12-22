<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_permission('bus.view');
    $stmt = db()->prepare("SELECT * FROM buses WHERE school_id = :s ORDER BY plate_no");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['buses' => $stmt->fetchAll()]);
}

if ($action === 'create') {
    require_method('POST');
    require_permission('bus.manage');
    $d = body_json();
    if (empty($d['plate_no'])) json_err('plate_no required', 422);
    $id = uuid();
    db()->prepare("INSERT INTO buses (id, school_id, plate_no, capacity, model, gps_device_id, insurance_expiry, inspection_expiry)
                   VALUES (:i,:s,:p,:c,:m,:g,:ie,:inpe)")
        ->execute([
            ':i' => $id, ':s' => $u['school_id'], ':p' => $d['plate_no'],
            ':c' => (int)($d['capacity'] ?? 40), ':m' => $d['model'] ?? null,
            ':g' => $d['gps_device_id'] ?? null,
            ':ie' => $d['insurance_expiry'] ?? null,
            ':inpe' => $d['inspection_expiry'] ?? null,
        ]);
    audit_log('BUS_CREATED', 'bus', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'update') {
    require_method('POST');
    require_permission('bus.manage');
    $d = body_json();
    db()->prepare("UPDATE buses SET plate_no=:p, capacity=:c, model=:m, gps_device_id=:g,
                   status=:st, insurance_expiry=:ie, inspection_expiry=:inpe WHERE id=:i AND school_id=:s")
        ->execute([
            ':p' => $d['plate_no'], ':c' => (int)$d['capacity'],
            ':m' => $d['model'] ?? null, ':g' => $d['gps_device_id'] ?? null,
            ':st' => $d['status'] ?? 'active',
            ':ie' => $d['insurance_expiry'] ?? null,
            ':inpe' => $d['inspection_expiry'] ?? null,
            ':i' => $d['id'], ':s' => $u['school_id'],
        ]);
    audit_log('BUS_UPDATED', 'bus', $d['id'], $d);
    json_out(['ok' => true]);
}

if ($action === 'delete') {
    require_method('POST');
    require_permission('bus.manage');
    $d = body_json();
    db()->prepare("DELETE FROM buses WHERE id=:i AND school_id=:s")->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    audit_log('BUS_DELETED', 'bus', $d['id']);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);
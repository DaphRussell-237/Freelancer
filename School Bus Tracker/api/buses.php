<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

function valid_date_or_null($v): ?string {
    if ($v === null || $v === '') return null;
    $v = (string)$v;
    $dt = DateTime::createFromFormat('Y-m-d', $v);
    if (!$dt || $dt->format('Y-m-d') !== $v) json_err('Invalid date (expected YYYY-MM-DD)', 422);
    return $v;
}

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
    require_fields($d, ['plate_no']);
    enum_in($d['status'] ?? 'active', ['active','maintenance','retired'], 'status');
    $id = uuid();
    db()->prepare("INSERT INTO buses (id, school_id, plate_no, capacity, model, gps_device_id, status, insurance_expiry, inspection_expiry)
                   VALUES (:i,:s,:p,:c,:m,:g,:st,:ie,:inpe)")
        ->execute([
            ':i' => $id, ':s' => $u['school_id'],
            ':p' => str_limit($d['plate_no'], 20),
            ':c' => int_range($d['capacity'] ?? 40, 1, 200, 40),
            ':m' => str_limit($d['model'] ?? null, 80),
            ':g' => str_limit($d['gps_device_id'] ?? null, 80),
            ':st' => $d['status'] ?? 'active',
            ':ie' => valid_date_or_null($d['insurance_expiry'] ?? null),
            ':inpe' => valid_date_or_null($d['inspection_expiry'] ?? null),
        ]);
    audit_log('BUS_CREATED', 'bus', $id, ['plate_no' => $d['plate_no']]);
    json_out(['id' => $id]);
}

if ($action === 'update') {
    require_method('POST');
    require_permission('bus.manage');
    $d = body_json();
    require_fields($d, ['id', 'plate_no', 'capacity']);
    enum_in($d['status'] ?? 'active', ['active','maintenance','retired'], 'status');
    db()->prepare("UPDATE buses SET plate_no=:p, capacity=:c, model=:m, gps_device_id=:g,
                   status=:st, insurance_expiry=:ie, inspection_expiry=:inpe WHERE id=:i AND school_id=:s")
        ->execute([
            ':p' => str_limit($d['plate_no'], 20),
            ':c' => int_range($d['capacity'], 1, 200),
            ':m' => str_limit($d['model'] ?? null, 80),
            ':g' => str_limit($d['gps_device_id'] ?? null, 80),
            ':st' => $d['status'] ?? 'active',
            ':ie' => valid_date_or_null($d['insurance_expiry'] ?? null),
            ':inpe' => valid_date_or_null($d['inspection_expiry'] ?? null),
            ':i' => $d['id'], ':s' => $u['school_id'],
        ]);
    audit_log('BUS_UPDATED', 'bus', $d['id'], ['plate_no' => $d['plate_no']]);
    json_out(['ok' => true]);
}

if ($action === 'delete') {
    require_method('POST');
    require_permission('bus.manage');
    $d = body_json();
    require_fields($d, ['id']);
    db()->prepare("DELETE FROM buses WHERE id=:i AND school_id=:s")->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    audit_log('BUS_DELETED', 'bus', $d['id']);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

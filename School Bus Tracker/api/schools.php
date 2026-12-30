<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_permission('school.manage');
    $stmt = db()->prepare("SELECT * FROM schools WHERE tenant_id = :t ORDER BY name");
    $stmt->execute([':t' => $u['tenant_id']]);
    json_out(['schools' => $stmt->fetchAll()]);
}

if ($action === 'get') {
    require_any_permission(['school.manage', 'config.manage']);
    $id = (string)(qparam('id') ?? $u['school_id']);
    $stmt = db()->prepare("SELECT * FROM schools WHERE id = :i AND tenant_id = :t");
    $stmt->execute([':i' => $id, ':t' => $u['tenant_id']]);
    $row = $stmt->fetch();
    if (!$row) json_err('School not found', 404);
    json_out(['school' => $row]);
}

if ($action === 'create') {
    require_method('POST');
    require_permission('school.manage');
    $d = body_json();
    require_fields($d, ['name', 'code']);
    $image = null;
    if (!empty($d['name']) && !is_string($d['name'])) json_err('name must be a string', 422);
    $id = uuid();
    db()->prepare("INSERT INTO schools (id, tenant_id, name, code, timezone, short_name, city, country, address, lat, lng)
                   VALUES (:i,:t,:n,:c,:tz,:sn,:city,:country,:addr,:lat,:lng)")
        ->execute([
            ':i' => $id, ':t' => $u['tenant_id'],
            ':n' => str_limit($d['name'], 120), ':c' => str_limit($d['code'], 20),
            ':tz' => str_limit($d['timezone'] ?? 'Africa/Douala', 60),
            ':sn' => str_limit($d['short_name'] ?? null, 20),
            ':city' => str_limit($d['city'] ?? 'Douala', 80),
            ':country' => str_limit($d['country'] ?? 'Cameroon', 80),
            ':addr' => str_limit($d['address'] ?? null, 200),
            ':lat' => isset($d['lat']) ? (float)$d['lat'] : null,
            ':lng' => isset($d['lng']) ? (float)$d['lng'] : null,
        ]);
    audit_log('SCHOOL_CREATED', 'school', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'update_config') {
    require_method('POST');
    require_permission('config.manage');
    $d = body_json();
    require_fields($d, ['school_id']);
    // Tenant ownership: school must belong to caller's tenant.
    $chk = db()->prepare("SELECT id FROM schools WHERE id = :i AND tenant_id = :t");
    $chk->execute([':i' => $d['school_id'], ':t' => $u['tenant_id']]);
    if (!$chk->fetch()) json_err('School not found in your tenant', 404);

    $fields = ['missed_boarding_notify','geofence_radius_m','dwell_seconds','stale_threshold_s','delay_threshold_min','grace_period_minutes','quiet_hours_start','quiet_hours_end','morning_booking_start','morning_booking_end','evening_booking_start','evening_booking_end','name','code','timezone','short_name','city','country','address','lat','lng'];
    $sets = []; $params = [':i2' => $d['school_id']];
    foreach ($fields as $f) {
        if (array_key_exists($f, $d)) {
            $sets[] = "$f = :$f";
            $params[":$f"] = $d[$f];
        }
    }
    if (!$sets) json_err('No config fields', 422);
    db()->prepare("UPDATE schools SET " . implode(', ', $sets) . " WHERE id = :i2")->execute($params);
    audit_log('CONFIG_UPDATED', 'school', $d['school_id'], $d);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

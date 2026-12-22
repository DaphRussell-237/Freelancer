<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    $stmt = db()->prepare("SELECT * FROM schools WHERE tenant_id = :t");
    $stmt->execute([':t' => $u['tenant_id']]);
    json_out(['schools' => $stmt->fetchAll()]);
}

if ($action === 'create') {
    require_method('POST');
    require_permission('school.manage');
    $d = body_json();
    $id = uuid();
    db()->prepare("INSERT INTO schools (id, tenant_id, name, code, timezone) VALUES (:i,:t,:n,:c,:tz)")
        ->execute([
            ':i' => $id, ':t' => $u['tenant_id'],
            ':n' => $d['name'], ':c' => $d['code'],
            ':tz' => $d['timezone'] ?? 'UTC',
        ]);
    audit_log('SCHOOL_CREATED', 'school', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'update_config') {
    require_method('POST');
    require_permission('config.manage');
    $d = body_json();
    $fields = ['missed_boarding_notify','geofence_radius_m','dwell_seconds','stale_threshold_s','delay_threshold_min','quiet_hours_start','quiet_hours_end'];
    $sets = []; $params = [':i' => $d['school_id']];
    foreach ($fields as $f) if (array_key_exists($f, $d)) { $sets[] = "$f = :$f"; $params[":$f"] = $d[$f]; }
    if (!$sets) json_err('No config fields', 422);
    db()->prepare("UPDATE schools SET " . implode(', ', $sets) . " WHERE id = :i")->execute($params);
    audit_log('CONFIG_UPDATED', 'school', $d['school_id'], $d);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);
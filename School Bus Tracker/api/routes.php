<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_permission('route.view');
    $stmt = db()->prepare("
        SELECT r.*, (SELECT COUNT(*) FROM stops s WHERE s.route_id = r.id) AS stop_count
        FROM routes r WHERE r.school_id = :s ORDER BY r.name
    ");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['routes' => $stmt->fetchAll()]);
}

if ($action === 'get') {
    require_permission('route.view');
    $id = qparam('id');
    $r = db()->prepare("SELECT * FROM routes WHERE id=:i AND school_id=:s");
    $r->execute([':i' => $id, ':s' => $u['school_id']]);
    $route = $r->fetch();
    if (!$route) json_err('Route not found', 404);
    $st = db()->prepare("SELECT * FROM stops WHERE route_id=:i ORDER BY sequence");
    $st->execute([':i' => $id]);
    $route['stops'] = $st->fetchAll();
    json_out(['route' => $route]);
}

if ($action === 'create') {
    require_method('POST');
    require_permission('route.manage');
    $d = body_json();
    if (empty($d['name'])) json_err('name required', 422);
    $id = uuid();
    db()->prepare("INSERT INTO routes (id, school_id, name, direction, geofence_radius_m, dwell_seconds)
                   VALUES (:i,:s,:n,:dir,:gr,:dw)")
        ->execute([
            ':i' => $id, ':s' => $u['school_id'], ':n' => $d['name'],
            ':dir' => $d['direction'] ?? 'to_school',
            ':gr' => (int)($d['geofence_radius_m'] ?? 80),
            ':dw' => (int)($d['dwell_seconds'] ?? 20),
        ]);
    audit_log('ROUTE_CREATED', 'route', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'add_stop') {
    require_method('POST');
    require_permission('route.manage');
    $d = body_json();
    $id = uuid();
    db()->prepare("INSERT INTO stops (id, route_id, name, lat, lng, sequence, scheduled_time)
                   VALUES (:i,:r,:n,:la,:ln,:seq,:st)")
        ->execute([
            ':i' => $id, ':r' => $d['route_id'], ':n' => $d['name'],
            ':la' => $d['lat'], ':ln' => $d['lng'],
            ':seq' => (int)$d['sequence'], ':st' => $d['scheduled_time'] ?? null,
        ]);
    audit_log('STOP_CREATED', 'stop', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'delete_stop') {
    require_method('POST');
    require_permission('route.manage');
    $d = body_json();
    db()->prepare("DELETE s FROM stops s JOIN routes r ON r.id=s.route_id WHERE s.id=:i AND r.school_id=:sc")
        ->execute([':i' => $d['id'], ':sc' => $u['school_id']]);
    audit_log('STOP_DELETED', 'stop', $d['id']);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);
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
    if (!$id) json_err('id required', 422);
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
    require_fields($d, ['name']);
    enum_in($d['direction'] ?? 'to_school', ['to_school','from_school'], 'direction');
    $id = uuid();
    db()->prepare("INSERT INTO routes (id, school_id, name, direction, geofence_radius_m, dwell_seconds, color)
                   VALUES (:i,:s,:n,:dir,:gr,:dw,:col)")
        ->execute([
            ':i' => $id, ':s' => $u['school_id'], ':n' => str_limit($d['name'], 120),
            ':dir' => $d['direction'] ?? 'to_school',
            ':gr' => int_range($d['geofence_radius_m'] ?? 80, 1, 5000, 80),
            ':dw' => int_range($d['dwell_seconds'] ?? 20, 0, 3600, 20),
            ':col' => str_limit($d['color'] ?? '#2563eb', 9),
        ]);
    audit_log('ROUTE_CREATED', 'route', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'update') {
    require_method('POST');
    require_permission('route.manage');
    $d = body_json();
    require_fields($d, ['id', 'name']);
    enum_in($d['direction'] ?? 'to_school', ['to_school','from_school'], 'direction');
    db()->prepare("UPDATE routes SET name=:n, direction=:dir, geofence_radius_m=:gr, dwell_seconds=:dw, color=:col WHERE id=:i AND school_id=:s")
        ->execute([
            ':n' => str_limit($d['name'], 120),
            ':dir' => $d['direction'] ?? 'to_school',
            ':gr' => int_range($d['geofence_radius_m'] ?? 80, 1, 5000, 80),
            ':dw' => int_range($d['dwell_seconds'] ?? 20, 0, 3600, 20),
            ':col' => str_limit($d['color'] ?? '#2563eb', 9),
            ':i' => $d['id'], ':s' => $u['school_id'],
        ]);
    audit_log('ROUTE_UPDATED', 'route', $d['id'], $d);
    json_out(['ok' => true]);
}

if ($action === 'delete') {
    require_method('POST');
    require_permission('route.manage');
    $d = body_json();
    require_fields($d, ['id']);
    $own = db()->prepare('SELECT id, name FROM routes WHERE id=:i AND school_id=:s');
    $own->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    $route = $own->fetch();
    if (!$route) json_err('Route not found in your school', 404);
    // A route may be deleted only when every trip on it is finished (completed/cancelled).
    // While any trip is still scheduled, started or paused, deletion stays blocked with the reason.
    $t = db()->prepare("SELECT COUNT(*) FROM trips WHERE route_id=:i AND school_id=:s AND status IN ('scheduled','started','paused')");
    $t->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    $openTrips = (int)$t->fetchColumn();
    if ($openTrips > 0) json_err('This route cannot be deleted yet: ' . $openTrips . ' trip' . ($openTrips === 1 ? ' is' : 's are') . ' not completed. Complete or cancel those trips first, then delete the route.', 409);
    // All trips are finished: remove them (their locations/reservations/events cascade;
    // alerts/incidents/notifications keep their history with trip_id set to NULL).
    db()->prepare('DELETE FROM trips WHERE route_id=:i AND school_id=:s')->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    db()->prepare("DELETE FROM routes WHERE id=:i AND school_id=:s")->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    audit_log('ROUTE_DELETED', 'route', $d['id'], ['name' => $route['name']]);
    json_out(['ok' => true]);
}

if ($action === 'add_stop') {
    require_method('POST');
    require_permission('route.manage');
    $d = body_json();
    require_fields($d, ['route_id', 'name', 'lat', 'lng', 'sequence']);
    if (!valid_lat($d['lat']) || !valid_lng($d['lng'])) json_err('lat/lng out of range', 422);
    $own = db()->prepare("SELECT id FROM routes WHERE id = :r AND school_id = :s");
    $own->execute([':r' => $d['route_id'], ':s' => $u['school_id']]);
    if (!$own->fetch()) json_err('Route not found in your school', 404);
    $id = uuid();
    db()->prepare("INSERT INTO stops (id, route_id, name, lat, lng, sequence, scheduled_time)
                   VALUES (:i,:r,:n,:la,:ln,:seq,:st)")
        ->execute([
            ':i' => $id, ':r' => $d['route_id'], ':n' => str_limit($d['name'], 120),
            ':la' => (float)$d['lat'], ':ln' => (float)$d['lng'],
            ':seq' => int_range($d['sequence'], 0, 10000),
            ':st' => $d['scheduled_time'] ?? null,
        ]);
    audit_log('STOP_CREATED', 'stop', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'update_stop') {
    require_method('POST');
    require_permission('route.manage');
    $d = body_json();
    require_fields($d, ['id']);
    // The stop must belong to a route of the caller's school.
    $own = db()->prepare('SELECT s.id, s.route_id FROM stops s JOIN routes r ON r.id = s.route_id WHERE s.id=:i AND r.school_id=:sc');
    $own->execute([':i' => $d['id'], ':sc' => $u['school_id']]);
    $stop = $own->fetch();
    if (!$stop) json_err('Stop not found in your school', 404);
    $lat = $d['lat'] ?? null; $lng = $d['lng'] ?? null;
    if (($lat !== null && $lat !== '') && ($lng !== null && $lng !== '')) {
        if (!valid_lat($lat) || !valid_lng($lng)) json_err('lat/lng out of range', 422);
    }
    $sets = []; $params = [':i' => $d['id']];
    if (array_key_exists('name', $d) && trim((string)$d['name']) !== '') { $sets[] = 'name=:n'; $params[':n'] = str_limit($d['name'], 120); }
    if ($lat !== null && $lat !== '') { $sets[] = 'lat=:la'; $params[':la'] = (float)$lat; }
    if ($lng !== null && $lng !== '') { $sets[] = 'lng=:ln'; $params[':ln'] = (float)$lng; }
    if (array_key_exists('sequence', $d) && $d['sequence'] !== null && $d['sequence'] !== '') { $sets[] = 'sequence=:seq'; $params[':seq'] = int_range($d['sequence'], 0, 10000); }
    if (array_key_exists('scheduled_time', $d)) { $sets[] = 'scheduled_time=:st'; $params[':st'] = ($d['scheduled_time'] === '' ? null : substr((string)$d['scheduled_time'], 0, 8)); }
    if (!$sets) json_err('Nothing to update', 422);
    db()->prepare('UPDATE stops SET ' . implode(', ', $sets) . ' WHERE id=:i')->execute($params);
    audit_log('STOP_UPDATED', 'stop', $d['id'], $d);
    json_out(['ok' => true]);
}

if ($action === 'delete_stop') {
    require_method('POST');
    require_permission('route.manage');
    $d = body_json();
    require_fields($d, ['id']);
    db()->prepare("DELETE s FROM stops s JOIN routes r ON r.id=s.route_id WHERE s.id=:i AND r.school_id=:sc")
        ->execute([':i' => $d['id'], ':sc' => $u['school_id']]);
    audit_log('STOP_DELETED', 'stop', $d['id']);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

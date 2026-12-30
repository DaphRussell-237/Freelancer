<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

function trip_scoped(array $u, string $id): array
{
    // Drivers only see their own trips for action endpoints; ADM/STU scoped by school.
    if (($u['role'] ?? '') === 'DRV') {
        $ozwn = db()->prepare("SELECT id FROM drivers WHERE school_id=:s AND user_id=:uid ORDER BY created_at LIMIT 1");
        $own->execute([':s' => $u['school_id'], ':uid' => $u['id']]);
        $drv = $own->fetch();
        if ($drv) {
            $t = db()->prepare("SELECT * FROM trips WHERE id=:i AND driver_id=:d");
            $t->execute([':i' => $id, ':d' => $drv['id']]);
            $row = $t->fetch();
            if (!$row)
                json_err('Trip not found', 404);
            return $row;
        }
    }
    return school_row('trips', $id, (string) $u['school_id']);
}

if ($action === 'list') {
    require_any_permission(['trip.view']);
    $where = ['t.school_id = :s'];
    $params = [':s' => $u['school_id']];
    if ($date = qparam('date')) {
        $where[] = 't.service_date = :d';
        $params[':d'] = $date;
    }
    if ($status = qparam('status')) {
        $where[] = 't.status = :st';
        $params[':st'] = $status;
    }
    $sql = "SELECT t.*, r.name AS route_name, r.direction AS route_direction, b.plate_no, d.full_name AS driver_name
            FROM trips t
            JOIN routes r ON r.id = t.route_id
            JOIN buses b ON b.id = t.bus_id
            JOIN drivers d ON d.id = t.driver_id
            WHERE " . implode(' AND ', $where) . " ORDER BY t.service_date DESC, t.created_at DESC LIMIT 200";
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    json_out(['trips' => $stmt->fetchAll()]);
}

if ($action === 'get') {
    require_any_permission(['trip.view']);
    $id = qparam('id');
    if (!$id)
        json_err('id required', 422);
    $t = trip_scoped($u, (string) $id);
    $stops = db()->prepare("SELECT * FROM stops WHERE route_id=:r ORDER BY sequence");
    $stops->execute([':r' => $t['route_id']]);
    $t['stops'] = $stops->fetchAll();
    $loc = db()->prepare("SELECT * FROM location_points WHERE trip_id=:t ORDER BY recorded_at DESC LIMIT 1");
    $loc->execute([':t' => $id]);
    $t['last_location'] = $loc->fetch() ?: null;
    json_out(['trip' => $t]);
}

if ($action === 'create') {
    require_method('POST');
    require_permission('trip.manage');
    $d = body_json();
    require_fields($d, ['route_id', 'bus_id', 'driver_id', 'service_date']);
    // There are no return trips home: every trip runs TO IUG (morning run or evening PM run of the same line).
    $routeDirStmt = db()->prepare("SELECT direction FROM routes WHERE id=:i"); $routeDirStmt->execute([':i' => $d['route_id']]); $routeDir = $routeDirStmt->fetchColumn();
    if (($d['direction'] ?? '') === 'from_school' || $routeDir === 'from_school') json_err('Trips run to IUG only — there is no journey back home', 422);
    // All refs must be in caller's school.
    foreach (['routes', 'buses', 'drivers'] as $tbl) {
        $key = ['routes' => 'route_id', 'buses' => 'bus_id', 'drivers' => 'driver_id'][$tbl];
        $c = db()->prepare("SELECT id FROM $tbl WHERE id=:i AND school_id=:s");
        $c->execute([':i' => $d[$key], ':s' => $u['school_id']]);
        if (!$c->fetch())
            json_err("$key not found in your school", 404);
    }
    $id = uuid();
    db()->prepare("INSERT INTO trips (id, school_id, route_id, bus_id, driver_id, direction, service_date, status)
                   VALUES (:i,:s,:r,:b,:dr,:dir,:date,'scheduled')")
        ->execute([
            ':i' => $id,
            ':s' => $u['school_id'],
            ':r' => $d['route_id'],
            ':b' => $d['bus_id'],
            ':dr' => $d['driver_id'],
            ':dir' => $d['direction'] ?? 'to_school',
            ':date' => $d['service_date'],
        ]);
    audit_log('TRIP_CREATED', 'trip', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'start' || $action === 'pause' || $action === 'resume' || $action === 'end' || $action === 'cancel') {
    require_method('POST');
    require_permission('trip.manage');
    $d = body_json();
    require_fields($d, ['id']);
    $t = trip_scoped($u, (string) $d['id']);
    $map = ['start' => 'started', 'pause' => 'paused', 'resume' => 'started', 'end' => 'completed', 'cancel' => 'cancelled'];
    $new = $map[$action];
    $valid = [
        'started' => ['scheduled', 'paused'],
        'paused' => ['started'],
        'completed' => ['started', 'paused'],
        'cancelled' => ['scheduled', 'started', 'paused'],
    ];
    if (!in_array($t['status'], $valid[$new] ?? [], true)) {
        json_err("Cannot move trip from {$t['status']} to $new", 409);
    }
    $extra = '';
    $params = [':i' => $t['id'], ':st' => $new];
    if ($new === 'started' && $t['status'] === 'scheduled') {
        $extra = ', started_at = UTC_TIMESTAMP()';
    }
    if ($new === 'completed' || $new === 'cancelled') {
        $extra = ', ended_at = UTC_TIMESTAMP()';
    }
    db()->prepare("UPDATE trips SET status=:st $extra WHERE id=:i")->execute($params);

    // Ending a trip expires still-reserved seats (grace can no longer complete).
    if ($new === 'completed' || $new === 'cancelled') {
        db()->prepare("UPDATE seat_reservations SET status='expired', expired_at=UTC_TIMESTAMP(), expired_reason='trip_ended'
                       WHERE trip_id=:t AND status='reserved'")->execute([':t' => $t['id']]);
    }
    db()->prepare("INSERT INTO trip_events (trip_id, type, occurred_at, metadata) VALUES (:t,:ty,UTC_TIMESTAMP(),:m)")
        ->execute([':t' => $t['id'], ':ty' => 'TRIP_' . strtoupper($new), ':m' => json_encode(['by' => $u['id']])]);
    audit_log('TRIP_' . strtoupper($new), 'trip', $t['id'], ['from' => $t['status']]);
    json_out(['ok' => true, 'status' => $new]);
}

json_err('Unknown action', 404);

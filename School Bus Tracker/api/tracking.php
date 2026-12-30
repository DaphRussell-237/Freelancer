<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'latest');

if ($action === 'ingest') {
    require_method('POST');
    require_permission('track.ingest');
    $d = body_json();
    require_fields($d, ['trip_id', 'lat', 'lng']);
    if (!valid_lat($d['lat']) || !valid_lng($d['lng'])) json_err('lat/lng out of range', 422);
    // Trip must exist in caller's school (driver: own trip).
    $t = db()->prepare("SELECT * FROM trips WHERE id=:i AND school_id=:s");
    $t->execute([':i' => $d['trip_id'], ':s' => $u['school_id']]);
    $trip = $t->fetch();
    if (!$trip) json_err('Trip not found', 404);
    $src = $d['source'] ?? 'mobile';
    enum_in($src, ['device','mobile','manual'], 'source');
    db()->prepare("INSERT INTO location_points (trip_id, recorded_at, lat, lng, accuracy, speed, source)
                   VALUES (:t,:ra,:la,:ln,:ac,:sp,:so)")
        ->execute([
            ':t' => $d['trip_id'],
            ':ra' => gmdate('Y-m-d H:i:s'),
            ':la' => (float)$d['lat'], ':ln' => (float)$d['lng'],
            ':ac' => isset($d['accuracy']) ? (float)$d['accuracy'] : null,
            ':sp' => isset($d['speed']) ? (float)$d['speed'] : null,
            ':so' => $src,
        ]);
    // Opportunistic geofence: nearest stop arrival (simple distance check).
    if (!empty($d['stop_id'])) {
        $id = uuid();
        db()->prepare("INSERT INTO trip_events (trip_id, type, occurred_at, lat, lng, metadata) VALUES (:t,'STOP_ARRIVAL',UTC_TIMESTAMP(),:la,:ln,:m)")
            ->execute([':t' => $d['trip_id'], ':la' => (float)$d['lat'], ':ln' => (float)$d['lng'],
                       ':m' => json_encode(['stop_id' => $d['stop_id']])]);
    }
    json_out(['ok' => true]);
}

if ($action === 'latest') {
    require_any_permission(['track.view']);
    $where = "t.school_id = :s";
    $params = [':s' => $u['school_id']];
    if ($tripId = qparam('trip_id')) { $where .= ' AND t.id = :tid'; $params[':tid'] = $tripId; }
    $status = qparam('status', 'active');
    if ($status === 'active') { $where .= " AND t.status IN ('started','paused')"; }
    $stmt = db()->prepare("
        SELECT t.id AS trip_id, t.status, t.route_id, t.bus_id, t.driver_id, t.direction,
               r.name AS route_name, b.plate_no, d.full_name AS driver_name,
               lp.lat, lp.lng, lp.speed, lp.recorded_at AS last_recorded_at
        FROM trips t
        JOIN routes r ON r.id = t.route_id
        JOIN buses b ON b.id = t.bus_id
        JOIN drivers d ON d.id = t.driver_id
        LEFT JOIN location_points lp ON lp.id = (SELECT MAX(id) FROM location_points WHERE trip_id = t.id)
        WHERE $where ORDER BY t.started_at DESC LIMIT 200
    ");
    $stmt->execute($params);
    json_out(['positions' => $stmt->fetchAll()]);
}

if ($action === 'history') {
    require_any_permission(['track.view']);
    $tripId = qparam('trip_id');
    if (!$tripId) json_err('trip_id required', 422);
    $t = db()->prepare("SELECT id FROM trips WHERE id=:i AND school_id=:s");
    $t->execute([':i' => $tripId, ':s' => $u['school_id']]);
    if (!$t->fetch()) json_err('Trip not found', 404);
    $limit = max(1, min(5000, (int)(qparam('limit', 500) ?: 500)));
    $stmt = db()->prepare("SELECT * FROM location_points WHERE trip_id=:t ORDER BY recorded_at DESC LIMIT $limit");
    $stmt->execute([':t' => $tripId]);
    json_out(['points' => $stmt->fetchAll()]);
}

if ($action === 'stop_arrival') {
    require_method('POST');
    require_any_permission(['trip.manage', 'track.ingest']);
    $d = body_json();
    require_fields($d, ['trip_id', 'stop_id']);
    $t = db()->prepare("SELECT * FROM trips WHERE id=:i AND school_id=:s");
    $t->execute([':i' => $d['trip_id'], ':s' => $u['school_id']]);
    $trip = $t->fetch();
    if (!$trip) json_err('Trip not found', 404);
    $s = db()->prepare("SELECT * FROM stops WHERE id=:id AND route_id=:r");
    $s->execute([':id' => $d['stop_id'], ':r' => $trip['route_id']]);
    $stop = $s->fetch();
    if (!$stop) json_err('Stop not found on trip route', 404);

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $evId = null;
        $pdo->prepare("INSERT INTO geofence_events (trip_id, stop_id, type, triggered_at, lat, lng) VALUES (:t,:s,'stop_arrival',UTC_TIMESTAMP(),:la,:ln)")
            ->execute([':t' => $d['trip_id'], ':s' => $d['stop_id'], ':la' => $stop['lat'], ':ln' => $stop['lng']]);
        // Open the grace window for this stop's reserved seats.
        $sch = $pdo->prepare("SELECT grace_period_minutes FROM schools WHERE id=:s");
        $sch->execute([':s' => $u['school_id']]);
        $grace = (float)($sch->fetchColumn() ?: 3);
        $graceLit = max(0, min(120, (int)round($grace))); // safe int literal for INTERVAL (native prepares cannot bind)
        $upd = $pdo->prepare("UPDATE seat_reservations
                              SET grace_started_at=UTC_TIMESTAMP(),
                                  grace_expires_at=DATE_ADD(UTC_TIMESTAMP(), INTERVAL $graceLit MINUTE),
                                  grace_minutes=:gm
                              WHERE trip_id=:t AND stop_id=:s AND status='reserved' AND grace_started_at IS NULL");
        $upd->execute([':t' => $d['trip_id'], ':s' => $d['stop_id'], ':gm' => $grace]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    audit_log('STOP_ARRIVAL', 'trip', $d['trip_id'], ['stop_id' => $d['stop_id']]);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

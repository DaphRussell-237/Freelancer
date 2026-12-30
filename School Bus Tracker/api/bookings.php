<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

function own_student_id(array $u): ?string {
    $stmt = db()->prepare("SELECT id FROM students WHERE user_id=:uid LIMIT 1");
    $stmt->execute([':uid' => $u['id']]);
    $id = $stmt->fetchColumn();
    return $id ? (string)$id : null;
}

function expire_stale(string $tripId): void {
    db()->prepare("UPDATE seat_reservations SET status='expired', expired_at=UTC_TIMESTAMP(), expired_reason='grace_elapsed'
                   WHERE trip_id=:t AND status='reserved' AND grace_expires_at IS NOT NULL AND grace_expires_at < UTC_TIMESTAMP()")
        ->execute([':t' => $tripId]);
}

if ($action === 'list') {
    require_any_permission(['booking.manage', 'booking.book', 'trip.view']);
    $where = ['t.school_id = :s'];
    $params = [':s' => $u['school_id']];
    if ($tripId = qparam('trip_id')) { expire_stale((string)$tripId); $where[] = 'r.trip_id = :tid'; $params[':tid'] = $tripId; }
    if ($status = qparam('status')) { $where[] = 'r.status = :st'; $params[':st'] = $status; }
    if (($u['role'] ?? '') === 'STU') {
        $sid = own_student_id($u);
        if (!$sid) json_out(['reservations' => []]);
        $where[] = 'r.student_id = :sid'; $params[':sid'] = $sid;
    }
    $sql = "SELECT r.*, t.route_id, t.bus_id, t.direction, t.service_date, b.plate_no, rt.name AS route_name,
                   st.name AS stop_name, stu.full_name AS student_name, stu.admission_no
            FROM seat_reservations r
            JOIN trips t ON t.id = r.trip_id
            JOIN buses b ON b.id = t.bus_id
            JOIN routes rt ON rt.id = t.route_id
            JOIN stops st ON st.id = r.stop_id
            JOIN students stu ON stu.id = r.student_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY r.booked_at DESC LIMIT 500";
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as $row) { if (!empty($row['trip_id'])) expire_stale($row['trip_id']); }
    json_out(['reservations' => $rows]);
}

if ($action === 'seat_map') {
    require_any_permission(['booking.manage', 'booking.book', 'trip.view']);
    $tripId = qparam('trip_id');
    if (!$tripId) json_err('trip_id required', 422);
    $t = db()->prepare("SELECT t.*, b.capacity, b.plate_no FROM trips t JOIN buses b ON b.id=t.bus_id WHERE t.id=:i AND t.school_id=:s");
    $t->execute([':i' => $tripId, ':s' => $u['school_id']]);
    $trip = $t->fetch();
    if (!$trip) json_err('Trip not found', 404);
    expire_stale((string)$tripId);
    $rs = db()->prepare("SELECT * FROM seat_reservations WHERE trip_id=:t AND status IN ('reserved','occupied') ORDER BY seat_no");
    $rs->execute([':t' => $tripId]);
    $reserved = $rs->fetchAll();
    $taken = [];
    foreach ($reserved as $r) $taken[(int)$r['seat_no']] = $r;
    $seats = [];
    for ($i = 1; $i <= (int)$trip['capacity']; $i++) {
        $seats[] = ['seat_no' => $i, 'status' => isset($taken[$i]) ? $taken[$i]['status'] : 'available',
                    'reservation' => $taken[$i] ?? null];
    }
    json_out([
        'trip_id' => $tripId, 'capacity' => (int)$trip['capacity'],
        'reserved' => count(array_filter($reserved, function($r){ return $r['status']==='reserved'; })),
        'occupied' => count(array_filter($reserved, function($r){ return $r['status']==='occupied'; })),
        'available' => (int)$trip['capacity'] - count($reserved),
        'seats' => $seats,
    ]);
}

if ($action === 'book') {
    require_method('POST');
    $d = body_json();
    require_fields($d, ['trip_id', 'student_id', 'stop_id', 'seat_no']);
    $isStudent = (($u['role'] ?? '') === 'STU');
    if ($isStudent) {
        require_permission('booking.book');
        $sid = own_student_id($u);
        if (!$sid || $sid !== $d['student_id']) json_err('Students can only book for themselves', 403);
        $via = 'student';
    } else {
        require_permission('booking.manage');
        $via = 'admin';
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $t = $pdo->prepare("SELECT * FROM trips WHERE id=:i AND school_id=:s FOR UPDATE");
        $t->execute([':i' => $d['trip_id'], ':s' => $u['school_id']]);
        $trip = $t->fetch();
        if (!$trip) { $pdo->rollBack(); json_err('Trip not found', 404); }
        expire_stale((string)$d['trip_id']);

        // Students never choose a bus/stop: self-booking is only on the next upcoming trip of their OWN assigned route.
        // Both journeys run TO IUG: 'morning' = the assigned route's AM run, 'evening' = its PM run (16:00-17:00).
        // Self-booking is only inside the school's booking windows (Africa/Douala): morning 06:00-07:40, evening 16:00-17:00.
        if ($isStudent) {
            $sch = $pdo->prepare("SELECT * FROM schools WHERE id=:s"); $sch->execute([':s' => $u['school_id']]); $schoolRow = $sch->fetch() ?: [];
            $tz = (string)($schoolRow['timezone'] ?? 'Africa/Douala');
            $openWin = open_booking_window($schoolRow, $tz);
            // Session is told apart by the trip route's first pickup time (both runs are to_school).
            $routeFirst = route_first_scheduled_time((string)$trip['route_id']);
            $journey = trip_journey($trip, $routeFirst);
            if ($openWin !== $journey) { $pdo->rollBack(); json_err($journey === 'morning' ? 'Morning booking is open 06:00-07:40' : 'Evening booking is open 16:00-17:00', 422); }
            $as = $pdo->prepare("SELECT route_id FROM student_assignments WHERE student_id=:st AND route_id=:r AND active=1 LIMIT 1");
            $as->execute([':st' => $d['student_id'], ':r' => $trip['route_id']]);
            $ar = $as->fetchColumn();
            if (!$ar) { $pdo->rollBack(); json_err('You have no assigned route for this journey', 422); }
            // Only the NEXT upcoming trip on that route is bookable (earliest future/current service_date, then created_at).
            $nx = $pdo->prepare("SELECT id FROM trips WHERE school_id=:s AND route_id=:r AND status IN ('scheduled','started','paused') AND service_date >= :today ORDER BY service_date ASC, created_at ASC LIMIT 1");
            $nx->execute([':s' => $u['school_id'], ':r' => $ar, ':today' => school_today($tz)]);
            $nextId = $nx->fetchColumn();
            if ($nextId && (string)$nextId !== (string)$trip['id']) { $pdo->rollBack(); json_err('You can only book the next upcoming bus on your route', 422); }
        }

        $bus = $pdo->prepare("SELECT capacity FROM buses WHERE id=:b");
        $bus->execute([':b' => $trip['bus_id']]);
        $cap = (int)$bus->fetchColumn();
        $seat = (int)$d['seat_no'];
        if ($seat < 1 || $seat > $cap) { $pdo->rollBack(); json_err('Seat does not exist on this bus', 422); }

        $stop = $pdo->prepare("SELECT id FROM stops WHERE id=:id AND route_id=:r");
        $stop->execute([':id' => $d['stop_id'], ':r' => $trip['route_id']]);
        if (!$stop->fetch()) { $pdo->rollBack(); json_err('Stop not found on trip route', 404); }

        $stu = $pdo->prepare("SELECT id FROM students WHERE id=:i AND school_id=:s");
        $stu->execute([':i' => $d['student_id'], ':s' => $u['school_id']]);
        if (!$stu->fetch()) { $pdo->rollBack(); json_err('Student not found in your school', 404); }

        $dup = $pdo->prepare("SELECT id FROM seat_reservations WHERE trip_id=:t AND student_id=:st AND status IN ('reserved','occupied')");
        $dup->execute([':t' => $d['trip_id'], ':st' => $d['student_id']]);
        if ($dup->fetch()) { $pdo->rollBack(); json_err('Student already holds a seat on this trip', 409); }

        $id = uuid();
        try {
            $pdo->prepare("INSERT INTO seat_reservations (id, trip_id, student_id, stop_id, seat_no, booked_by, booked_via)
                           VALUES (:i,:t,:st,:sp,:seat,:by,:via)")
                ->execute([':i'=>$id,':t'=>$d['trip_id'],':st'=>$d['student_id'],':sp'=>$d['stop_id'],':seat'=>$seat,':by'=>$u['id'],':via'=>$via]);
        } catch (PDOException $e) {
            $pdo->rollBack();
            json_err('Seat already taken on this trip', 409);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    audit_log('SEAT_RESERVED', 'seat_reservation', $id, ['trip_id' => $d['trip_id'], 'seat_no' => (int)$d['seat_no'], 'via' => $via]);
    json_out(['id' => $id, 'status' => 'reserved']);
}

if ($action === 'board') {
    require_method('POST');
    require_any_permission(['trip.manage', 'booking.manage']);
    $d = body_json();
    require_fields($d, ['id']);
    $r = db()->prepare("SELECT r.* FROM seat_reservations r JOIN trips t ON t.id=r.trip_id WHERE r.id=:i AND t.school_id=:s");
    $r->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    $res = $r->fetch();
    if (!$res) json_err('Reservation not found', 404);
    if ($res['status'] !== 'reserved') json_err('Only a reserved seat can be boarded', 409);
    if (!empty($res['grace_expires_at']) && strtotime((string)$res['grace_expires_at']) < time()) {
        db()->prepare("UPDATE seat_reservations SET status='expired', expired_at=UTC_TIMESTAMP(), expired_reason='grace_elapsed' WHERE id=:i")
            ->execute([':i' => $d['id']]);
        json_err('Grace period elapsed — reservation expired', 409);
    }
    db()->prepare("UPDATE seat_reservations SET status='occupied', boarded_at=UTC_TIMESTAMP(), boarded_by=:by WHERE id=:i")
        ->execute([':by' => $u['id'], ':i' => $d['id']]);
    audit_log('STUDENT_BOARDED', 'seat_reservation', $d['id'], ['seat_no' => $res['seat_no']]);
    json_out(['ok' => true, 'status' => 'occupied']);
}

if ($action === 'cancel') {
    require_method('POST');
    $d = body_json();
    require_fields($d, ['id']);
    // Students may cancel their own reserved seat at any time; admins release any reserved seat.
    $isStudent = (($u['role'] ?? '') === 'STU');
    if ($isStudent) {
        require_permission('booking.book');
    } else {
        require_permission('booking.manage');
    }
    $r = db()->prepare("SELECT r.id, r.student_id, r.status FROM seat_reservations r JOIN trips t ON t.id=r.trip_id WHERE r.id=:i AND t.school_id=:s");
    $r->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    $res = $r->fetch();
    if (!$res) json_err('Reservation not found', 404);
    if ($isStudent) {
        $sid = own_student_id($u);
        if (!$sid || $sid !== $res['student_id']) json_err('You can only cancel your own reservation', 403);
    }
    if ($res['status'] !== 'reserved') json_err('Only reserved seats can be cancelled', 409);
    db()->prepare("UPDATE seat_reservations SET status='cancelled', cancelled_at=UTC_TIMESTAMP(), cancelled_by=:by WHERE id=:i AND status='reserved'")
        ->execute([':by' => $u['id'], ':i' => $d['id']]);
    audit_log('SEAT_RELEASED', 'seat_reservation', $d['id']);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

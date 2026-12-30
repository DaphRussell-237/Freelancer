<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_permission('student.view');
    $stmt = db()->prepare("SELECT * FROM students WHERE school_id=:s ORDER BY full_name");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['students' => $stmt->fetchAll()]);
}

if ($action === 'get') {
    require_permission('student.view');
    $id = qparam('id');
    if (!$id) json_err('id required', 422);
    $srow = school_row('students', (string)$id, (string)$u['school_id']);
    $as = db()->prepare("SELECT * FROM student_assignments WHERE student_id=:id AND active=1 ORDER BY direction");
    $as->execute([':id' => $id]);
    $srow['assignments'] = $as->fetchAll();
    json_out(['student' => $srow]);
}

if ($action === 'create') {
    require_method('POST');
    require_permission('student.manage');
    $d = body_json();
    require_fields($d, ['admission_no', 'full_name']);
    $id = uuid();
    db()->prepare("INSERT INTO students (id, school_id, user_id, admission_no, full_name, grade, programme, study_level, consent_granted)
                   VALUES (:i,:s,:u,:a,:n,:g,:p,:sl,:c)")
        ->execute([
            ':i' => $id, ':s' => $u['school_id'], ':u' => $d['user_id'] ?? null,
            ':a' => str_limit($d['admission_no'], 40), ':n' => str_limit($d['full_name'], 120),
            ':g' => isset($d['grade']) ? (int)$d['grade'] : null,
            ':p' => str_limit($d['programme'] ?? null, 120),
            ':sl' => isset($d['study_level']) && $d['study_level'] !== '' && $d['study_level'] !== null ? (int)$d['study_level'] : null,
            ':c' => (int)($d['consent_granted'] ?? 0),
        ]);
    audit_log('STUDENT_CREATED', 'student', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'update') {
    require_method('POST');
    require_permission('student.manage');
    $d = body_json();
    require_fields($d, ['id']);
    db()->prepare("UPDATE students SET admission_no=:a, full_name=:n, grade=:g, programme=:p, study_level=:sl, consent_granted=:c, status=:st
                   WHERE id=:i AND school_id=:s")
        ->execute([
            ':a' => str_limit($d['admission_no'] ?? '', 40),
            ':n' => str_limit($d['full_name'] ?? '', 120),
            ':g' => isset($d['grade']) ? (int)$d['grade'] : null,
            ':p' => str_limit($d['programme'] ?? null, 120),
            ':sl' => isset($d['study_level']) && $d['study_level'] !== '' && $d['study_level'] !== null ? (int)$d['study_level'] : null,
            ':c' => (int)($d['consent_granted'] ?? 0),
            ':st' => $d['status'] ?? 'active',
            ':i' => $d['id'], ':s' => $u['school_id'],
        ]);
    audit_log('STUDENT_UPDATED', 'student', $d['id'], $d);
    json_out(['ok' => true]);
}

if ($action === 'delete') {
    require_method('POST');
    require_permission('student.manage');
    $d = body_json();
    require_fields($d, ['id']);
    db()->prepare("DELETE FROM students WHERE id=:i AND school_id=:s")->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    audit_log('STUDENT_DELETED', 'student', $d['id']);
    json_out(['ok' => true]);
}

if ($action === 'assign') {
    require_method('POST');
    require_permission('student.manage');
    $d = body_json();
    require_fields($d, ['student_id', 'route_id']);
    $dir = $d['direction'] ?? 'to_school';
    enum_in($dir, ['to_school','from_school'], 'direction');

    // Ownership: every referenced record must belong to caller's school.
    $check = db()->prepare("SELECT id FROM students WHERE id=:i AND school_id=:s");
    $check->execute([':i' => $d['student_id'], ':s' => $u['school_id']]);
    if (!$check->fetch()) json_err('Student not found in your school', 404);
    $check = db()->prepare("SELECT id, school_id FROM routes WHERE id=:i");
    $check->execute([':i' => $d['route_id']]);
    $rt = $check->fetch();
    if (!$rt || $rt['school_id'] !== $u['school_id']) json_err('Route not found in your school', 404);
    // No stop/bus choice: boarding stop = first stop on the route (students all head to IUG);
    // bus = least-loaded active bus of the school. Explicit stop_id/bus_id still honoured if sent (legacy callers).
    $stopId = $d['stop_id'] ?? null;
    if ($stopId) {
        $check = db()->prepare("SELECT id FROM stops WHERE id=:i AND route_id=:r");
        $check->execute([':i' => $stopId, ':r' => $d['route_id']]);
        if (!$check->fetch()) json_err('Stop not found on that route', 404);
    } else {
        $sSt = db()->prepare("SELECT id FROM stops WHERE route_id=:r ORDER BY sequence ASC LIMIT 1");
        $sSt->execute([':r' => $d['route_id']]);
        $stopId = $sSt->fetchColumn();
        if (!$stopId) json_err('Route has no stops yet — add a stop to the route first', 422);
    }
    $busId = $d['bus_id'] ?? null;
    if ($busId) {
        $capSt = db()->prepare("SELECT capacity FROM buses WHERE id=:b AND school_id=:s");
        $capSt->execute([':b' => $busId, ':s' => $u['school_id']]);
        $cap = $capSt->fetchColumn();
        if ($cap === false) json_err('Bus not found in your school', 404);
    } else {
        $capSt = db()->prepare("SELECT b.id, b.capacity FROM buses b WHERE b.school_id=:s AND b.status='active' ORDER BY (SELECT COUNT(*) FROM student_assignments a WHERE a.bus_id=b.id AND a.direction=:dir AND a.active=1) ASC LIMIT 1");
        $capSt->execute([':s' => $u['school_id'], ':dir' => $dir]);
        $busRow = $capSt->fetch();
        if (!$busRow) json_err('No active bus is available for this assignment', 422);
        $busId = $busRow['id']; $cap = (int)$busRow['capacity'];
    }
    $cap = (int)$cap;

    $pdo = db();
    $pdo->beginTransaction();
    try {
        // Moving route: deactivate the student's current assignments (both directions) so admin can reassign.
        $pdo->prepare("UPDATE student_assignments SET active=0, effective_to=CURDATE() WHERE student_id=:st AND active=1")
            ->execute([':st' => $d['student_id']]);

        // BR-02: capacity (inside transaction)
        $cnt = $pdo->prepare("SELECT COUNT(*) FROM student_assignments WHERE bus_id=:b AND direction=:dir AND active=1");
        $cnt->execute([':b' => $busId, ':dir' => $dir]);
        if ((int)$cnt->fetchColumn() >= $cap) { $pdo->rollBack(); json_err('Bus is at capacity (BR-02)', 422); }

        $id = uuid();
        $pdo->prepare("INSERT INTO student_assignments (id, student_id, route_id, stop_id, bus_id, direction, effective_from)
                       VALUES (:i,:st,:r,:sp,:b,:dir,:ef)")
            ->execute([
                ':i' => $id, ':st' => $d['student_id'], ':r' => $d['route_id'],
                ':sp' => $stopId, ':b' => $busId, ':dir' => $dir,
                ':ef' => $d['effective_from'] ?? today_utc(),
            ]);
        // No return trips home: evening students ride the same line's PM run TO IUG.
        // Assigning the AM route also assigns its matching PM twin (same line, first pickup >=12:00)
        // with the same-named stop and bus, so evening booking works with one assignment step.
        if ($dir === 'to_school') {
            $fst = $pdo->prepare('SELECT scheduled_time FROM stops WHERE route_id=:r ORDER BY sequence ASC LIMIT 1');
            $fst->execute([':r' => $d['route_id']]);
            $thisFirst = $fst->fetchColumn() ?: null;
            $isPmRun = ($thisFirst !== null && $thisFirst !== false && (int)substr((string)$thisFirst, 0, 2) >= 12);
            if (!$isPmRun) {
                $base = preg_replace('/\s*\(?PM\)?\s*$/i', '', (string)($rt['name'] ?? ''));
                $rs = $pdo->prepare("SELECT id, name FROM routes WHERE school_id=:s AND id<>:rid AND direction='to_school' ORDER BY name");
                $rs->execute([':s' => $u['school_id'], ':rid' => $d['route_id']]);
                $pmRouteId = null;
                while ($row = $rs->fetch()) {
                    $cand = preg_replace('/\s*\(?PM\)?\s*$/i', '', (string)$row['name']);
                    if (strcasecmp(trim((string)$cand), trim((string)$base)) !== 0) continue;
                    $cf = route_first_scheduled_time((string)$row['id']);
                    if ($cf !== null && (int)substr($cf, 0, 2) >= 12) { $pmRouteId = (string)$row['id']; break; }
                }
                if ($pmRouteId) {
                    $ss = $pdo->prepare('SELECT name FROM stops WHERE id=:i'); $ss->execute([':i' => $stopId]);
                    $stopName = (string)$ss->fetchColumn();
                    $pmStop = null;
                    if ($stopName !== '') { $q = $pdo->prepare('SELECT id FROM stops WHERE route_id=:r AND name=:n ORDER BY sequence ASC LIMIT 1'); $q->execute([':r' => $pmRouteId, ':n' => $stopName]); $pmStop = $q->fetchColumn() ?: null; }
                    if (!$pmStop) { $q = $pdo->prepare('SELECT id FROM stops WHERE route_id=:r ORDER BY sequence ASC LIMIT 1'); $q->execute([':r' => $pmRouteId]); $pmStop = $q->fetchColumn() ?: null; }
                    if ($pmStop) {
                        $pdo->prepare("INSERT INTO student_assignments (id, student_id, route_id, stop_id, bus_id, direction, effective_from) VALUES (:i,:st,:r,:sp,:b,'to_school',:ef)")
                            ->execute([':i' => uuid(), ':st' => $d['student_id'], ':r' => $pmRouteId, ':sp' => $pmStop, ':b' => $busId, ':ef' => $d['effective_from'] ?? today_utc()]);
                    }
                }
            }
        }
        $retRoute = null; $retStop = null; // legacy return mirror disabled: never creates a from_school assignment
        if (false && $dir === 'to_school') {
            $base = preg_replace('/\\s*\\(?PM\\)?\\s*$/i', '', (string)($rt['name'] ?? ''));
            $rs = $pdo->prepare("SELECT id FROM routes WHERE school_id=:s AND direction='from_school' AND (name=:n OR name LIKE :like) ORDER BY name LIMIT 1");
            $like = '%' . str_replace('%', '\\%', $base) . '%';
            $rs->execute([':s' => $u['school_id'], ':n' => $base, ':like' => $like]);
            $retRoute = $rs->fetchColumn() ?: null;
        }
        if ($retRoute) {
            $ss = $pdo->prepare("SELECT id FROM stops WHERE route_id=:r ORDER BY sequence DESC LIMIT 1");
            $ss->execute([':r' => $retRoute]);
            $retStop = $ss->fetchColumn() ?: null;
            if ($retStop) {
                $pdo->prepare("INSERT INTO student_assignments (id, student_id, route_id, stop_id, bus_id, direction, effective_from)
                               VALUES (:i,:st,:r,:sp,:b,'from_school',:ef)")
                    ->execute([':i' => uuid(), ':st' => $d['student_id'], ':r' => $retRoute, ':sp' => $retStop, ':b' => $busId, ':ef' => $d['effective_from'] ?? today_utc()]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    audit_log('STUDENT_ASSIGNED', 'student_assignment', $id, $d);
    json_out(['id' => $id, 'stop_id' => $stopId, 'bus_id' => $busId]);
}

json_err('Unknown action', 404);

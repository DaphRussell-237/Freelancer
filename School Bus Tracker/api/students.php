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

if ($action === 'create') {
    require_method('POST');
    require_permission('student.manage');
    $d = body_json();
    $id = uuid();
    db()->prepare("INSERT INTO students (id, school_id, admission_no, full_name, rfid_tag, qr_code, consent_granted)
                   VALUES (:i,:s,:a,:n,:r,:q,:c)")
        ->execute([
            ':i' => $id, ':s' => $u['school_id'], ':a' => $d['admission_no'],
            ':n' => $d['full_name'], ':r' => $d['rfid_tag'] ?? null,
            ':q' => $d['qr_code'] ?? null, ':c' => (int)($d['consent_granted'] ?? 0),
        ]);
    audit_log('STUDENT_CREATED', 'student', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'assign') {
    require_method('POST');
    require_permission('student.manage');
    $d = body_json();

    // BR-01: enforce one active route/stop/bus per direction
    $chk = db()->prepare("SELECT id FROM student_assignments
                          WHERE student_id=:st AND direction=:dir AND active=1 AND (effective_to IS NULL OR effective_to >= CURDATE())");
    $chk->execute([':st' => $d['student_id'], ':dir' => $d['direction'] ?? 'to_school']);
    if ($chk->fetch()) json_err('Student already has an active assignment for this direction (BR-01)', 409);

    // BR-02: capacity check
    $cap = db()->prepare("SELECT capacity FROM buses WHERE id = :b");
    $cap->execute([':b' => $d['bus_id']]);
    $cap = (int)$cap->fetchColumn();
    $cnt = db()->prepare("SELECT COUNT(*) FROM student_assignments WHERE bus_id=:b AND direction=:dir AND active=1");
    $cnt->execute([':b' => $d['bus_id'], ':dir' => $d['direction'] ?? 'to_school']);
    $count = (int)$cnt->fetchColumn();
    if ($count >= $cap) json_err('Bus is at capacity (BR-02)', 422);

    $id = uuid();
    db()->prepare("INSERT INTO student_assignments (id, student_id, route_id, stop_id, bus_id, direction, effective_from)
                   VALUES (:i,:st,:r,:sp,:b,:dir,:ef)")
        ->execute([
            ':i' => $id, ':st' => $d['student_id'], ':r' => $d['route_id'],
            ':sp' => $d['stop_id'], ':b' => $d['bus_id'],
            ':dir' => $d['direction'] ?? 'to_school',
            ':ef' => $d['effective_from'] ?? today_utc(),
        ]);
    audit_log('STUDENT_ASSIGNED', 'student_assignment', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'link_guardian') {
    require_method('POST');
    require_permission('student.manage');
    $d = body_json();
    db()->prepare("INSERT IGNORE INTO student_guardians (student_id, guardian_id, authorized_for_pickup)
                   VALUES (:s,:g,:p)")
        ->execute([':s' => $d['student_id'], ':g' => $d['guardian_id'], ':p' => (int)($d['authorized'] ?? 1)]);
    audit_log('GUARDIAN_LINKED', 'student_guardian', null, $d);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);
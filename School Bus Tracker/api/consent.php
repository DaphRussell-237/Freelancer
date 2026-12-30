<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_any_permission(['consent.manage', 'student.view']);
    $where = ['s.school_id = :s'];
    $params = [':s' => $u['school_id']];
    if ($sid = qparam('student_id')) { $where[] = 'c.student_id = :sid'; $params[':sid'] = $sid; }
    $stmt = db()->prepare("SELECT c.*, stu.full_name, stu.admission_no FROM consent_records c
                            JOIN students stu ON stu.id=c.student_id
                            WHERE " . implode(' AND ', $where) . " ORDER BY c.granted_at DESC LIMIT 500");
    $stmt->execute($params);
    json_out(['consent' => $stmt->fetchAll()]);
}

if ($action === 'grant') {
    require_method('POST');
    require_permission('consent.manage');
    $d = body_json();
    require_fields($d, ['student_id', 'purpose', 'method', 'granted_by']);
    $stu = db()->prepare("SELECT id FROM students WHERE id=:i AND school_id=:s");
    $stu->execute([':i' => $d['student_id'], ':s' => $u['school_id']]);
    if (!$stu->fetch()) json_err('Student not found in your school', 404);
    $id = uuid();
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $pdo->prepare("INSERT INTO consent_records (id, student_id, purpose, method, granted_by) VALUES (:i,:st,:pu,:me,:gb)")
            ->execute([':i' => $id, ':st' => $d['student_id'], ':pu' => str_limit($d['purpose'], 80), ':me' => str_limit($d['method'], 40), ':gb' => str_limit($d['granted_by'], 160)]);
        $pdo->prepare("UPDATE students SET consent_granted=1 WHERE id=:i")->execute([':i' => $d['student_id']]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    audit_log('CONSENT_GRANTED', 'consent', $id, ['student_id' => $d['student_id'], 'purpose' => $d['purpose']]);
    json_out(['id' => $id]);
}

if ($action === 'revoke') {
    require_method('POST');
    require_permission('consent.manage');
    $d = body_json();
    require_fields($d, ['student_id']);
    $stu = db()->prepare("SELECT id FROM students WHERE id=:i AND school_id=:s");
    $stu->execute([':i' => $d['student_id'], ':s' => $u['school_id']]);
    if (!$stu->fetch()) json_err('Student not found in your school', 404);
    db()->prepare("UPDATE students SET consent_granted=0 WHERE id=:i")->execute([':i' => $d['student_id']]);
    audit_log('CONSENT_REVOKED', 'student', $d['student_id']);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

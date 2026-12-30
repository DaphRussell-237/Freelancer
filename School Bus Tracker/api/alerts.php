<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_any_permission(['track.view', 'trip.view', 'alert.ack']);
    $where = ['a.school_id = :s'];
    $params = [':s' => $u['school_id']];
    if ($status = qparam('status')) { $where[] = 'a.status = :st'; $params[':st'] = $status; }
    if ($sev = qparam('severity')) { $where[] = 'a.severity = :sev'; $params[':sev'] = $sev; }
    if ($type = qparam('type')) { $where[] = 'a.type = :ty'; $params[':ty'] = $type; }
    $limit = max(1, min(500, (int)(qparam('limit', 100) ?: 100)));
    $stmt = db()->prepare("SELECT a.*, t.route_id, ack.full_name AS acknowledged_by_name
                            FROM alerts a
                            LEFT JOIN trips t ON t.id = a.trip_id
                            LEFT JOIN users ack ON ack.id = a.acknowledged_by
                            WHERE " . implode(' AND ', $where) . " ORDER BY a.created_at DESC LIMIT $limit");
    $stmt->execute($params);
    json_out(['alerts' => $stmt->fetchAll()]);
}

if ($action === 'create') {
    require_method('POST');
    require_any_permission(['trip.manage', 'track.ingest', 'incident.manage']);
    $d = body_json();
    require_fields($d, ['type']);
    enum_in($d['severity'] ?? 'medium', ['low','medium','high','critical'], 'severity');
    if (!empty($d['trip_id'])) {
        $t = db()->prepare("SELECT id FROM trips WHERE id=:i AND school_id=:s");
        $t->execute([':i' => $d['trip_id'], ':s' => $u['school_id']]);
        if (!$t->fetch()) json_err('Trip not found in your school', 404);
    }
    $id = uuid();
    db()->prepare("INSERT INTO alerts (id, trip_id, school_id, type, severity, status, message)
                   VALUES (:i,:t,:s,:ty,:sev,'open',:msg)")
        ->execute([
            ':i' => $id, ':t' => $d['trip_id'] ?? null, ':s' => $u['school_id'],
            ':ty' => str_limit($d['type'], 60), ':sev' => $d['severity'] ?? 'medium',
            ':msg' => str_limit($d['message'] ?? null, 255),
        ]);
    audit_log('ALERT_CREATED', 'alert', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'acknowledge') {
    require_method('POST');
    require_permission('alert.ack');
    $d = body_json();
    require_fields($d, ['id']);
    db()->prepare("UPDATE alerts SET status='acknowledged', acknowledged_by=:by, acknowledged_at=UTC_TIMESTAMP()
                   WHERE id=:i AND school_id=:s AND status='open'")
        ->execute([':by' => $u['id'], ':i' => $d['id'], ':s' => $u['school_id']]);
    audit_log('ALERT_ACKNOWLEDGED', 'alert', $d['id']);
    json_out(['ok' => true]);
}

if ($action === 'close') {
    require_method('POST');
    require_permission('alert.ack');
    $d = body_json();
    require_fields($d, ['id']);
    db()->prepare("UPDATE alerts SET status='closed' WHERE id=:i AND school_id=:s")
        ->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    audit_log('ALERT_CLOSED', 'alert', $d['id']);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

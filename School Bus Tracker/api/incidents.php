<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_any_permission(['incident.view', 'incident.manage', 'trip.view']);
    $where = ['i.school_id = :s'];
    $params = [':s' => $u['school_id']];
    if ($status = qparam('status')) { $where[] = 'i.status = :st'; $params[':st'] = $status; }
    if ($sev = qparam('severity')) { $where[] = 'i.severity = :sev'; $params[':sev'] = $sev; }
    $limit = max(1, min(500, (int)(qparam('limit', 100) ?: 100)));
    $stmt = db()->prepare("SELECT i.*, rep.full_name AS reported_by_name, ack.full_name AS acknowledged_by_name
                            FROM incidents i
                            LEFT JOIN users rep ON rep.id = i.reported_by
                            LEFT JOIN users ack ON ack.id = i.acknowledged_by
                            WHERE " . implode(' AND ', $where) . " ORDER BY i.created_at DESC LIMIT $limit");
    $stmt->execute($params);
    json_out(['incidents' => $stmt->fetchAll()]);
}

if ($action === 'create') {
    require_method('POST');
    require_any_permission(['incident.manage', 'trip.manage']);
    $d = body_json();
    require_fields($d, ['type']);
    enum_in($d['severity'] ?? 'medium', ['low','medium','high','critical'], 'severity');
    if (!empty($d['trip_id'])) {
        $t = db()->prepare("SELECT id FROM trips WHERE id=:i AND school_id=:s");
        $t->execute([':i' => $d['trip_id'], ':s' => $u['school_id']]);
        if (!$t->fetch()) json_err('Trip not found in your school', 404);
    }
    $id = uuid();
    db()->prepare("INSERT INTO incidents (id, trip_id, school_id, type, severity, status, description, reported_by)
                   VALUES (:i,:t,:s,:ty,:sev,'open',:desc,:by)")
        ->execute([
            ':i' => $id, ':t' => $d['trip_id'] ?? null, ':s' => $u['school_id'],
            ':ty' => str_limit($d['type'], 60), ':sev' => $d['severity'] ?? 'medium',
            ':desc' => isset($d['description']) ? substr((string)$d['description'], 0, 4000) : null,
            ':by' => $u['id'],
        ]);
    // High/critical incidents also raise an alert.
    if (in_array($d['severity'] ?? 'medium', ['high','critical'], true)) {
        db()->prepare("INSERT INTO alerts (id, incident_id, trip_id, school_id, type, severity, status, message)
                       VALUES (:i,:inc,:t,:s,'incident',:sev,'open',:msg)")
            ->execute([':i' => uuid(), ':inc' => $id, ':t' => $d['trip_id'] ?? null, ':s' => $u['school_id'],
                       ':sev' => $d['severity'], ':msg' => str_limit($d['type'], 255)]);
    }
    audit_log('INCIDENT_CREATED', 'incident', $id, $d);
    json_out(['id' => $id]);
}

if ($action === 'update') {
    require_method('POST');
    require_permission('incident.manage');
    $d = body_json();
    require_fields($d, ['id']);
    $inc = db()->prepare("SELECT * FROM incidents WHERE id=:i AND school_id=:s");
    $inc->execute([':i' => $d['id'], ':s' => $u['school_id']]);
    $row = $inc->fetch();
    if (!$row) json_err('Incident not found', 404);
    $newStatus = $d['status'] ?? $row['status'];
    enum_in($newStatus, ['open','acknowledged','in_review','closed'], 'status');
    $sets = ['status = :st']; $params = [':st' => $newStatus, ':i' => $d['id']];
    if ($newStatus === 'acknowledged') { $sets[] = 'acknowledged_by = :aby'; $params[':aby'] = $u['id']; $sets[] = 'acknowledged_at = UTC_TIMESTAMP()'; }
    if ($newStatus === 'closed') { $sets[] = 'closed_at = UTC_TIMESTAMP()'; $sets[] = 'close_notes = :cn'; $params[':cn'] = isset($d['close_notes']) ? substr((string)$d['close_notes'], 0, 4000) : null; }
    if (isset($d['severity'])) { enum_in($d['severity'], ['low','medium','high','critical'], 'severity'); $sets[] = 'severity = :sev'; $params[':sev'] = $d['severity']; }
    if (isset($d['description'])) { $sets[] = 'description = :desc'; $params[':desc'] = substr((string)$d['description'], 0, 4000); }
    db()->prepare("UPDATE incidents SET " . implode(', ', $sets) . " WHERE id = :i")->execute($params);
    audit_log('INCIDENT_UPDATED', 'incident', $d['id'], ['status' => $newStatus]);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

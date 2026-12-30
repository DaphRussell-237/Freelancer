<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    // Own notifications (or all for managers).
    $where = ['1=1'];
    $params = [];
    if (!has_permission('user.manage') && !has_permission('track.view')) {
        $where[] = '(n.recipient_user_id = :uid OR n.recipient_user_id IS NULL)';
        $params[':uid'] = $u['id'];
    }
    if ($status = qparam('status')) { $where[] = 'n.status = :st'; $params[':st'] = $status; }
    $limit = max(1, min(500, (int)(qparam('limit', 100) ?: 100)));
    $stmt = db()->prepare("SELECT n.* FROM notifications n WHERE " . implode(' AND ', $where) . " ORDER BY n.created_at DESC LIMIT $limit");
    $stmt->execute($params);
    json_out(['notifications' => $stmt->fetchAll()]);
}

if ($action === 'create') {
    require_method('POST');
    require_any_permission(['user.manage', 'incident.manage', 'trip.manage']);
    $d = body_json();
    require_fields($d, ['channel', 'event_type', 'title', 'body']);
    enum_in($d['channel'], ['push','email','sms','web'], 'channel');
    if (!empty($d['recipient_user_id'])) {
        $r = db()->prepare("SELECT id FROM users WHERE id=:i AND tenant_id=:t");
        $r->execute([':i' => $d['recipient_user_id'], ':t' => $u['tenant_id']]);
        if (!$r->fetch()) json_err('Recipient not found in your tenant', 404);
    }
    if (!empty($d['related_trip_id'])) {
        $r = db()->prepare("SELECT id FROM trips WHERE id=:i AND school_id=:s");
        $r->execute([':i' => $d['related_trip_id'], ':s' => $u['school_id']]);
        if (!$r->fetch()) json_err('Trip not found in your school', 404);
    }
    $id = uuid();
    db()->prepare("INSERT INTO notifications (id, recipient_user_id, channel, event_type, title, body, status, related_trip_id, related_alert_id)
                   VALUES (:i,:ru,:ch,:et,:ti,:bo,'queued',:rt,:ra)")
        ->execute([
            ':i' => $id, ':ru' => $d['recipient_user_id'] ?? null, ':ch' => $d['channel'],
            ':et' => str_limit($d['event_type'], 60), ':ti' => str_limit($d['title'], 160),
            ':bo' => substr((string)$d['body'], 0, 4000),
            ':rt' => $d['related_trip_id'] ?? null, ':ra' => $d['related_alert_id'] ?? null,
        ]);
    audit_log('NOTIFICATION_CREATED', 'notification', $id, ['channel' => $d['channel'], 'event_type' => $d['event_type']]);
    json_out(['id' => $id]);
}

if ($action === 'mark_sent' || $action === 'mark_failed') {
    require_method('POST');
    require_any_permission(['user.manage', 'incident.manage', 'trip.manage']);
    $d = body_json();
    require_fields($d, ['id']);
    $new = ($action === 'mark_sent') ? 'sent' : 'failed';
    db()->prepare("UPDATE notifications SET status=:st, attempts=attempts+1, last_error=:le, sent_at=IF(:st2='sent', UTC_TIMESTAMP(), sent_at) WHERE id=:i")
        ->execute([':st' => $new, ':st2' => $new, ':le' => isset($d['error']) ? substr((string)$d['error'], 0, 1000) : null, ':i' => $d['id']]);
    json_out(['ok' => true]);
}

json_err('Unknown action', 404);

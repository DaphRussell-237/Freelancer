<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'list');

if ($action === 'list') {
    require_permission('audit.view');
    $where = ['1=1'];
    $params = [];
    // Scope to audit rows whose actor belongs to the caller's school (plus system rows).
    $where[] = "(u.school_id = :s OR a.actor_user_id IS NULL)";
    $params[':s'] = $u['school_id'];
    if ($q = trim((string)(qparam('q', '') ?? ''))) {
        $where[] = "(a.action LIKE :q OR a.detail LIKE :q OR u.full_name LIKE :q)";
        $params[':q'] = '%' . $q . '%';
    }
    if ($entity = qparam('entity')) { $where[] = 'a.entity_type = :et'; $params[':et'] = $entity; }
    $limit = max(1, min(500, (int)(qparam('limit', 100) ?: 100)));
    $offset = max(0, (int)(qparam('offset', 0) ?: 0));
    $sql = "SELECT a.*, u.full_name AS actor_name FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
            WHERE " . implode(' AND ', $where) . " ORDER BY a.occurred_at DESC LIMIT $limit OFFSET $offset";
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$r) { if (!empty($r['detail']) && is_string($r['detail'])) $r['detail'] = json_decode($r['detail'], true); }
    json_out(['audit' => $rows]);
}

if ($action === 'export') {
    require_permission('audit.view');
    require_permission('data.export');
    $stmt = db()->prepare("SELECT a.occurred_at, a.actor_role, u.full_name AS actor, a.action, a.entity_type, a.entity_id, a.detail, a.ip
                            FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
                            WHERE (u.school_id = :s OR a.actor_user_id IS NULL) ORDER BY a.occurred_at DESC LIMIT 5000");
    $stmt->execute([':s' => $u['school_id']]);
    $rows = $stmt->fetchAll();
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="audit-log.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['occurred_at','actor_role','actor','action','entity_type','entity_id','detail','ip']);
    foreach ($rows as $r) fputcsv($out, array_values($r));
    fclose($out);
    exit;
}

json_err('Unknown action', 404);

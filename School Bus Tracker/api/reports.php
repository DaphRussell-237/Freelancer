<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'summary');

function csv_out(array $headers, array $rows, string $filename): void {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    $out = fopen('php://output', 'w');
    fputcsv($out, $headers);
    foreach ($rows as $r) fputcsv($out, $r);
    fclose($out);
    exit;
}

if ($action === 'trips_by_day') {
    require_permission('report.view');
    $days = max(1, min(90, (int)(qparam('days', 12) ?: 12)));
    $stmt = db()->prepare("SELECT service_date, COUNT(*) AS trips,
        SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled
        FROM trips WHERE school_id=:s AND service_date >= DATE_SUB(CURDATE(), INTERVAL $days DAY)
        GROUP BY service_date ORDER BY service_date");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['days' => $stmt->fetchAll()]);
}

if ($action === 'route_utilisation') {
    require_permission('report.view');
    $stmt = db()->prepare("SELECT r.id AS route_id, r.name, r.direction,
        COUNT(DISTINCT t.id) AS trips,
        COUNT(sa.id) AS assigned_students
        FROM routes r
        LEFT JOIN trips t ON t.route_id=r.id AND t.school_id=:s
        LEFT JOIN student_assignments sa ON sa.route_id=r.id AND sa.active=1
        WHERE r.school_id=:s GROUP BY r.id, r.name, r.direction ORDER BY r.name");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['routes' => $stmt->fetchAll()]);
}

if ($action === 'seats') {
    require_permission('report.view');
    $date = qparam('date', today_utc());
    $stmt = db()->prepare("SELECT t.direction,
        COALESCE(SUM(b.capacity),0) AS capacity,
        COALESCE(SUM(CASE WHEN r.status='reserved' THEN 1 ELSE 0 END),0) AS reserved,
        COALESCE(SUM(CASE WHEN r.status='occupied' THEN 1 ELSE 0 END),0) AS occupied,
        COALESCE(SUM(CASE WHEN r.status='expired' THEN 1 ELSE 0 END),0) AS expired,
        COALESCE(SUM(CASE WHEN r.status='cancelled' THEN 1 ELSE 0 END),0) AS cancelled
        FROM trips t JOIN buses b ON b.id=t.bus_id
        LEFT JOIN seat_reservations r ON r.trip_id=t.id
        WHERE t.school_id=:s AND t.service_date=:d GROUP BY t.direction");
    $stmt->execute([':s' => $u['school_id'], ':d' => $date]);
    json_out(['date' => $date, 'seats' => $stmt->fetchAll()]);
}

if ($action === 'alerts_summary') {
    require_permission('report.view');
    $stmt = db()->prepare("SELECT type, severity, status, COUNT(*) AS n FROM alerts WHERE school_id=:s GROUP BY type, severity, status ORDER BY n DESC");
    $stmt->execute([':s' => $u['school_id']]);
    json_out(['alerts' => $stmt->fetchAll()]);
}

if ($action === 'export_trips') {
    require_permission('report.export');
    $stmt = db()->prepare("SELECT t.service_date, r.name AS route, t.direction, b.plate_no, d.full_name AS driver, t.status, t.started_at, t.ended_at
                            FROM trips t JOIN routes r ON r.id=t.route_id JOIN buses b ON b.id=t.bus_id JOIN drivers d ON d.id=t.driver_id
                            WHERE t.school_id=:s ORDER BY t.service_date DESC LIMIT 5000");
    $stmt->execute([':s' => $u['school_id']]);
    $rows = [];
    foreach ($stmt->fetchAll() as $r) $rows[] = array_values($r);
    csv_out(['service_date','route','direction','plate_no','driver','status','started_at','ended_at'], $rows, 'trips-report.csv');
}

if ($action === 'export_students') {
    require_permission('report.export');
    require_permission('data.export');
    $stmt = db()->prepare("SELECT admission_no AS matricule_no, full_name, programme, study_level, status FROM students WHERE school_id=:s ORDER BY full_name");
    $stmt->execute([':s' => $u['school_id']]);
    $rows = [];
    foreach ($stmt->fetchAll() as $r) $rows[] = array_values($r);
    csv_out(['matricule_no','full_name','programme','study_level','status'], $rows, 'students.csv');
}

json_err('Unknown action', 404);

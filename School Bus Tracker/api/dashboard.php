<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();

if (!has_permission('track.view') && !has_permission('trip.view') && !has_permission('bus.view')) {
    json_err('Forbidden', 403);
}
$s = $u['school_id'];
$today = today_utc();

$q = function (string $sql, array $params = []) {
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt;
};

$stats = [];
$stats['buses_total'] = (int)$q("SELECT COUNT(*) FROM buses WHERE school_id=:s", [':s' => $s])->fetchColumn();
$stats['buses_active'] = (int)$q("SELECT COUNT(*) FROM buses WHERE school_id=:s AND status='active'", [':s' => $s])->fetchColumn();
$stats['drivers_active'] = (int)$q("SELECT COUNT(*) FROM drivers WHERE school_id=:s AND status='active'", [':s' => $s])->fetchColumn();
$stats['students_total'] = (int)$q("SELECT COUNT(*) FROM students WHERE school_id=:s AND status='active'", [':s' => $s])->fetchColumn();
$stats['trips_today'] = (int)$q("SELECT COUNT(*) FROM trips WHERE school_id=:s AND service_date=:d", [':s' => $s, ':d' => $today])->fetchColumn();
$stats['trips_running'] = (int)$q("SELECT COUNT(*) FROM trips WHERE school_id=:s AND service_date=:d AND status IN ('started','paused')", [':s' => $s, ':d' => $today])->fetchColumn();
$stats['open_alerts'] = (int)$q("SELECT COUNT(*) FROM alerts WHERE school_id=:s AND status='open'", [':s' => $s])->fetchColumn();
$stats['open_incidents'] = (int)$q("SELECT COUNT(*) FROM incidents WHERE school_id=:s AND status='open'", [':s' => $s])->fetchColumn();

$seats = $q("SELECT
    COALESCE(SUM(CASE WHEN r.status='reserved' THEN 1 ELSE 0 END),0) AS reserved,
    COALESCE(SUM(CASE WHEN r.status='occupied' THEN 1 ELSE 0 END),0) AS occupied
    FROM seat_reservations r JOIN trips t ON t.id=r.trip_id
    WHERE t.school_id=:s AND t.service_date=:d", [':s' => $s, ':d' => $today])->fetch();
$stats['seats_reserved'] = (int)($seats['reserved'] ?? 0);
$stats['seats_occupied'] = (int)($seats['occupied'] ?? 0);
$capRow = $q("SELECT COALESCE(SUM(b.capacity),0) FROM trips t JOIN buses b ON b.id=t.bus_id WHERE t.school_id=:s AND t.service_date=:d", [':s' => $s, ':d' => $today])->fetchColumn();
$stats['seats_capacity_today'] = (int)($capRow ?: 0);
$stats['seats_available'] = max(0, $stats['seats_capacity_today'] - $stats['seats_reserved'] - $stats['seats_occupied']);

$activeTrips = $q("SELECT t.*, r.name AS route_name, b.plate_no, d.full_name AS driver_name
                   FROM trips t JOIN routes r ON r.id=t.route_id JOIN buses b ON b.id=t.bus_id JOIN drivers d ON d.id=t.driver_id
                   WHERE t.school_id=:s AND t.service_date=:d AND t.status IN ('started','paused')
                   ORDER BY t.started_at DESC LIMIT 20", [':s' => $s, ':d' => $today])->fetchAll();

$recentAlerts = $q("SELECT * FROM alerts WHERE school_id=:s ORDER BY created_at DESC LIMIT 10", [':s' => $s])->fetchAll();

$recentAudit = [];
if (has_permission('audit.view')) {
    $recentAudit = $q("SELECT a.*, u.full_name AS actor_name FROM audit_log a LEFT JOIN users u ON u.id=a.actor_user_id
                       WHERE u.school_id=:s OR a.actor_user_id IS NULL ORDER BY a.occurred_at DESC LIMIT 10", [':s' => $s])->fetchAll();
}

$school = $q("SELECT id, name, code, short_name, city, country, address, lat, lng, timezone, morning_booking_start, morning_booking_end, evening_booking_start, evening_booking_end FROM schools WHERE id=:s", [':s' => $s])->fetch();

json_out([
    'school' => $school ?: null,
    'stats' => $stats,
    'active_trips' => $activeTrips,
    'recent_alerts' => $recentAlerts,
    'recent_audit' => $recentAudit,
]);

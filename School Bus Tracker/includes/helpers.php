<?php
declare(strict_types=1);

// All database timestamps are UTC (UTC_TIMESTAMP() in SQL). Pin PHP to UTC so
// strtotime()/time() comparisons against DB values are consistent everywhere.
date_default_timezone_set('UTC');

function db(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    $c = require __DIR__ . '/../config/database.php';
    $dsn = "mysql:host={$c['host']};port={$c['port']};dbname={$c['name']};charset=utf8mb4";
    $pdo = new PDO($dsn, $c['user'], $c['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function uuid(): string {
    $d = random_bytes(16);
    $d[6] = chr((ord($d[6]) & 0x0f) | 0x40);
    $d[8] = chr((ord($d[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($d), 4));
}

function json_out($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_err(string $msg, int $status = 400, array $extra = []): void {
    json_out(array_merge(['error' => $msg], $extra), $status);
}

function body_json(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $d = json_decode($raw, true);
    return is_array($d) ? $d : [];
}

function require_method(string $m): void {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $m) {
        json_err("Method $m required", 405);
    }
}

function qparam(string $k, $default = null) {
    return $_GET[$k] ?? $default;
}

function now_utc(): string { return gmdate('Y-m-d H:i:s'); }
function today_utc(): string { return gmdate('Y-m-d'); }

// School-local (Africa/Douala) wall-clock helpers for the booking windows.
function school_now(string $tz = 'Africa/Douala'): DateTimeImmutable {
    try { return new DateTimeImmutable('now', new DateTimeZone($tz)); }
    catch (Throwable $e) { return new DateTimeImmutable('now', new DateTimeZone('Africa/Douala')); }
}
function school_today(string $tz = 'Africa/Douala'): string { return school_now($tz)->format('Y-m-d'); }
function school_minutes(string $tz = 'Africa/Douala'): int { $n = school_now($tz); return ((int)$n->format('H')) * 60 + (int)$n->format('i'); }
function hhmm_to_minutes(string $hm): int { $p = explode(':', substr($hm, 0, 5)); return ((int)($p[0] ?? 0)) * 60 + (int)($p[1] ?? 0); }
// Which booking window is open now for a school row: 'morning' | 'evening' | null.
function open_booking_window(array $school, string $tz = 'Africa/Douala'): ?string {
    $now = school_minutes($tz);
    $win = static function ($a, $b) use ($now): bool {
        $s = hhmm_to_minutes((string)$a); $e = hhmm_to_minutes((string)$b);
        return $s <= $e ? ($now >= $s && $now <= $e) : ($now >= $s || $now <= $e);
    };
    if ($win($school['morning_booking_start'] ?? '06:00:00', $school['morning_booking_end'] ?? '07:40:00')) return 'morning';
    if ($win($school['evening_booking_start'] ?? '16:00:00', $school['evening_booking_end'] ?? '17:00:00')) return 'evening';
    return null;
}
// Session of a run (trip/route) for booking windows. Both sessions run TO IUG, so session is
// told apart by the route's first scheduled pickup: >=12:00 = evening run, otherwise morning.
function trip_journey(array $trip, ?string $routeFirstTime = null): string {
    if (($trip['direction'] ?? '') === 'from_school') return 'evening'; // legacy rows only
    if ($routeFirstTime !== null && $routeFirstTime !== '') return ((int)substr($routeFirstTime, 0, 2) >= 12) ? 'evening' : 'morning';
    return 'morning';
}
function route_first_scheduled_time(string $routeId): ?string {
    $st = db()->prepare('SELECT scheduled_time FROM stops WHERE route_id=:r ORDER BY sequence ASC LIMIT 1');
    $st->execute([':r' => $routeId]);
    $v = $st->fetchColumn();
    return ($v === false || $v === null || $v === '') ? null : (string)$v;
}

function client_ip(): string {
    // Only trust X-Forwarded-For behind a trusted proxy (TRUST_PROXY=1).
    if (getenv('TRUST_PROXY') === '1' && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR']);
        return trim((string)$parts[0]);
    }
    return (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
}

function user_agent(): string {
    return substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 250);
}

function app_debug(): bool { return getenv('APP_DEBUG') === '1'; }

/** Global handler: never leak SQLSTATE/stack traces to clients. */
function install_error_handler(): void {
    static $done = false;
    if ($done) return;
    $done = true;
    ini_set('display_errors', app_debug() ? '1' : '0');
    set_exception_handler(function (Throwable $e): void {
        error_log('API exception: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
        if (app_debug()) {
            json_out(['error' => $e->getMessage(), 'trace' => $e->getTraceAsString()], 500);
        }
        json_err('Internal server error', 500);
    });
}
install_error_handler();

// ---------- validation helpers ----------
function require_fields(array $d, array $fields): void {
    foreach ($fields as $f) {
        if (!isset($d[$f]) || $d[$f] === null || (is_string($d[$f]) && trim($d[$f]) === '')) {
            json_err("$f required", 422);
        }
    }
}
function valid_email(string $e): bool { return (bool)filter_var($e, FILTER_VALIDATE_EMAIL); }
function valid_lat($v): bool { return is_numeric($v) && (float)$v >= -90 && (float)$v <= 90; }
function valid_lng($v): bool { return is_numeric($v) && (float)$v >= -180 && (float)$v <= 180; }
function enum_in($v, array $allowed, string $field): void {
    if (!in_array($v, $allowed, true)) json_err("$field must be one of: " . implode(', ', $allowed), 422);
}
function str_limit($v, int $max): ?string {
    if ($v === null) return null;
    $s = trim((string)$v);
    return $s === '' ? null : substr($s, 0, $max);
}
function int_range($v, int $min, int $max, $default = null) {
    if ($v === null) return $default;
    $i = (int)$v;
    if ($i < $min || $i > $max) json_err("value out of range ($min-$max)", 422);
    return $i;
}
function hash_token(string $raw): string { return hash('sha256', $raw); }

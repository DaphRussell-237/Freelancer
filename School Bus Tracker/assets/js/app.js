/* ==========================================================================
   School Bus Tracker — core SPA engine
   Auth, theme, RBAC (Administrator · Driver · Student), data store,
   router, overview, shared UI helpers.
   NOTE: Data is a realistic simulated dataset kept in the browser so the
   whole UI is usable without a server. Swap SB.Store calls for api/*.php
   endpoints when the backend is ready.
   ========================================================================== */
(function () {
  'use strict';

  const SB = (window.SB = window.SB || {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad2 = (n) => String(n).padStart(2, '0');
  const uid = (p = 'id') => p + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  SB.$ = $; SB.$$ = $$; SB.esc = esc; SB.uid = uid; SB.clone = clone; SB.cap = cap;
  const T = (k) => (SB.lang ? SB.lang.t(k) : k); SB.t = T;
  const LT = (en, fr) => (SB.lang && SB.lang.isFr() ? fr : en); SB.LT = LT;
  function applyStaticStrings() {
    const L = SB.lang; if (!L) return; const fr = L.isFr(); const set = (sel, txt) => { const el = $(sel); if (el) el.textContent = txt; };
    document.documentElement.lang = L.get();
    // login page (index.php)
    set('label[for="email"]', fr ? T('email') : 'Email address');
    set('label[for="password"]', fr ? T('password') : 'Password');
    const pw = $('#password'); if (pw) pw.placeholder = fr ? T('yourpassword') : 'Your password';
    const rem = $('#remember'); if (rem) { const lab = rem.closest('label'); if (lab) lab.childNodes[lab.childNodes.length - 1].textContent = ' ' + (fr ? T('remember') : 'Remember me'); }
    set('#forgotBtn', fr ? T('forgot') : 'Forgot password?');
    set('#loginBtn', fr ? T('signin') : 'Sign in to dashboard');
    $$('.auth-card .hint').forEach((el) => { el.innerHTML = fr ? T('hintAuth') : 'Protected by role-based permissions and audit logging.<br>Sign in with the account provided by your school administrator.'; });
    $$('.auth-brand p').forEach((el) => { el.textContent = fr ? T('brandSub') : 'Institut Universitaire du Golfe de Guinée (IUG) — live school bus tracking in Douala, Cameroon.'; });
    const sideH = $('.auth-side-inner h2'); if (sideH) sideH.innerHTML = fr ? T('sideTitle') : 'Every journey,<br>visible in real time.';
    const feats = ['featLive', 'featFleet', 'featAlerts', 'featSeats', 'featStudent'];
    const enFeats = ['Live map', 'Fleet & routes', 'Instant alerts', 'Seat booking', 'Student view'];
    $$('.auth-side .feature-list li').forEach((li, i) => { if (feats[i]) li.firstChild.textContent = (fr ? T(feats[i]) : enFeats[i]) + ' — '; });
    $$('.auth-stats > div').forEach((dEl, i) => { const sp = dEl.querySelector('span'); if (sp) sp.textContent = fr ? T(['statTables', 'statRoles', 'statPerms'][i]) : ['data tables', 'roles', 'permissions'][i]; });
    document.title = document.getElementById('loginForm') ? (fr ? 'Se connecter · School Bus Tracker' : 'Sign in · School Bus Tracker') : (fr ? 'Tableau de bord · School Bus Tracker' : 'Dashboard · School Bus Tracker');
    // dashboard shell
    set('#logoutBtn span', fr ? T('signout') : 'Sign out');
    set('#switchBtn span', fr ? T('switchaccount') : 'Switch account');
    set('#appFoot', fr ? T('footer') + ' · ' + T('alllogged') : 'School Bus Tracker · Institut Universitaire du Golfe de Guinée (IUG) · All actions are audit-logged');
    const lt = $('#langToggle'); if (lt) { lt.textContent = fr ? 'EN' : 'FR'; lt.setAttribute('aria-label', fr ? 'Switch to English' : 'Passer au français'); }
    const skip = $('.skip-link'); if (skip) skip.textContent = fr ? T('skip') : 'Skip to content';
    const aria = (sel, txt) => { const el = $(sel); if (el) el.setAttribute('aria-label', txt); };
    aria('#menuBtn', fr ? T('openmenu') : 'Open menu'); aria('#sidebarClose', fr ? T('closemenu') : 'Close menu');
    aria('#notifBtn', fr ? T('notifications') : 'Notifications'); aria('#themeLight', fr ? T('lighttheme') : 'Light theme'); aria('#themeDark', fr ? T('darktheme') : 'Dark theme');
    const sb = $('#sidebar'); if (sb) sb.setAttribute('aria-label', fr ? 'Principal' : 'Primary');
    const tpw = $('#togglePw'); if (pw && tpw) { const show = pw.type === 'password'; tpw.setAttribute('aria-label', show ? (fr ? T('showpassword') : 'Show password') : (fr ? T('hidepassword') : 'Hide password')); const sp = tpw.querySelector('span'); if (sp) sp.textContent = show ? (fr ? T('show') : 'Show') : (fr ? T('hide') : 'Hide'); }
  }
  SB.applyStaticStrings = applyStaticStrings;
  function wireLangToggle(onChange) {
    const b = $('#langToggle'); if (!b || b._langWired) return; b._langWired = true;
    b.addEventListener('click', () => { if (!SB.lang) return; SB.lang.toggle(); applyStaticStrings(); if (onChange) onChange(); if (typeof SB.applyI18n === 'function') SB.applyI18n(); });
  }
  SB.wireLangToggle = wireLangToggle;

  /* ---------------- time helpers ---------------- */
  const fmtTime = (d) => { const x = new Date(d); return pad2(x.getHours()) + ':' + pad2(x.getMinutes()); };
  const fmtDate = (d) => { const x = new Date(d); return x.toLocaleDateString(SB.lang && SB.lang.isFr() ? 'fr-FR' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' }); };
  const fmtShort = (d) => { const x = new Date(d); return x.toLocaleDateString(SB.lang && SB.lang.isFr() ? 'fr-FR' : 'en-GB', { day: '2-digit', month: 'short' }); };
  const relTime = (d) => {
    const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
    if (s < 45) return SB.lang && SB.lang.isFr() ? 'à l’instant' : 'just now';
    if (s < 3600) return Math.round(s / 60) + (SB.lang && SB.lang.isFr() ? ' min' : ' min ago');
    if (s < 86400) return Math.round(s / 3600) + (SB.lang && SB.lang.isFr() ? ' h' : ' h ago');
    return fmtShort(d) + ' ' + fmtTime(d); // unchanged
  };
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
  const minsAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
  SB.fmtTime = fmtTime; SB.fmtDate = fmtDate; SB.fmtShort = fmtShort; SB.relTime = relTime; SB.todayStr = todayStr; SB.minsAgo = minsAgo;

  /* ---------------- roles & permissions (mirrors database/schema.sql) ---------------- */
  const ROLES = {
    ADM: { label: 'Administrator', short: 'Admin', perms: ['bus.view', 'bus.manage', 'driver.view', 'driver.manage', 'route.view', 'route.manage', 'student.view', 'student.manage', 'booking.manage', 'booking.book', 'trip.view', 'trip.manage', 'track.view', 'incident.view', 'incident.manage', 'alert.ack', 'report.view', 'report.export', 'audit.view', 'user.manage', 'config.manage', 'school.manage', 'data.import', 'data.export', 'consent.manage'] },
    DRV: { label: 'Driver', short: 'Driver', perms: ['trip.view', 'trip.manage', 'track.ingest', 'incident.manage', 'student.view'] },
    STU: { label: 'Student', short: 'Student', perms: ['trip.view', 'track.view', 'booking.book'] }
  };
  SB.ROLES = ROLES;

  /* ---------------- seed data ---------------- */
  function seedData() {
    const today = todayStr();
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const school = { id: 'sch-1', name: 'Institut Universitaire du Golfe de Guinée', short_name: 'IUG', code: 'IUG', timezone: 'Africa/Douala', city: 'Douala', country: 'Cameroon', address: 'Ndokoti, PK8, Bassa - Douala 3rd Subdivision, BP 12 489 Douala', lat: 4.0419242, lng: 9.7542796, geofence_radius_m: 80, dwell_seconds: 20, stale_threshold_s: 60, delay_threshold_min: 10, grace_period_minutes: 3, booking_windows: { morning: { start: '06:00', end: '07:40' }, evening: { start: '16:00', end: '17:00' } }, morning_booking_start: '06:00', morning_booking_end: '07:40', evening_booking_start: '16:00', evening_booking_end: '17:00', quiet_hours_start: '21:00', quiet_hours_end: '05:30' };

    const buses = [
      { id: 'bus-1', plate_no: 'LT 1234 AB', model: 'Volvo 9400', capacity: 40, status: 'active', gps_device_id: 'GPS-1001', insurance_expiry: '2027-03-31', inspection_expiry: '2027-01-15' },
      { id: 'bus-2', plate_no: 'LT 5678 CD', model: 'Isuzu FRR', capacity: 33, status: 'active', gps_device_id: 'GPS-1002', insurance_expiry: '2027-06-30', inspection_expiry: '2026-12-28' },
      { id: 'bus-3', plate_no: 'LT 9012 EF', model: 'Toyota Coaster', capacity: 26, status: 'active', gps_device_id: 'GPS-1003', insurance_expiry: '2027-02-14', inspection_expiry: '2027-04-02' },
      { id: 'bus-4', plate_no: 'LT 3456 GH', model: 'Mercedes OH 1626', capacity: 48, status: 'active', gps_device_id: 'GPS-1004', insurance_expiry: '2026-12-27', inspection_expiry: '2027-05-20' },
      { id: 'bus-5', plate_no: 'LT 7890 IJ', model: 'Isuzu NQR', capacity: 33, status: 'maintenance', gps_device_id: 'GPS-1005', insurance_expiry: '2027-08-11', inspection_expiry: '2027-08-11' }
    ];

    const drivers = [
      { id: 'drv-1', full_name: 'Peter Kamau', phone: '+237 677 001 101', license_no: 'DL-2291-CM', license_expiry: '2028-04-12', assigned_bus_id: 'bus-1', status: 'active', user_email: 'driver@iug.cm' },
      { id: 'drv-2', full_name: 'John Omondi', phone: '+237 677 001 102', license_no: 'DL-8812-CM', license_expiry: '2027-09-03', assigned_bus_id: 'bus-2', status: 'active' },
      { id: 'drv-3', full_name: 'Faith Mutua', phone: '+237 677 001 103', license_no: 'DL-3320-CM', license_expiry: '2026-12-31', assigned_bus_id: 'bus-3', status: 'active' },
      { id: 'drv-4', full_name: 'Samuel Kiptoo', phone: '+237 677 001 104', license_no: 'DL-4471-CM', license_expiry: '2028-11-19', assigned_bus_id: 'bus-4', status: 'active' },
      { id: 'drv-5', full_name: 'Rose Achieng', phone: '+237 677 001 105', license_no: 'DL-7754-CM', license_expiry: '2027-01-08', assigned_bus_id: null, status: 'inactive' }
    ];

    const mkStops = (routeId, list) => list.map((s, i) => ({ id: routeId.replace('rt', 'st') + '-' + (i + 1), name: s[0], lat: s[1], lng: s[2], sequence: i + 1, scheduled_time: s[3] }));
    const routes = [
      // Douala, Cameroon — stop coordinates are real neighbourhood locations (OpenStreetMap); the school sits in Ndokoti (PK8, Bassa, Douala 3rd).
      { id: 'rt-1', name: 'IUG Douala — Akwa · Bonanjo Line', direction: 'to_school', color: '#2563eb', geofence_radius_m: 80, dwell_seconds: 20, stops: mkStops('rt-1', [['Akwa', 4.05254, 9.69633, '06:40'], ['Bonanjo', 4.04302, 9.68650, '06:48'], ['Bali', 4.03999, 9.69305, '06:56'], ['Bonapriso', 4.02562, 9.69302, '07:02'], ['IUG Campus Gate', 4.0419242, 9.7542796, '07:10']]) },
      { id: 'rt-2', name: 'IUG Douala — Deido · Makepe Line', direction: 'to_school', color: '#0891b2', geofence_radius_m: 70, dwell_seconds: 15, stops: mkStops('rt-2', [['Deido', 4.06376, 9.71518, '06:35'], ['Bepanda', 4.05654, 9.72272, '06:43'], ['Makepe', 4.06381, 9.74096, '06:50'], ['Ndokoti', 4.04343, 9.74368, '06:56'], ['IUG Campus Gate', 4.0419242, 9.7542796, '07:05']]) },
      { id: 'rt-3', name: 'IUG Douala — Yassa · Japoma Line', direction: 'to_school', color: '#7c3aed', geofence_radius_m: 90, dwell_seconds: 25, stops: mkStops('rt-3', [['Yassa', 3.99133, 9.81038, '06:30'], ['Japoma', 4.03233, 9.82269, '06:38'], ['Logbaba', 4.03285, 9.76032, '06:46'], ['Cité des Palmiers', 4.05427, 9.76406, '06:53'], ['IUG Campus Gate', 4.0419242, 9.7542796, '07:00']]) },
      { id: 'rt-4', name: 'IUG Douala — Akwa · Bonanjo Line (PM)', direction: 'to_school', color: '#d97706', geofence_radius_m: 80, dwell_seconds: 20, stops: mkStops('rt-4', [['Akwa', 4.05254, 9.69633, '16:00'], ['Bonanjo', 4.04302, 9.68650, '16:08'], ['Bali', 4.03999, 9.69305, '16:16'], ['Bonapriso', 4.02562, 9.69302, '16:22'], ['IUG Campus Gate', 4.0419242, 9.7542796, '16:30']]) },
      { id: 'rt-5', name: 'IUG Douala — Deido · Makepe Line (PM)', direction: 'to_school', color: '#0e7490', geofence_radius_m: 70, dwell_seconds: 15, stops: mkStops('rt-5', [['Deido', 4.06376, 9.71518, '16:00'], ['Bepanda', 4.05654, 9.72272, '16:03'], ['Makepe', 4.06381, 9.74096, '16:10'], ['Ndokoti', 4.04343, 9.74368, '16:16'], ['IUG Campus Gate', 4.0419242, 9.7542796, '16:25']]) },
      { id: 'rt-6', name: 'IUG Douala — Yassa · Japoma Line (PM)', direction: 'to_school', color: '#6d28d9', geofence_radius_m: 90, dwell_seconds: 25, stops: mkStops('rt-6', [['Yassa', 3.99133, 9.81038, '16:00'], ['Japoma', 4.03233, 9.82269, '16:08'], ['Logbaba', 4.03285, 9.76032, '16:16'], ['Cité des Palmiers', 4.05427, 9.76406, '16:23'], ['IUG Campus Gate', 4.0419242, 9.7542796, '16:30']]) }
    ];

    const studentNames = ['Amina Njeri', 'Brian Njeri', 'Cynthia Wairimu', 'David Ochieng', 'Esther Wambui', 'Felix Otieno', 'Grace Muthoni', 'Hassan Ali', 'Irene Chebet', 'James Kariuki', 'Joyce Auma', 'Kevin Njoroge', 'Lilian Atieno', 'Michael Mwangi', 'Nancy Wanjiru', 'Oscar Barasa', 'Purity Mueni', 'Victor Kiprop'];
    const students = studentNames.map((name, i) => {
      const route = routes[i % 3];
      const stopIdx = i % (route.stops.length - 1);
      return {
        id: 'stu-' + (i + 1), admission_no: 'IUG-' + String(2026001 + i), full_name: name, grade: null, programme: ['BSc Computer Science', 'BSc Nursing', 'BBa Business Administration', 'LLB Law', 'MBBS Medicine', 'BEng Civil Engineering', 'BSc Mass Communication', 'MSc Computer Science'][i % 8], study_level: [100, 200, 300, 400, 500][i % 5],
        route_id: route.id, stop_id: route.stops[stopIdx].id, bus_id: 'bus-' + ((i % 3) + 1),
        direction: 'to_school', consent_granted: i % 7 !== 5, status: 'active',
        user_id: i === 0 ? 'u-3' : null, user_email: i === 0 ? 'student@iug.cm' : null
      };
    });

    const users = [
      { id: 'u-1', full_name: 'Achieng Otieno', email: 'admin@iug.cm', role_code: 'ADM', status: 'active', phone: '+237 655 000 001', last_login: minsAgo(180), password: 'admin123' },
      { id: 'u-2', full_name: 'Peter Kamau', email: 'driver@iug.cm', role_code: 'DRV', status: 'active', phone: '+237 677 001 101', last_login: minsAgo(20), password: 'driver123' },
      { id: 'u-3', full_name: 'Amina Njeri', email: 'student@iug.cm', role_code: 'STU', status: 'active', phone: '+237 690 555 010', last_login: minsAgo(45), password: 'student123' }
    ];

    const trips = [
      { id: 'trp-1', route_id: 'rt-1', bus_id: 'bus-1', driver_id: 'drv-1', direction: 'to_school', service_date: today, status: 'started', started_at: new Date(Date.now() - 24 * 60000).toISOString(), ended_at: null, progress: 0.42, speed: 28, nextStopIdx: 2 },
      { id: 'trp-2', route_id: 'rt-2', bus_id: 'bus-2', driver_id: 'drv-2', direction: 'to_school', service_date: today, status: 'started', started_at: new Date(Date.now() - 33 * 60000).toISOString(), ended_at: null, progress: 0.66, speed: 22, nextStopIdx: 3 },
      { id: 'trp-3', route_id: 'rt-3', bus_id: 'bus-3', driver_id: 'drv-3', direction: 'to_school', service_date: today, status: 'started', started_at: new Date(Date.now() - 9 * 60000).toISOString(), ended_at: null, progress: 0.14, speed: 34, nextStopIdx: 1 },
      { id: 'trp-4', route_id: 'rt-4', bus_id: 'bus-4', driver_id: 'drv-4', direction: 'to_school', service_date: today, status: 'scheduled', started_at: null, ended_at: null, progress: 0, speed: 0, nextStopIdx: 0 },
      { id: 'trp-5', route_id: 'rt-1', bus_id: 'bus-1', driver_id: 'drv-1', direction: 'to_school', service_date: yesterday, status: 'completed', started_at: new Date(Date.now() - 26 * 3600000).toISOString(), ended_at: new Date(Date.now() - 25.2 * 3600000).toISOString(), progress: 1, speed: 0, nextStopIdx: 5 },
      { id: 'trp-6', route_id: 'rt-2', bus_id: 'bus-2', driver_id: 'drv-2', direction: 'to_school', service_date: yesterday, status: 'completed', started_at: new Date(Date.now() - 26.5 * 3600000).toISOString(), ended_at: new Date(Date.now() - 25.6 * 3600000).toISOString(), progress: 1, speed: 0, nextStopIdx: 5 },
      // Evening (PM) runs TO IUG — the same line's evening run; students book their own route only
      { id: 'trp-7', route_id: 'rt-5', bus_id: 'bus-2', driver_id: 'drv-2', direction: 'to_school', service_date: today, status: 'scheduled', started_at: null, ended_at: null, progress: 0, speed: 0, nextStopIdx: 0 },
      { id: 'trp-8', route_id: 'rt-6', bus_id: 'bus-3', driver_id: 'drv-3', direction: 'to_school', service_date: today, status: 'scheduled', started_at: null, ended_at: null, progress: 0, speed: 0, nextStopIdx: 0 }
    ];

    // ---- seat reservations (Reserved → Occupied | Expired) ----
    const reservations = [];
    const seedRes = (tripId, studentId, status, extra) => {
      const trip = trips.find((t) => t.id === tripId), stu = students.find((s) => s.id === studentId), route = routes.find((r) => r.id === trip.route_id);
      const seat = reservations.filter((r) => r.trip_id === tripId).reduce((m, r) => Math.max(m, r.seat_no), 0) + 1;
      // boarding stop on this trip's route (from-school routes run in reverse, so match the student's home stop by name)
      const homeRoute = routes.find((r) => r.id === stu.route_id), homeStop = homeRoute ? homeRoute.stops.find((s) => s.id === stu.stop_id) : null;
      const stop = route.stops.find((s) => s.id === stu.stop_id) || (homeStop && route.stops.find((s) => s.name === homeStop.name)) || route.stops[route.stops.length - 1];
      reservations.push(Object.assign({
        id: 'rsv-' + (reservations.length + 1), trip_id: tripId, student_id: studentId, stop_id: stop ? stop.id : stu.stop_id, seat_no: seat,
        status: status, booked_at: minsAgo(45 - seat), booked_by: 'Achieng Otieno', booked_via: 'admin',
        grace_started_at: null, grace_expires_at: null, boarded_at: null, boarded_by: null, expired_at: null
      }, extra || {}));
    };
    // Akwa – Bonanjo Line (trp-1) — Amina (student login) holds a reserved seat awaiting arrival at Akwa
    seedRes('trp-1', 'stu-1', 'reserved');
    seedRes('trp-1', 'stu-4', 'occupied', { boarded_at: minsAgo(18), boarded_by: 'Peter Kamau' });
    seedRes('trp-1', 'stu-7', 'expired', { expired_at: minsAgo(12), expired_reason: 'grace_period_elapsed' });
    seedRes('trp-1', 'stu-10', 'reserved');
    seedRes('trp-1', 'stu-13', 'occupied', { boarded_at: minsAgo(10), boarded_by: 'Peter Kamau' });
    // Deido – Makepe Line (trp-2) — one reservation is inside an active grace window
    seedRes('trp-2', 'stu-2', 'reserved');
    seedRes('trp-2', 'stu-5', 'occupied', { boarded_at: minsAgo(21), boarded_by: 'John Omondi' });
    seedRes('trp-2', 'stu-8', 'reserved');
    seedRes('trp-2', 'stu-11', 'expired', { expired_at: minsAgo(7), expired_reason: 'grace_period_elapsed' });
    seedRes('trp-2', 'stu-14', 'reserved', { grace_started_at: minsAgo(1), grace_expires_at: new Date(Date.now() + 2 * 60000).toISOString(), grace_minutes: 3 });
    // Yassa – Japoma Line (trp-3)
    seedRes('trp-3', 'stu-3', 'occupied', { boarded_at: minsAgo(5), boarded_by: 'Faith Mutua' });
    seedRes('trp-3', 'stu-6', 'reserved');
    seedRes('trp-3', 'stu-9', 'reserved');
    seedRes('trp-3', 'stu-12', 'reserved');
    seedRes('trp-3', 'stu-15', 'expired', { expired_at: minsAgo(2), expired_reason: 'grace_period_elapsed' });
    // Evening runs (from school) — seats reserved earlier today for the return journey
    seedRes('trp-4', 'stu-7', 'reserved');
    seedRes('trp-4', 'stu-16', 'reserved');
    seedRes('trp-7', 'stu-2', 'reserved');
    seedRes('trp-7', 'stu-11', 'reserved');
    seedRes('trp-8', 'stu-9', 'reserved');
    seedRes('trp-8', 'stu-15', 'reserved');

    const alerts = [
      { id: 'al-1', trip_id: 'trp-2', type: 'delay', severity: 'high', status: 'open', message: 'Deido – Makepe Line running 12 min behind schedule (Bepanda traffic)', created_at: minsAgo(9), acknowledged: false },
      { id: 'al-2', trip_id: 'trp-3', type: 'route_deviation', severity: 'medium', status: 'open', message: 'IUG Douala — Yassa · Japoma Line bus 180 m off planned path near Logbaba', created_at: minsAgo(4), acknowledged: false },
      { id: 'al-3', trip_id: 'trp-1', type: 'stop_arrival', severity: 'low', status: 'acknowledged', message: 'Akwa – Bonanjo Line arrived at Bonanjo stop (dwell 24 s)', created_at: minsAgo(17), acknowledged: true },
      { id: 'al-4', trip_id: 'trp-3', type: 'idle', severity: 'medium', status: 'open', message: 'IUG Douala — Yassa · Japoma Line bus stationary for 4 min near Logbaba', created_at: minsAgo(6), acknowledged: false }
    ];

    const incidents = [
      { id: 'inc-1', trip_id: 'trp-2', type: 'Traffic delay', severity: 'medium', status: 'acknowledged', description: 'Heavy traffic around Ndokoti, ~12 min delay.', created_at: minsAgo(11) },
      { id: 'inc-2', trip_id: 'trp-4', type: 'Vehicle inspection', severity: 'low', status: 'open', description: 'Brake pads due for replacement before PM run.', created_at: minsAgo(120) }
    ];

    const audit = [
      { id: uid('au'), actor: 'Achieng Otieno', role: 'ADM', action: 'CONFIG_UPDATED', entity: 'school', detail: 'delay_threshold_min = 10', at: minsAgo(190) },
      { id: uid('au'), actor: 'Achieng Otieno', role: 'ADM', action: 'STUDENT_ASSIGNED', entity: 'student', detail: 'Victor Kiprop → IUG Douala — Yassa · Japoma Line / Japoma', at: minsAgo(140) },
      { id: uid('au'), actor: 'Achieng Otieno', role: 'ADM', action: 'ROUTE_CREATED', entity: 'route', detail: 'Akwa – Bonanjo Line (PM)', at: minsAgo(135) },
      { id: uid('au'), actor: 'Achieng Otieno', role: 'ADM', action: 'ALERT_ACKNOWLEDGED', entity: 'alert', detail: 'Stop arrival — Akwa – Bonanjo Line', at: minsAgo(17) },
      { id: uid('au'), actor: 'Peter Kamau', role: 'DRV', action: 'TRIP_STARTED', entity: 'trip', detail: 'Akwa – Bonanjo Line · LT 1234 AB', at: minsAgo(24) },
      { id: uid('au'), actor: 'Achieng Otieno', role: 'ADM', action: 'INCIDENT_ACKNOWLEDGED', entity: 'incident', detail: 'Traffic delay on Deido – Makepe Line', at: minsAgo(10) },
      { id: uid('au'), actor: 'Achieng Otieno', role: 'ADM', action: 'USER_SUSPENDED', entity: 'user', detail: 'Tom Odhiambo', at: minsAgo(1300) },
      { id: uid('au'), actor: 'Achieng Otieno', role: 'ADM', action: 'SIGNIN_SUCCESS', entity: 'user', detail: 'Administrator', at: minsAgo(180) }
    ];

    const notifications = [
      { id: 'n-1', title: 'Bus approaching Akwa', body: 'Akwa – Bonanjo Line (LT 1234 AB) is about 4 minutes from your stop.', at: minsAgo(3), read: false, audience: 'STU' },
      { id: 'n-2', title: 'Your bus has started its route', body: 'Akwa – Bonanjo Line (LT 1234 AB) departed at 06:40.', at: minsAgo(24), read: false, audience: 'STU' },
      { id: 'n-3', title: 'Deido – Makepe Line delay', body: 'Bus LT 5678 CD is running 12 minutes behind schedule.', at: minsAgo(9), read: false, audience: 'all' },
      { id: 'n-4', title: 'Route deviation detected', body: 'IUG Douala — Yassa · Japoma Line bus is 180 m off the planned path.', at: minsAgo(4), read: false, audience: 'all' }
    ];

    const history = [];
    for (let d = 1; d <= 12; d++) {
      const day = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
      history.push({ date: day, trips: 5 + ((d * 3) % 4), onTimePct: 84 + ((d * 5) % 13) });
    }

    return { schema_version: DATA_VERSION, school, buses, drivers, routes, students, users, trips, reservations, alerts, incidents, audit, notifications, history, preferences: { stopArrival: true, busApproaching: true, delay: true, sms: false, email: true } };
  }

  /* ---------------- store ---------------- */
  const KEY = 'sbt_data_v2';
  // Bump whenever the shape of the simulated dataset changes (new collections / seeded routes, trips, …).
  // Older saved data is rebuilt from the current seed so views never render against a stale schema.
  const DATA_VERSION = 8;
  const DATA_ARRAYS = ['buses', 'drivers', 'routes', 'students', 'users', 'trips', 'reservations', 'alerts', 'incidents', 'audit', 'notifications', 'history'];
  const SCHOOL_DEFAULTS = ['short_name', 'grace_period_minutes', 'booking_windows', 'quiet_hours_start', 'quiet_hours_end'];
  // Fill in anything missing from a saved dataset (partial/edited storage) using the current seed as the source of defaults.
  function normalizeData(d, seed) {
    let changed = false;
    DATA_ARRAYS.forEach((k) => { if (!Array.isArray(d[k])) { d[k] = seed[k]; changed = true; } });
    if (!d.school || typeof d.school !== 'object') { d.school = seed.school; changed = true; }
    else SCHOOL_DEFAULTS.forEach((k) => { if (d.school[k] === undefined) { d.school[k] = seed.school[k]; changed = true; } });
    if (!d.preferences || typeof d.preferences !== 'object') { d.preferences = seed.preferences; changed = true; }
    d.reservations.forEach((r) => {
      if (!r || typeof r !== 'object') return;
      if (!r.booked_via) { r.booked_via = 'admin'; changed = true; }
      if (!r.status) { r.status = 'reserved'; changed = true; }
    });
    d.schema_version = DATA_VERSION;
    return changed;
  }
  const Store = {
    data: null,
    load() {
      let d = null;
      try { const raw = localStorage.getItem(KEY); if (raw) d = JSON.parse(raw); } catch (e) { d = null; }
      if (!d || typeof d !== 'object' || Array.isArray(d) || d.schema_version !== DATA_VERSION) {
        // Missing, corrupt or older-shaped data (e.g. saved before seat reservations / booking windows existed) → start fresh
        this.data = seedData(); this.save(); return;
      }
      this.data = d;
      if (normalizeData(d, seedData())) this.save();
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* quota */ } },
    reset() { this.data = seedData(); this.save(); },
    // lookups
    route(id) { return this.data.routes.find((r) => r.id === id); },
    bus(id) { return this.data.buses.find((b) => b.id === id); },
    driver(id) { return this.data.drivers.find((d) => d.id === id); },
    student(id) { return this.data.students.find((s) => s.id === id); },
    studentByEmail(email) { return this.data.students.find((s) => s.user_email === email) || this.data.students.find((s) => s.user_id && SB.state.user && s.user_id === SB.state.user.id) || null; },
    trip(id) { return this.data.trips.find((t) => t.id === id); },
    todayTrips() { return this.data.trips.filter((t) => t.service_date === todayStr()); },
    activeTrips() { return this.todayTrips().filter((t) => t.status === 'started' || t.status === 'paused'); },
    log(action, entity, detail) {
      const u = SB.state.user;
      this.data.audit.unshift({ id: uid('au'), actor: u ? u.full_name : 'System', role: u ? u.role_code : 'SYS', action, entity, detail: detail || '', at: new Date().toISOString() });
      this.data.audit = this.data.audit.slice(0, 120);
      this.save();
    },
    alert(type, severity, message, tripId) {
      const a = { id: uid('al'), trip_id: tripId || null, type, severity, status: 'open', message, created_at: new Date().toISOString(), acknowledged: false };
      this.data.alerts.unshift(a); this.data.alerts = this.data.alerts.slice(0, 60);
      this.save(); return a;
    },
    notify(title, body, audience) {
      this.data.notifications.unshift({ id: uid('n'), title, body, at: new Date().toISOString(), read: false, audience: audience || 'all' });
      this.data.notifications = this.data.notifications.slice(0, 40); this.save();
    },

    /* ---------------- seat bookings (Reserved → Occupied | Expired → Available) ---------------- */
    graceMs() { return Math.max(0.1, Number(this.data.school.grace_period_minutes) || 3) * 60000; },
    nowMs() { return typeof this._clock === 'function' ? this._clock() : Date.now(); },
    bookingWindows() {
      const w = (this.data.school && this.data.school.booking_windows) || {};
      const d = { morning: { start: '06:00', end: '07:40' }, evening: { start: '16:00', end: '17:00' } };
      return { morning: Object.assign({}, d.morning, w.morning || {}), evening: Object.assign({}, d.evening, w.evening || {}) };
    },
    // A 'journey' is a session: morning run (first pickup = morning window start) vs evening run.
    // Both run TO IUG, so session is told apart by which route the trip is on — the assigned
    // route is the morning run, its PM twin is the evening run. Direction alone never decides.
    journeyOf(trip) {
      if (!trip) return 'morning';
      if (trip.direction === 'from_school') return 'evening'; // legacy rows only
      const r = this.route(trip.route_id);
      const first = r && (r.stops || [])[0];
      if (first && first.scheduled_time) { const h = parseInt(String(first.scheduled_time).slice(0, 2), 10); if (!isNaN(h)) return h >= 12 ? 'evening' : 'morning'; }
      return 'morning';
    },
    // The matching evening route for a student's route: the same line's PM run TO IUG (later departure, same direction).
    eveningRouteFor(stu) {
      if (!stu) return null;
      const homeId = stu.route_id;
      const other = (stu.assignments || []).find((a) => a.route_id && a.route_id !== homeId);
      if (other && other.route_id) return other.route_id;
      const home = this.route(homeId);
      if (!home) return null;
      const base = home.name.replace(/\s*\(?PM\)?\s*$/i, '').trim().toLowerCase();
      const hit = this.data.routes.find((r) => r.direction === 'to_school' && r.id !== home.id && r.name.replace(/\s*\(?PM\)?\s*$/i, '').trim().toLowerCase() === base) || this.data.routes.find((r) => r.direction === 'to_school' && r.id !== home.id && r.name.toLowerCase().includes(base));
      return hit ? hit.id : null;
    },
    upcomingTrips() { const t = todayStr(); return this.data.trips.filter((x) => x.service_date >= t && x.status !== 'cancelled' && x.status !== 'completed').sort((a, b) => String(a.service_date).localeCompare(String(b.service_date)) || String(a.created_at || '').localeCompare(String(b.created_at || ''))); },
    nextTripOnRoute(routeId, direction) { return this.upcomingTrips().find((x) => x.route_id === routeId && (!direction || x.direction === direction)) || null; },
    // Active (reserved/occupied) seat a student holds for the same journey today on another trip
    activeJourneyReservation(studentId, journey, exceptTripId) {
      return this.data.reservations.find((r) => {
        if (r.student_id !== studentId || (r.status !== 'reserved' && r.status !== 'occupied')) return false;
        if (exceptTripId && r.trip_id === exceptTripId) return false;
        const t = this.trip(r.trip_id);
        return !!(t && t.service_date === todayStr() && this.journeyOf(t) === journey);
      }) || null;
    },
    // Self-service booking windows (Douala local time): morning 06:00-07:40, evening 16:00-17:00.
    // Both journeys run TO IUG: morning = assigned route AM run; evening = assigned route PM run (same line, later run).
    hhmmToMin(hm) { const p = String(hm || '').split(':'); return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0); },
    bookingWindowNow(when) {
      const now = new Date(when == null ? Date.now() : when);
      const nowMin = now.getHours() * 60 + now.getMinutes();
      const wins = this.bookingWindows();
      const mk = (key) => {
        const w = wins[key] || {};
        const s = this.hhmmToMin(w.start), e = this.hhmmToMin(w.end);
        const inWin = s <= e ? (nowMin >= s && nowMin <= e) : (nowMin >= s || nowMin <= e);
        let msToOpen = 0, msToClose = 0;
        if (!inWin) { const openAt = new Date(now); openAt.setHours(Math.floor(s / 60), s % 60, 0, 0); if (openAt <= now) openAt.setDate(openAt.getDate() + 1); msToOpen = Math.max(0, openAt - now); }
        else { const closeAt = new Date(now); closeAt.setHours(Math.floor(e / 60), e % 60, 0, 0); if (closeAt < now) closeAt.setDate(closeAt.getDate() + 1); msToClose = Math.max(0, closeAt - now); }
        return { key, isOpen: inWin, start: w.start, end: w.end, label: key === 'morning' ? 'Morning booking' : 'Evening booking', journey: 'To IUG (Douala)', msToClose, msToOpen };
      };
      const morning = mk('morning'), evening = mk('evening');
      const open = morning.isOpen ? 'morning' : (evening.isOpen ? 'evening' : null);
      return { open, nowMin, morning, evening };
    },
    reservationsFor(tripId) { return this.data.reservations.filter((r) => r.trip_id === tripId); },
    activeReservation(tripId, studentId) {
      return this.data.reservations.find((r) => r.trip_id === tripId && r.student_id === studentId && (r.status === 'reserved' || r.status === 'occupied')) || null;
    },
    seatStats(trip) {
      const res = this.reservationsFor(trip.id);
      const reserved = res.filter((r) => r.status === 'reserved').length;
      const occupied = res.filter((r) => r.status === 'occupied').length;
      const capacity = (this.bus(trip.bus_id) || {}).capacity || 0;
      return { capacity, reserved, occupied, available: Math.max(0, capacity - reserved - occupied) };
    },
    nextSeatNo(tripId) {
      const trip = this.trip(tripId); if (!trip) return null;
      const cap = (this.bus(trip.bus_id) || {}).capacity || 0;
      const used = new Set(this.reservationsFor(tripId).filter((r) => r.status === 'reserved' || r.status === 'occupied').map((r) => r.seat_no));
      for (let n = 1; n <= cap; n++) if (!used.has(n)) return n;
      return null;
    },
    // Students who may be given a seat on this trip: active, and holding no active seat for the same journey today.
    // Students only ever ride/book their own route (morning in + matching evening return); admins book onto a specific trip.
    eligibleStudents(trip) {
      if (!trip) return [];
      const journey = this.journeyOf(trip);
      return this.data.students.filter((s) => {
        if (s.status === 'inactive') return false;
        if (journey === 'morning' && s.route_id !== trip.route_id) return false;
        if (journey === 'evening' && s.route_id && Store && this.eveningRouteFor && this.eveningRouteFor(s) && this.eveningRouteFor(s) !== trip.route_id) return false;
        if (journey === 'evening' && !((s.assignments || []).some((a) => a.direction === 'to_school' && a.route_id === trip.route_id))) return false;
        if (this.activeReservation(trip.id, s.id)) return false;
        if (this.activeJourneyReservation(s.id, journey, trip.id)) return false;
        return true;
      });
    },
    // opts.actor: 'admin' (default, any time) or 'student' (self-service, only inside the session booking window).
    // opts.seatNo: optional specific seat chosen by the student; otherwise the next free seat is assigned.
    bookSeat(tripId, studentId, opts) {
      opts = opts || {};
      const actor = opts.actor || 'admin';
      const trip = this.trip(tripId), stu = this.student(studentId);
      if (!trip || !stu) return { ok: false, error: 'Invalid trip or student.' };
      if (stu.status === 'inactive') return { ok: false, error: stu.full_name + ' is not an active student.' };
      const journey = this.journeyOf(trip);
      if (actor === 'student') {
        const winNow = this.bookingWindowNow(Store.nowMs());
        if (!winNow[journey] || !winNow[journey].isOpen) return { ok: false, error: journey === 'morning' ? 'Morning booking is open 06:00-07:40' : 'Evening booking is open 16:00-17:00' };
        const ownRoute = journey === 'evening' ? this.eveningRouteFor(stu) : stu.route_id;
        if (!ownRoute || ownRoute !== trip.route_id) return { ok: false, error: 'You can only book the next upcoming bus on your own route to IUG.' };
      } else if (journey === 'morning' && stu.route_id !== trip.route_id) return { ok: false, error: stu.full_name + ' is not assigned to this route.' };
      if (trip.status === 'completed' || trip.status === 'cancelled') return { ok: false, error: 'This trip is already ' + trip.status + '.' };
      const existing = this.activeReservation(tripId, studentId);
      if (existing) return { ok: false, error: stu.full_name + ' already holds seat ' + existing.seat_no + ' (' + existing.status + ').' };
      const other = this.activeJourneyReservation(studentId, journey, tripId);
      if (other) { const ot = this.trip(other.trip_id), or = ot ? this.route(ot.route_id) : null; return { ok: false, error: stu.full_name + ' already holds seat ' + other.seat_no + ' on ' + (or ? or.name : 'another bus') + ' for the ' + journey + ' journey.' }; }
      const st = this.seatStats(trip);
      let seat;
      if (opts.seatNo != null) {
        seat = Number(opts.seatNo);
        if (!Number.isInteger(seat) || seat < 1 || seat > st.capacity) return { ok: false, code: 'seat_invalid', error: 'Seat #' + opts.seatNo + ' does not exist on this bus.' };
        const taken = this.reservationsFor(tripId).some((r) => (r.status === 'reserved' || r.status === 'occupied') && r.seat_no === seat);
        if (taken) return { ok: false, code: 'seat_taken', error: 'Seat #' + seat + ' is already taken — confirmed reservations are protected.' };
      } else {
        seat = this.nextSeatNo(tripId);
        if (seat == null) return { ok: false, error: 'No available seats on this trip — the bus is full.' };
      }
      if (st.available <= 0) return { ok: false, error: 'No available seats on this trip — the bus is full.' };
      const route = this.route(trip.route_id), bus = this.bus(trip.bus_id);
      // boarding stop on this trip's route: the student's own stop, else the same stop by name on the PM twin route
      const homeRoute = this.route(stu.route_id), homeStop = homeRoute ? homeRoute.stops.find((s) => s.id === stu.stop_id) : null;
      let stop = (route.stops || []).find((s) => s.id === stu.stop_id) || (homeStop && (route.stops || []).find((s) => s.name === homeStop.name));
      if (!stop && (route.stops || []).length) stop = route.stops[0];
      const res = { id: uid('rsv'), trip_id: tripId, student_id: studentId, stop_id: stop ? stop.id : stu.stop_id, seat_no: seat, status: 'reserved', booked_at: new Date().toISOString(), booked_by: SB.state.user ? SB.state.user.full_name : 'System', booked_via: actor, grace_started_at: null, grace_expires_at: null, boarded_at: null, boarded_by: null, expired_at: null };
      this.data.reservations.unshift(res);
      this.log('SEAT_RESERVED', 'reservation', stu.full_name + ' · seat ' + seat + ' · ' + route.name + (actor === 'student' ? ' · self-booked' : ''));
      this.notify('Seat ' + seat + ' reserved', stu.full_name + ', your seat ' + seat + ' on ' + route.name + ' (' + (bus ? bus.plate_no : 'bus') + ') at ' + (stop ? stop.name : 'your stop') + ' is reserved. Board within ' + (this.graceMs() / 60000) + ' min after the bus arrives.', 'STU');
      this.save();
      return { ok: true, reservation: res };
    },
    // Student self-service booking: only inside the session window (morning 06:00-07:40, evening 16:00-17:00); route rules still apply.
    bookSeatSelf(tripId, studentId, seatNo) { return this.bookSeat(tripId, studentId, { seatNo: seatNo, actor: 'student' }); },
    async bookSeatViaApi(tripId, studentId, seatNo) {
      const trip = this.trip(tripId), stu = this.student(studentId), route = trip ? this.route(trip.route_id) : null;
      const homeRoute = stu ? this.route(stu.route_id) : null;
      const homeStop = homeRoute && stu ? homeRoute.stops.find((s) => s.id === stu.stop_id) : null;
      let stop = route && stu ? ((route.stops || []).find((s) => s.id === stu.stop_id) || (homeStop && (route.stops || []).find((s) => s.name === homeStop.name))) : null;
      if (!stop && route && (route.stops || []).length) stop = route.stops[0];
      if (!SB.api || !SB.api.hasToken()) return this.bookSeatSelf(tripId, studentId, seatNo);
      try {
        const data = await SB.api.call('bookings.php', 'book', { trip_id: tripId, student_id: studentId, stop_id: stop ? stop.id : null, seat_no: seatNo });
        // Refresh reservations from the server so seat maps match the database.
        try { const list = await SB.api.list('bookings.php', { trip_id: tripId }); if (list.reservations) this.data.reservations = list.reservations; } catch (e) { /* keep local copy */ }
        if (data.id && !this.data.reservations.some((r) => r.id === data.id)) {
          this.data.reservations.unshift({ id: data.id, trip_id: tripId, student_id: studentId, stop_id: stop ? stop.id : null, seat_no: seatNo, status: data.status || 'reserved', booked_at: new Date().toISOString(), booked_by: SB.state.user ? SB.state.user.full_name : 'System', booked_via: 'student', grace_started_at: null, grace_expires_at: null, boarded_at: null, boarded_by: null, expired_at: null });
        }
        const res = this.data.reservations.find((r) => r.id === data.id) || this.data.reservations.find((r) => r.trip_id === tripId && r.student_id === studentId && r.status === 'reserved');
        this.save(); return { ok: true, reservation: res };
      } catch (e) {
        if (!e.status) return this.bookSeatSelf(tripId, studentId, seatNo); // network fallback to local simulation
        return { ok: false, error: e.message || 'Booking failed.' };
      }
    },
    async cancelReservationViaApi(id) {
      if (!SB.api || !SB.api.hasToken()) return this.cancelReservation(id);
      try {
        await SB.api.call('bookings.php', 'cancel', { id });
        const r = this.data.reservations.find((x) => x.id === id);
        if (r) { r.status = 'cancelled'; r.cancelled_at = new Date().toISOString(); r.cancelled_by = SB.state.user ? SB.state.user.full_name : 'System'; }
        this.save(); return { ok: true };
      } catch (e) {
        if (!e.status) return this.cancelReservation(id);
        return { ok: false, error: e.message || 'Cancellation failed.' };
      }
    },
    async boardReservationViaApi(id) {
      if (!SB.api || !SB.api.hasToken()) return this.boardReservation(id);
      try {
        await SB.api.call('bookings.php', 'board', { id });
        const r = this.data.reservations.find((x) => x.id === id);
        if (r) { r.status = 'occupied'; r.boarded_at = new Date().toISOString(); r.boarded_by = SB.state.user ? SB.state.user.full_name : 'System'; }
        this.save(); return { ok: true, reservation: r };
      } catch (e) {
        if (!e.status) return this.boardReservation(id);
        return { ok: false, error: e.message || 'Boarding failed.' };
      }
    },
    // Book/cancel stay available while the platform is active (no booking windows).
    // A student may cancel their own reserved seat; admins may release any reserved seat.
    cancelReservation(id) {
      if (SB.state.user && SB.state.user.role === 'STU') {
        const stu = this.data.students.find((s) => s.user_id === SB.state.user.id);
        const mine = this.data.reservations.find((x) => x.id === id);
        if (!stu || !mine || mine.student_id !== stu.id) return { ok: false, error: 'You can only cancel your own reservation.' };
      }
      const r = this.data.reservations.find((x) => x.id === id);
      if (!r) return { ok: false, error: 'Reservation not found.' };
      if (r.status !== 'reserved') return { ok: false, error: 'Only reserved seats can be released — this seat is ' + r.status + '.' };
      r.status = 'cancelled'; r.cancelled_at = new Date().toISOString(); r.cancelled_by = SB.state.user ? SB.state.user.full_name : 'System';
      const stu = this.student(r.student_id);
      this.log('SEAT_RELEASED', 'reservation', (stu ? stu.full_name : 'Student') + ' · seat ' + r.seat_no + ' returned to available');
      this.notify('Seat reservation cancelled', (stu ? stu.full_name + '’s' : 'Your') + ' seat ' + r.seat_no + ' was cancelled. The seat is now available.', 'STU');
      this.save();
      return { ok: true };
    },
    recordStopArrival(tripId, stopId) {
      const trip = this.trip(tripId); if (!trip) return { ok: false, error: 'Trip not found.' };
      if (trip.status !== 'started' && trip.status !== 'paused') return { ok: false, error: 'Start the trip before recording arrivals.' };
      const route = this.route(trip.route_id), stop = route && route.stops.find((s) => s.id === stopId);
      if (!stop) return { ok: false, error: 'Stop not found.' };
      trip.stop_arrivals = trip.stop_arrivals || {};
      if (trip.stop_arrivals[stopId] && trip.stop_arrivals[stopId].arrived_at) return { ok: false, error: 'Arrival at ' + stop.name + ' is already recorded.' };
      const now = new Date(), grace = this.graceMs();
      trip.stop_arrivals[stopId] = { arrived_at: now.toISOString(), grace_ends_at: new Date(now.getTime() + grace).toISOString() };
      let count = 0;
      this.reservationsFor(tripId).forEach((r) => {
        if (r.stop_id === stopId && r.status === 'reserved' && !r.grace_started_at) {
          r.grace_started_at = now.toISOString(); r.grace_expires_at = new Date(now.getTime() + grace).toISOString(); r.grace_minutes = grace / 60000; count++;
        }
      });
      this.log('STOP_ARRIVAL', 'trip', route.name + ' · ' + stop.name + (count ? ' · grace started for ' + count + ' reservation' + (count > 1 ? 's' : '') : ''));
      if (count) this.notify('Bus arrived at ' + stop.name, 'Bus ' + ((this.bus(trip.bus_id) || {}).plate_no || '') + ' has arrived. Board within ' + (grace / 60000) + ' min or the seat reservation expires and the seat becomes available.', 'STU');
      this.save();
      return { ok: true, count };
    },
    expireReservations() {
      const now = Date.now(); const expired = [];
      this.data.reservations.forEach((r) => {
        if (r.status !== 'reserved') return;
        const trip = this.trip(r.trip_id);
        const tripOver = trip && (trip.status === 'completed' || trip.status === 'cancelled');
        const graceOver = r.grace_expires_at && new Date(r.grace_expires_at).getTime() <= now;
        if (!graceOver && !tripOver) return;
        r.status = 'expired'; r.expired_at = new Date(now).toISOString();
        r.expired_reason = graceOver ? 'grace_period_elapsed' : 'trip_ended';
        const stu = this.student(r.student_id), route = trip ? this.route(trip.route_id) : null;
        this.log('RESERVATION_EXPIRED', 'reservation', (stu ? stu.full_name : 'Student') + ' · seat ' + r.seat_no + (route ? ' · ' + route.name : '') + (graceOver ? ' · grace elapsed' : ' · trip ended') + ' · seat available');
        expired.push(r);
      });
      if (expired.length) {
        expired.forEach((r) => {
          const stu = this.student(r.student_id);
          this.notify('Seat reservation expired', (stu ? stu.full_name + '’s' : 'Your') + ' seat ' + r.seat_no + ' was released because boarding did not happen within the grace period. The seat is available again.', 'STU');
        });
        this.save();
      }
      return expired;
    },
    boardReservation(id) {
      const r = this.data.reservations.find((x) => x.id === id);
      if (!r) return { ok: false, error: 'Reservation not found.' };
      if (r.status === 'occupied') return { ok: false, error: 'Student has already boarded.' };
      if (r.status !== 'reserved') return { ok: false, error: 'This seat is ' + r.status + ' — there is no active reservation to board.' };
      const trip = this.trip(r.trip_id);
      if (trip && (trip.status === 'completed' || trip.status === 'cancelled')) return { ok: false, error: 'This trip is already ' + trip.status + '.' };
      if (!r.grace_started_at) return { ok: false, error: 'The bus has not arrived at this stop yet.' };
      if (!r.grace_expires_at || new Date(r.grace_expires_at).getTime() <= Date.now()) {
        this.expireReservations();
        return { ok: false, error: 'The grace period has elapsed — this reservation expired and the seat is now available.' };
      }
      r.status = 'occupied'; r.boarded_at = new Date().toISOString(); r.boarded_by = SB.state.user ? SB.state.user.full_name : 'System';
      const stu = this.student(r.student_id), route = trip ? this.route(trip.route_id) : null, stop = route && route.stops.find((s) => s.id === r.stop_id);
      this.log('STUDENT_BOARDED', 'reservation', (stu ? stu.full_name : 'Student') + ' boarded · seat ' + r.seat_no + (route ? ' · ' + route.name : '') + (stop ? ' at ' + stop.name : ''));
      this.notify('Seat ' + r.seat_no + ' occupied', (stu ? stu.full_name : 'Student') + ' boarded at ' + (stop ? stop.name : 'the stop') + '. The seat is now occupied.', 'STU');
      this.save();
      return { ok: true, reservation: r };
    }
  };
  SB.Store = Store;
  // When signed in via the real API, progressively replace simulated collections
  // with server data (each endpoint is best-effort so a missing permission/table
  // never breaks the screen). Local simulated data remains the fallback.
  async function loadApiData() {
    if (!SB.api || !SB.api.hasToken()) return false;
    const d = Store.data;
    const num = (v) => (v === null || v === undefined || v === '' ? v : Number(v));
    const [dash] = await Promise.allSettled([SB.api.dashboard()]);
    if (dash.status === 'fulfilled' && dash.value && dash.value.school) {
      const s = dash.value.school;
      d.school = Object.assign({}, d.school, { id: s.id, name: s.name, code: s.code, short_name: s.short_name, city: s.city, country: s.country, address: s.address, lat: num(s.lat), lng: num(s.lng), timezone: s.timezone, morning_booking_start: s.morning_booking_start, morning_booking_end: s.morning_booking_end, evening_booking_start: s.evening_booking_start, evening_booking_end: s.evening_booking_end, booking_windows: { morning: { start: String(s.morning_booking_start || '06:00:00').slice(0, 5), end: String(s.morning_booking_end || '07:40:00').slice(0, 5) }, evening: { start: String(s.evening_booking_start || '16:00:00').slice(0, 5), end: String(s.evening_booking_end || '17:00:00').slice(0, 5) } } });
    }
    const settled = await Promise.allSettled([
      SB.api.list('buses.php'), SB.api.list('drivers.php'), SB.api.list('routes.php'),
      SB.api.list('students.php'), SB.api.list('trips.php'), SB.api.list('bookings.php'),
      SB.api.list('alerts.php'), SB.api.list('incidents.php'), SB.api.list('users.php'), SB.api.list('audit.php', { limit: 200 })
    ]);
    const pick = (r, key) => (r.status === 'fulfilled' && r.value) ? r.value[key] : null;
    const buses = pick(settled[0], 'buses'), drivers = pick(settled[1], 'drivers'),
      routesList = pick(settled[2], 'routes'), students = pick(settled[3], 'students'),
      trips = pick(settled[4], 'trips'), reservations = pick(settled[5], 'reservations');
    if (buses) d.buses = buses.map((b) => Object.assign({}, b, { capacity: Number(b.capacity) || 0 }));
    if (drivers) d.drivers = drivers;
    if (students) {
      d.students = students.map((s) => Object.assign({}, s, { grade: s.grade === null || s.grade === undefined ? s.grade : Number(s.grade), study_level: s.study_level === null || s.study_level === undefined || s.study_level === '' ? null : Number(s.study_level), consent_granted: Number(s.consent_granted) === 1 }));
      const gets = await Promise.allSettled(d.students.map((s) => SB.api.get('students.php', { action: 'get', id: s.id })));
      gets.forEach((g, i) => { if (g.status === 'fulfilled' && g.value && g.value.student) d.students[i].assignments = g.value.student.assignments || []; });
    }
    if (trips) {
      const prev = {}; (d.trips || []).forEach((t) => { prev[t.id] = t; });
      d.trips = trips.map((t) => {
        const p = prev[t.id] || {};
        return Object.assign({}, t, { progress: t.status === 'completed' ? 1 : (p.progress || 0), speed: p.speed || 0, nextStopIdx: p.nextStopIdx || 0, stop_arrivals: p.stop_arrivals || {} });
      });
    }
    const alerts = pick(settled[6], 'alerts'), incidents = pick(settled[7], 'incidents'), users = pick(settled[8], 'users'), auditRows = pick(settled[9], 'audit');
    if (alerts) d.alerts = alerts.map((a) => Object.assign({}, a, { acknowledged: a.status === 'acknowledged' }));
    if (incidents) d.incidents = incidents.map((i) => Object.assign({}, i, { reported_by: i.reported_by_name || i.reported_by }));
    if (users) d.users = users.map((u) => Object.assign({}, u, { role_code: u.role_code || u.role }));
    if (auditRows) d.audit = auditRows.map((a) => { let det = a.detail; if (det && typeof det === 'object') det = det.detail || JSON.stringify(det); return { actor: a.actor_name || a.actor || 'System', role: a.actor_role || a.role || '', action: a.action, entity: a.entity_type || a.entity || '', entity_id: a.entity_id || '', detail: det || '', at: a.occurred_at || a.at }; });
    if (reservations) d.reservations = reservations;
    if (routesList) {
      const detailed = await Promise.allSettled(routesList.map((r) => SB.api.get('routes.php', { action: 'get', id: r.id })));
      const routes = routesList.map((r, i) => {
        const det = detailed[i];
        const full = det.status === 'fulfilled' && det.value && det.value.route ? det.value.route : r;
        return Object.assign({}, full, { stops: (full.stops || []).filter((s) => s && s.lat !== null && s.lat !== undefined && s.lng !== null && s.lng !== undefined && isFinite(Number(s.lat)) && isFinite(Number(s.lng))).map((s) => Object.assign({}, s, { lat: Number(s.lat), lng: Number(s.lng), sequence: Number(s.sequence) || 0 })).sort((a, b) => a.sequence - b.sequence) });
      });
      d.routes = routes;
    }
    // Link students to their MORNING route/stop from assignments (the other assignment is the PM evening run).
    d.students.forEach((s) => {
      if (s.route_id && s.stop_id) return;
      const list = s.assignments || [];
      const pmId = list.length > 1 ? list[1].route_id : null;
      const isPm = (a) => { if (a.route_id === pmId) return true; const r = d.routes.find((x) => x.id === a.route_id); const f = r && (r.stops || [])[0]; return !!(f && f.scheduled_time && parseInt(String(f.scheduled_time).slice(0, 2), 10) >= 12); };
      const home = list.find((a) => !isPm(a)) || list.find((a) => a.direction === 'to_school') || list[0];
      if (home) { s.route_id = s.route_id || home.route_id; s.stop_id = s.stop_id || home.stop_id; s.bus_id = s.bus_id || home.bus_id; }
    });
    SB.state.apiDataLoaded = true; SB.state.apiMode = true;
    return true;
  }
  SB.loadApiData = loadApiData;
  /* Central direct-to-database sync layer.
     saveEntity(): when a real API session exists, POST to the PHP/MySQL API.
       -> { ok:true, data }        server saved it; caller should refresh collections
       -> { ok:false, error }      server rejected it (show error, do NOT save locally)
       -> { local:true }           no API session or network unreachable; caller runs the simulated local mutation */
  Store.apiOn = function () { return !!(SB.api && SB.api.hasToken()); };
  Store.saveEntity = async function (file, action, payload) {
    if (!Store.apiOn()) return { local: true };
    try { const data = await SB.api.call(file, action, payload || {}); return { ok: true, data }; }
    catch (e) {
      if (!e.status) return { local: true };
      return { ok: false, error: e.message || 'The database rejected this change.' };
    }
  };
  Store.refreshApiData = async function () {
    if (!Store.apiOn()) return false;
    try { await loadApiData(); Store.save(); return true; } catch (e) { return false; }
  };
  // Reservation status for seat maps / badge: Reserved, Occupied, Expired… (Available is computed from capacity).
  SB.seatTone = (status) => ({ reserved: 'info', occupied: 'success', available: 'success', expired: 'danger', cancelled: 'soft' }[status] || 'soft');

  /* ---------------- state ---------------- */
  SB.state = { user: null, perms: [], view: 'overview', theme: 'light', live: true, timers: [], params: {} };
  SB.can = (code) => SB.state.perms.includes(code);

  /* ---------------- theme ---------------- */
  function applyTheme(t) {
    SB.state.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('sbt_theme', t); } catch (e) { /* ignore */ }
    const l = $('#themeLight'), d = $('#themeDark');
    if (l && d) { l.classList.toggle('on', t === 'light'); d.classList.toggle('on', t === 'dark'); }
    if (SB.onTheme) SB.onTheme(t);
  }
  SB.applyTheme = applyTheme;

  /* ---------------- toast / modal / confirm ---------------- */
  function toast(msg, type) {
    const root = $('#toastRoot'); if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    const ico = type === 'success' ? 'circle-check' : type === 'error' ? 'triangle-alert' : type === 'warning' ? 'bell-ring' : 'info';
    el.innerHTML = '<span>' + SB.icon(ico) + '</span><div>' + esc(msg) + '</div>';
    root.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; setTimeout(() => el.remove(), 250); }, 3400);
  }
  SB.toast = toast;

  function modal(html, opts) {
    opts = opts || {};
    const root = $('#modalRoot');
    root.innerHTML = '<div class="modal-backdrop" data-close="1"><div class="modal ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
    const back = root.firstElementChild;
    // Close on a backdrop click or an explicit [data-close] control inside the dialog
    // (the backdrop itself carries data-close, so ignore matches that resolve to it).
    back.addEventListener('click', (e) => { const c = e.target.closest('[data-close]'); if (e.target === back || (c && c !== back)) closeModal(); });
    document.addEventListener('keydown', escClose);
    const first = root.querySelector('input, select, textarea, button');
    if (first) setTimeout(() => first.focus(), 30);
    return root.querySelector('.modal');
  }
  let _pendingPromptResolve = null;
  SB._setPendingPrompt = (fn) => { _pendingPromptResolve = fn; };
  function escClose(e) { if (e.key === 'Escape') { const r = _pendingPromptResolve; _pendingPromptResolve = null; closeModal(); if (r) r(null); } }
  function closeModal() { const root = $('#modalRoot'); if (root) root.innerHTML = ''; document.removeEventListener('keydown', escClose); }
  SB.modal = modal; SB.closeModal = closeModal;

  function confirmDialog(title, message, okLabel, danger) {
    return new Promise((resolve) => {
      const m = modal(
        '<div class="modal-head"><h2>' + esc(title) + '</h2><button class="icon-btn" data-close="1" aria-label="Close">' + SB.icon('x') + '</button></div>' +
        '<div class="modal-body"><p style="color:var(--text-2)">' + esc(message) + '</p></div>' +
        '<div class="modal-foot"><button class="btn btn-outline" data-close="1">' + LT('Cancel', T('cancel')) + '</button><button class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" id="cfmOk">' + esc(okLabel || 'Confirm') + '</button></div>');
      m.querySelector('#cfmOk').addEventListener('click', () => { closeModal(); resolve(true); });
      m.parentElement.addEventListener('click', (e) => { if (e.target === m.parentElement) resolve(false); });
      m.querySelector('.modal-backdrop')?.addEventListener('click', () => resolve(false));
    });
  }
  SB.confirmDialog = confirmDialog;

  function promptDialog(title, message, fields, okLabel) {
    return new Promise((resolve) => {
      const fieldHtml = (fields || []).map((f) =>
        '<div class="field"><label for="pf-' + esc(f.id) + '">' + esc(f.label) + '</label>' +
        '<input class="input" id="pf-' + esc(f.id) + '" type="' + esc(f.type || 'text') + '" ' + (f.required === false ? '' : 'required') + ' autocomplete="' + esc(f.type === 'password' ? 'new-password' : 'off') + '"></div>'
      ).join('');
      const m = modal(
        '<div class="modal-head"><h2>' + esc(title) + '</h2><button class="icon-btn" data-close="1" aria-label="Close">' + SB.icon('x') + '</button></div>' +
        '<form id="pfForm"><div class="modal-body">' +
        (message ? '<p style="color:var(--text-2)">' + esc(message) + '</p>' : '') + fieldHtml +
        '</div><div class="modal-foot"><button type="button" class="btn btn-outline" data-close="1">' + LT('Cancel', T('cancel')) + '</button><button type="submit" class="btn btn-primary">' + esc(okLabel || 'Confirm') + '</button></div></form>');
      let done = false;
      const finish = (val) => { if (done) return; done = true; SB._setPendingPrompt(null); closeModal(); resolve(val); };
      SB._setPendingPrompt(finish);
      m.parentElement.addEventListener('click', (e) => { if (e.target === m.parentElement) finish(null); });
      m.querySelector('[data-close]').addEventListener('click', () => finish(null));
      m.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => finish(null)));
      m.querySelector('#pfForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const out = {};
        (fields || []).forEach((f) => { const el = m.querySelector('#pf-' + CSS.escape(f.id)); out[f.id] = el ? el.value : ''; });
        finish(out);
      });
    });
  }
  SB.promptDialog = promptDialog;

  /* ---------------- SVG charts ---------------- */
  SB.charts = {
    line(points, labels, color) {
      const W = 640, H = 220, padL = 34, padR = 12, padT = 14, padB = 26;
      const max = Math.max(...points, 1) * 1.12, min = 0;
      const iw = W - padL - padR, ih = H - padT - padB;
      const x = (i) => padL + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
      const y = (v) => padT + ih - ((v - min) / (max - min)) * ih;
      const ticks = [0, 1, 2, 3, 4].map((i) => Math.round((max / 4) * i));
      let g = '';
      ticks.forEach((t) => { const yy = y(t); g += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + yy + '" y2="' + yy + '" stroke="var(--chart-grid)" stroke-width="1"/><text x="' + (padL - 8) + '" y="' + (yy + 4) + '" text-anchor="end">' + t + '</text>'; });
      const line = points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p).toFixed(1)).join(' ');
      const area = line + ' L' + x(points.length - 1).toFixed(1) + ' ' + y(0) + ' L' + x(0).toFixed(1) + ' ' + y(0) + ' Z';
      let dots = '';
      points.forEach((p, i) => { dots += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p).toFixed(1) + '" r="3.5" fill="' + color + '" stroke="var(--surface)" stroke-width="1.5"><title>' + esc(labels[i] + ': ' + p) + '</title></circle>'; });
      let lbl = '';
      labels.forEach((l, i) => { if (labels.length <= 7 || i % Math.ceil(labels.length / 6) === 0) lbl += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(l) + '</text>'; });
      return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Trips trend"><path d="' + area + '" fill="' + color + '" opacity=".1"/><path d="' + line + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>' + dots + lbl + g + '</svg>';
    },
    donut(segments) {
      const total = segments.reduce((s, x) => s + x.value, 0) || 1;
      const r = 52, c = 2 * Math.PI * r; let off = 0; let circles = '';
      segments.forEach((s) => {
        const len = (s.value / total) * c;
        circles += '<circle cx="66" cy="66" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="15" stroke-dasharray="' + len.toFixed(2) + ' ' + (c - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 66 66)"><title>' + esc(s.label + ': ' + s.value) + '</title></circle>';
        off += len;
      });
      const svg = '<svg class="donut" viewBox="0 0 132 132" role="img" aria-label="Fleet status"><circle cx="66" cy="66" r="' + r + '" fill="none" stroke="var(--surface-3)" stroke-width="15"/>' + circles + '<text x="66" y="62" text-anchor="middle" style="font-size:22px;font-weight:700;fill:var(--text)">' + Math.round((segments[0].value / total) * 100) + '%</text><text x="66" y="80" text-anchor="middle" style="font-size:10.5px;fill:var(--muted)">' + esc(segments[0].label) + '</text></svg>';
      const lg = '<div class="donut-legend">' + segments.map((s) => '<div><i style="background:' + s.color + '"></i>' + esc(s.label) + '<b>' + s.value + '</b></div>').join('') + '</div>';
      return '<div class="donut-wrap">' + svg + lg + '</div>';
    }
  };

  /* ---------------- shared UI bits ---------------- */
  SB.statusBadge = (status) => {
    const map = { active: 'success', started: 'success', completed: 'info', scheduled: 'soft', paused: 'warning', maintenance: 'warning', suspended: 'danger', inactive: 'danger', open: 'danger', acknowledged: 'warning', in_review: 'info', closed: 'success', retired: 'danger', invited: 'soft', cancelled: 'danger', reserved: 'info', occupied: 'success', expired: 'danger', available: 'success' };
    const label = SB.lang && SB.lang.isFr() ? (SB.lang.t('st_' + status) !== 'st_' + status ? SB.lang.t('st_' + status) : cap(String(status || '').replace('_', ' '))) : cap(String(status || '').replace('_', ' '));
    return '<span class="badge badge-' + (map[status] || 'soft') + '">' + esc(label) + '</span>';
  };
  SB.sevBadge = (s) => '<span class="badge badge-' + ({ low: 'info', medium: 'warning', high: 'danger', critical: 'danger' }[s] || 'soft') + '">' + esc(SB.lang && SB.lang.isFr() ? SB.lang.t('sev_' + s) : cap(s)) + '</span>';

  /* ---------------- trip geometry (shared with dispatcher/driver/student) ---------------- */
  SB.tripPoint = function (trip) {
    const route = Store.route(trip.route_id); if (!route) return null;
    // When OSRM road routing is available (SB.OSM), follow the real streets; else straight lines.
    if (SB.OSM && SB.OSM.routePoint) { const rp = SB.OSM.routePoint(route, trip.progress); if (rp) return rp; }
    const stops = route.stops || [];
    if (!stops.length) { const sc = Store.data.school; return sc ? { lat: Number(sc.lat) || 4.0419, lng: Number(sc.lng) || 9.7543, index: 0 } : null; }
    const cos = Math.cos((stops[0].lat * Math.PI) / 180);
    const segs = []; let total = 0;
    for (let i = 1; i < stops.length; i++) {
      const dx = (stops[i].lng - stops[i - 1].lng) * cos, dy = stops[i].lat - stops[i - 1].lat;
      const len = Math.sqrt(dx * dx + dy * dy) || 1e-9;
      segs.push(len); total += len;
    }
    const p = Math.max(0, Math.min(1, trip.progress));
    let dist = p * total; let i = 0;
    while (i < segs.length && dist > segs[i]) { dist -= segs[i]; i++; }
    if (i >= segs.length) { i = segs.length - 1; dist = segs[i]; }
    const a = stops[i], b = stops[i + 1] || stops[i], k = segs[i] ? dist / segs[i] : 0;
    return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k, index: i };
  };
  SB.tripEta = function (trip) {
    const route = Store.route(trip.route_id); if (!route) return 0;
    const remaining = Math.max(0, 1 - trip.progress);
    const avgSpeedKmh = trip.speed && trip.speed > 5 ? trip.speed : 24;
    const segs = []; let total = 0; const stops = route.stops || [];
    for (let i = 1; i < stops.length; i++) {
      const dx = (stops[i].lng - stops[i - 1].lng) * 111 * Math.cos((stops[i].lat * Math.PI) / 180);
      const dy = (stops[i].lat - stops[i - 1].lat) * 111;
      const l = Math.sqrt(dx * dx + dy * dy); segs.push(l); total += l;
    }
    const roadM = SB.OSM && SB.OSM.routeDistance ? SB.OSM.routeDistance(route) : null;
    const kmLeft = remaining * (roadM ? roadM / 1000 : total * 1.35); // real OSM road distance when routed
    return Math.max(1, Math.round((kmLeft / avgSpeedKmh) * 60 + remaining * stops.length * 0.4));
  };
  SB.stopStatus = function (trip, idx) {
    const route = Store.route(trip.route_id); if (!route) return 'upcoming';
    const segTotal = Math.max(1, (route.stops || []).length - 1);
    const stopPos = idx / segTotal;
    if (trip.status === 'completed' || trip.progress >= stopPos + 0.03) return 'passed';
    if (Math.abs(trip.progress - stopPos) < 0.08 && trip.status === 'started') return 'current';
    return 'upcoming';
  };
  SB.routeStudents = (routeId) => Store.data.students.filter((s) => s.route_id === routeId);

  /* ==========================================================================
     AUTH PAGES (index.php)
     ========================================================================== */
  function apiLoginError(err) {
    if (err && err.status === 401) return LT('Invalid email or password.', T('invalidCreds'));
    if (err && err.code === 'network') return LT('Cannot reach the server. Check that the backend (PHP 8+) is running, or sign in with a demo account below.', T('serverUnreach'));
    return (err && err.message) || LT('Sign-in failed. Please try again.', T('signinFailed'));
  }
  function initLogin() {
    const form = $('#loginForm');
    if (form) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('#email').value.trim().toLowerCase();
      const pass = $('#password').value;
      const remember = (document.getElementById('remember') || {}).checked !== false;
      const err = $('#authError'); err.classList.add('hidden');
      if (!email || !pass) { err.textContent = LT('Please enter your email and password.', T('enterCreds')); err.classList.remove('hidden'); return; }
      const btn = $('#loginBtn'); if (btn) { btn.disabled = true; btn.textContent = LT('Signing in…', T('signingin')); }
      try {
        const res = await SB.api.login(email, pass, remember);
        doLogin(res.user);
      } catch (apiErr) {
        // Backend unreachable (e.g. preview/static hosting): fall back to the simulated demo accounts.
        if (apiErr && apiErr.code === 'network') {
          const u = Store.data.users.find((x) => x.email.toLowerCase() === email);
          if (!u || pass !== u.password) { err.textContent = LT('Invalid email or password.', T('invalidCreds')); err.classList.remove('hidden'); }
          else if (u.status !== 'active') { err.textContent = LT('This account is ' + u.status + '. Contact your administrator.', 'Ce compte est ' + u.status + '. Contactez votre administrateur.'); err.classList.remove('hidden'); }
          else doLogin(u);
        } else {
          err.textContent = apiLoginError(apiErr); err.classList.remove('hidden');
        }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = LT('Sign in to dashboard', T('signin')); }
      }
    });
    const toggle = $('#togglePw');
    if (toggle) toggle.addEventListener('click', () => {
      const pw = $('#password'); const show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      toggle.innerHTML = (window.SB && SB.icon ? SB.icon(show ? 'eye-off' : 'eye') + '<span>' + (show ? LT('Hide', T('hide')) : LT('Show', T('show'))) + '</span>' : (show ? LT('Hide', T('hide')) : LT('Show', T('show'))));
      toggle.setAttribute('aria-label', show ? LT('Hide password', T('hidepassword')) : LT('Show password', T('showpassword')));
    });
    const forgot = $('#forgotBtn');
    if (forgot) forgot.addEventListener('click', async () => {
      const ok = $('#authOk'), err = $('#authError'); err.classList.add('hidden');
      const email = ($('#email').value || '').trim();
      if (!email) { err.textContent = LT('Enter your email above, then click “Forgot password?”.', T('enterEmailReset')); err.classList.remove('hidden'); return; }
      try { await SB.api.requestReset(email); } catch (e) { /* server always answers generically */ }
      ok.textContent = LT('If that account exists, a password reset link has been sent to your email.', T('resetSent'));
      ok.classList.remove('hidden');
    });
    const params = new URLSearchParams(location.search);
    const wantSwitch = params.get('switch') === '1' || params.get('add') === '1';
    const saved = readSession();
    if (saved && !wantSwitch) location.replace('dashboard.php');
    if (wantSwitch) renderAccountPicker();
  }

  function renderAccountPicker() {
    const allSlots = (SB.api && SB.api.slots) ? SB.api.slots() : {};
    // Which account is this tab acting as? sessionStorage keeps the active slot.
    // When a student has just signed out / is on the login page, the picker must
    // never list administrator or driver logins — only student accounts show.
    let activeRole = null;
    try { const a = SB.api && SB.api.activeSlot ? SB.api.activeSlot() : null; if (a && a.user) activeRole = a.user.role_code || a.user.role; } catch (e) { /* ignore */ }
    // After a student signs out the active slot is cleared, so remember in this tab
    // that the last account here was a student — the picker then stays student-only.
    let stuGuard = false; try { stuGuard = sessionStorage.getItem('sbt_student_guard') === '1'; } catch (e) { /* ignore */ }
    const stuOnly = activeRole === 'STU' || (!activeRole && stuGuard);
    const slots = stuOnly ? Object.fromEntries(Object.entries(allSlots).filter(([, v]) => v && v.user && (v.user.role_code || v.user.role) === 'STU')) : allSlots;
    const keys = Object.keys(slots).filter((k) => slots[k] && slots[k].user);
    if (!keys.length) return;
    keys.sort((a, b) => ((slots[b].at || 0) - (slots[a].at || 0)));
    const card = document.querySelector('.auth-card'); if (!card) return;
    let panel = document.getElementById('accountPicker');
    if (!panel) { panel = document.createElement('div'); panel.id = 'accountPicker'; card.insertBefore(panel, card.querySelector('form')); }
    const active = SB.api && SB.api.activeSlot ? SB.api.activeSlot() : null;
    const activeKey = active && active.key ? active.key : null;
    const rows = keys.map((k) => { const u = slots[k].user || {}; const ini = (u.full_name || '?').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase(); return '<div class="slot-row"><span class="avatar">' + esc(ini) + '</span><div class="grow"><div class="slot-name">' + esc(u.full_name || k) + (k === activeKey ? ' <span class="badge badge-soft">' + LT('Now', T('nowbadge')) + '</span>' : '') + '</div><div class="slot-meta">' + esc(roleLabel(u.role_code || u.role)) + ' \u00b7 ' + esc(u.email || k) + '</div></div><button type="button" class="btn btn-sm btn-primary" data-openacc="' + esc(k) + '">' + LT('Open', T('openacct')) + '</button><button type="button" class="btn btn-sm btn-ghost" data-outacc="' + esc(k) + '" style="color:var(--danger)">' + LT('Sign out', T('signout')) + '</button></div>'; }).join('');
    const hint = paramsAddMode() ? 'Add another account — your existing sessions stay signed in.' : 'Signed-in accounts on this browser — open one to continue.';
    panel.innerHTML = '<div class="slot-list">' + rows + '</div><p class="hint" style="margin:0 0 10px">' + hint + '<br>To sign in as someone else, use the form below — that account gets its own session and the others stay signed in.</p>';
    panel.querySelectorAll('[data-openacc]').forEach((b) => b.addEventListener('click', () => switchAccount(b.dataset.openacc)));
    panel.querySelectorAll('[data-outacc]').forEach((b) => b.addEventListener('click', () => signOutAccount(b.dataset.outacc)));
    function paramsAddMode() { try { return new URLSearchParams(location.search).get('add') === '1'; } catch (e) { return false; } }
  }
  function doLogin(u) {
    try { if ((u.role_code || u.role) === 'STU') sessionStorage.setItem('sbt_student_guard', '1'); else sessionStorage.removeItem('sbt_student_guard'); } catch (e) { /* ignore */ }
    const sess = { user: { id: u.id, full_name: u.full_name, email: u.email, role_code: u.role_code || u.role, role: u.role || u.role_code, phone: u.phone, school_id: u.school_id, must_change_password: !!u.must_change_password }, at: Date.now() };
    try { localStorage.setItem('sbt_session', JSON.stringify(sess)); } catch (e) { /* ignore */ }
    u.last_login = new Date().toISOString();
    Store.log('SIGNIN_SUCCESS', 'user', u.role_code);
    location.replace('dashboard.php');
  }
  function readSession() {
    // Real API session (token issued by api/auth.php) takes precedence over the demo session.
    // Multi-session: the active slot (sbt_active_slot) decides which account this tab shows.
    if (SB.api && SB.api.hasToken()) {
      try {
        const slot = SB.api.activeSlot ? SB.api.activeSlot() : null;
        const slotUser = slot && slot.user ? slot.user : null;
        const s = JSON.parse(localStorage.getItem('sbt_session') || 'null');
        const su = slotUser && slotUser.id ? slotUser : (s && s.user && s.user.id ? s.user : null);
        if (su) return { user: Object.assign({}, su, { role_code: su.role_code || su.role }), api: true, slotKey: slot && slot.key ? slot.key : (su.email || '').toLowerCase() };
      } catch (e) { /* fall through */ }
    }
    try {
      const s = JSON.parse(localStorage.getItem('sbt_session') || 'null');
      if (!s || !s.user) return null;
      const u = Store.data.users.find((x) => x.id === s.user.id);
      if (!u || u.status !== 'active') return null;
      return { user: u };
    } catch (e) { return null; }
  }
  function roleLabel(code) { if (SB.lang && SB.lang.isFr()) { const k = 'role_' + String(code || '').toLowerCase(); const v = SB.lang.t(k); if (v !== k) return v; } return ({ ADM: 'Administrator', DRV: 'Driver', STU: 'Student' })[code] || code || ''; }
  function buildAccountSwitcher(sess) {
    const btn = document.getElementById('switchBtn'); if (!btn) return;
    let slots = {}; try { slots = (SB.api && SB.api.slots) ? SB.api.slots() : {}; } catch (e) { slots = {}; }
    const activeKey = sess && sess.slotKey ? sess.slotKey : null;
    // Student AND driver sessions must not see the account switcher at all:
    // for a student, only student slots are ever shown; for a driver the button
    // is hidden outright (managers/admins keep full multi-account switching).
    const activeRole = sess && sess.user ? (sess.user.role_code || sess.user.role) : null;
    const visibleSlots = (activeRole === 'STU') ? Object.fromEntries(Object.entries(slots).filter(([, v]) => v && v.user && (v.user.role_code || v.user.role) === 'STU')) : slots;
    const others = Object.keys(visibleSlots).filter((k) => k !== activeKey && visibleSlots[k] && visibleSlots[k].user);
    const total = Object.keys(visibleSlots).length;
    const show = sess && sess.api && total > 1 && activeRole !== 'DRV' && activeRole !== 'STU';
    btn.classList.toggle('hidden', !show);
    btn.addEventListener('click', async () => {
      const rows = Object.keys(visibleSlots).map((k) => { const s = visibleSlots[k]; const u = s.user || {}; const isActive = k === activeKey; const ini = (u.full_name || '?').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase(); return '<div class="slot-row"><span class="avatar">' + esc(ini) + '</span><div class="grow"><div class="slot-name">' + esc(u.full_name || k) + (isActive ? ' <span class="badge badge-soft">' + LT('Now', T('nowbadge')) + '</span>' : '') + '</div><div class="slot-meta">' + esc(roleLabel(u.role_code || u.role)) + ' \u00b7 ' + esc(u.email || k) + '</div></div>' + (isActive ? '' : '<button class="btn btn-sm btn-primary" data-switch="' + esc(k) + '">' + LT('Open', T('openacct')) + '</button>') + '<button class="btn btn-sm btn-ghost" data-signout="' + esc(k) + '" style="color:var(--danger)">' + LT('Sign out', T('signout')) + '</button></div>'; }).join('');
      const m = SB.modal('<div class="modal-head"><div><h2>' + LT('Switch account', T('switchaccount')) + '</h2><div class="sub muted small">' + LT('All these accounts stay signed in on this browser. Opening one keeps the others signed in.', 'Tous ces comptes restent connectés dans ce navigateur. L’ouverture d’un compte conserve les autres connectés.') + '</div></div><button class="icon-btn" data-close="1" aria-label="Close">' + SB.icon('x') + '</button></div><div class="modal-body"><div class="slot-list">' + rows + '</div><p class="small muted">Tip: open this site in a second tab to run two accounts at the same time \u2014 each tab keeps its own active account.</p></div><div class="modal-foot"><button class="btn btn-outline" data-close="1">' + LT('Cancel', T('cancel')) + '</button><button class="btn btn-outline" id="addAccountBtn">' + LT('+ Add account', '+ Ajouter un compte') + '</button></div>');
      SB.bind(m, '[data-close]', 'click', () => SB.closeModal());
      SB.bind(m, '[data-switch]', 'click', (e, b) => switchAccount(b.dataset.switch));
      SB.bind(m, '[data-signout]', 'click', async (e, b) => { const em = b.dataset.signout; if (em !== activeKey) { signOutAccount(em); } else { SB.closeModal(); if (await confirmDialog(LT('Sign out', T('signout')), LT('Sign out this account on this device? Other accounts stay signed in.', 'Déconnecter ce compte sur cet appareil ? Les autres comptes restent connectés.'), LT('Sign out', T('signout')), true)) logout(); } });
      const addBtn = m.querySelector('#addAccountBtn'); if (addBtn && activeRole === 'STU') addBtn.style.display = 'none'; if (addBtn) addBtn.addEventListener('click', () => { SB.closeModal(); location.replace('index.php?add=1'); });
    });
  }
  function logout() {
    if (SB.state) SB.state._loggingOut = true;
    // Remember a student sign-out in this tab so the login page picker that
    // follows never lists administrator/driver accounts to the student.
    try { const r = SB.state && SB.state.user ? (SB.state.user.role_code || SB.state.user.role) : (readSession() ? ((readSession().user || {}).role_code || (readSession().user || {}).role) : null); if (r === 'STU') sessionStorage.setItem('sbt_student_guard', '1'); else sessionStorage.removeItem('sbt_student_guard'); } catch (e) { /* ignore */ }
    // Sign out only the ACTIVE account; other signed-in accounts (slots) stay put.
    // If slots remain, go to a switcher on the login page instead of a blank sign-in.
    const finish = () => {
      try { localStorage.removeItem('sbt_session'); } catch (e) { /* ignore */ }
      const nSlots = SB.api && SB.api.slots ? Object.keys(SB.api.slots()).length : 0;
      location.replace(nSlots > 0 ? 'index.php?switch=1' : 'index.php');
    };
    if (SB.api && SB.api.hasToken()) SB.api.logout().then(finish, finish); else finish();
  }
  SB.logout = logout;
  function switchAccount(email) {
    if (!SB.api || !SB.api.switchTo(email)) { location.replace('index.php'); return; }
    // Clear cached demo/API data so the new role loads its own workspace fresh.
    try { localStorage.removeItem('sbt_data_v2'); } catch (e) { /* ignore */ }
    location.replace('dashboard.php');
  }
  SB.switchAccount = switchAccount;
  function signOutAccount(email) {
    const done = () => { location.replace(SB.api && SB.api.slots && Object.keys(SB.api.slots()).length ? 'index.php?switch=1' : 'index.php'); };
    if (SB.api && SB.api.logoutSlot) SB.api.logoutSlot(email).then(done, done); else done();
  }
  SB.signOutAccount = signOutAccount;
  async function promptPasswordChange() {
    const pw = await SB.promptDialog('Change your password', 'This account was created with a temporary password. Choose a new password (at least 10 characters) to continue.', [{ id: 'current', label: 'Current password', type: 'password' }, { id: 'next', label: 'New password', type: 'password' }, { id: 'confirm', label: 'Confirm new password', type: 'password' }], 'Change password');
    if (!pw) return; // can retry next sign-in; dashboard stays usable meanwhile
    if (pw.next !== pw.confirm) { SB.toast('New passwords do not match.', 'warning'); return; }
    try {
      await SB.api.changePassword(pw.current, pw.next);
      SB.state.user.must_change_password = false;
      try { const s = JSON.parse(localStorage.getItem('sbt_session') || 'null'); if (s && s.user) { s.user.must_change_password = false; localStorage.setItem('sbt_session', JSON.stringify(s)); } const slot = SB.api.activeSlot ? SB.api.activeSlot() : null; if (slot && slot.user) { slot.user.must_change_password = false; if (SB.api.switchTo) SB.api.switchTo(slot.key); } } catch (e) { /* ignore */ }
      SB.toast('Password changed — you are signed in with a fresh session.', 'success');
    } catch (e) { SB.toast(e.message || 'Password change failed.', 'warning'); }
  }
  SB.promptPasswordChange = promptPasswordChange;

  /* ==========================================================================
     DASHBOARD SHELL
     ========================================================================== */
  const NAV = [
    { key: 'overview', label: 'Overview', icon: 'layout-dashboard', view: 'overview' },
    { key: 'live', label: 'Live Map', icon: 'map', perm: 'track.view' },
    { key: 'trips', label: 'Trips', icon: 'bus', perm: 'trip.view' },
    { key: 'bookings', label: 'Seat Bookings', icon: 'armchair', perm: 'booking.manage' },
    { key: 'alerts', label: 'Alerts', icon: 'bell', perm: 'track.view' },
    { key: 'incidents', label: 'Incidents', icon: 'triangle-alert', perm: 'incident.view' },
    { key: 'buses', label: 'Buses', icon: 'bus', perm: 'bus.view' },
    { key: 'drivers', label: 'Drivers', icon: 'contact-round', perm: 'driver.view' },
    { key: 'routes', label: 'Routes & Stops', icon: 'map-pin', perm: 'route.view' },
    { key: 'students', label: 'Students', icon: 'graduation-cap', perm: 'student.view' },
    { key: 'reports', label: 'Reports', icon: 'trending-up', perm: 'report.view' },
    { key: 'audit', label: 'Audit Log', icon: 'file-clock', perm: 'audit.view' },
    { key: 'users', label: 'Users & Roles', icon: 'users', perm: 'user.manage' },
    { key: 'settings', label: 'Settings', icon: 'settings', perm: 'config.manage' },
    // role-specific workspaces
    { key: 'my-trip', label: 'My Trip', icon: 'bus', roleOnly: 'DRV' },
    { key: 'my-bus', label: 'My Bus', icon: 'bus', roleOnly: 'STU' },
    { key: 'notifications', label: 'Notifications', icon: 'bell', roleOnly: 'STU' }
  ];

  function navFor(role) {
    return NAV.filter((n) => {
      if (n.roleOnly) return n.roleOnly === role;
      if (n.perm && !SB.can(n.perm)) return false;
      return true;
    });
  }
  const NAVKEY = { 'my-trip': 'mytrip', 'my-bus': 'mybus', audit: 'audit', users: 'users' };
  function navLabel(n) { if (SB.lang && SB.lang.isFr()) { const k = NAVKEY[n.key] || n.key; const v = SB.lang.t(k); if (v !== k) return v; } return n.label; }
  SB.navLabel = navLabel;
  function buildNav(role) {
    const nav = $('#mainNav'); if (!nav) return;
    const items = navFor(role);
    const needsHead = items.some((i) => !i.roleOnly);
    const firstRoleOnly = items.find((i) => i.roleOnly);
    nav.innerHTML = items.map((n) => {
      const head = needsHead && n === firstRoleOnly ? '<div class="nav-section">' + LT('My workspace', T('myworkspace')) + '</div>' : '';
      return head + '<button class="nav-item' + (SB.state && SB.state.view === n.key ? ' active' : '') + '" data-view="' + n.key + '"><span class="ico">' + SB.icon(n.icon) + '</span><span>' + esc(navLabel(n)) + '</span><span class="count hidden" data-count="' + n.key + '"></span></button>';
    }).join('');
    refreshBadges();
  }
  SB.buildNav = buildNav;
  function titFor(view) {
    const t = TITLES[view] || ['', ''];
    if (!SB.lang || !SB.lang.isFr()) return t;
    const tk = NAVKEY[view] || view;
    const title = SB.lang.t(tk); const sk = 't_' + tk + '_sub'; const sub = SB.lang.t(sk);
    return [title !== tk ? title : t[0], sub !== sk ? sub : t[1]];
  }
  SB.titFor = titFor;

  function bootDashboard() {
    const sess = readSession();
    if (!sess) { location.replace('index.php'); return; }
    const role = sess.user.role_code;
    SB.state.user = { id: sess.user.id, full_name: sess.user.full_name, email: sess.user.email, role_code: role, role, phone: sess.user.phone, school_id: sess.user.school_id };
    SB.state.apiMode = !!sess.api;
    SB.state.perms = (ROLES[role] || { perms: [] }).perms;
    const apiReady = sess.api ? loadApiData().then(() => { Store.save(); return true; }).catch(() => false) : Promise.resolve(false);

    // shell chrome
    const sch = Store.data.school;
    $('#schoolName').textContent = sch.short_name || sch.name;
    $('#schoolName').title = sch.name;
    $('#userName').textContent = SB.state.user.full_name;
    $('#userRole').textContent = SB.lang && SB.lang.isFr() ? roleLabel(role) : ROLES[role].label;
    $('#userAvatar').textContent = SB.state.user.full_name.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();
    $('#logoutBtn').addEventListener('click', async () => { if (await confirmDialog(LT('Sign out', T('signout')), LT('End your session on this device?', T('endSession')), LT('Sign out', T('signout')))) logout(); });
    buildAccountSwitcher(sess);
    if (SB.state.apiMode && sess.user.must_change_password) promptPasswordChange();
    $('#menuBtn').addEventListener('click', () => toggleSidebar(true));
    $('#sidebarClose').addEventListener('click', () => toggleSidebar(false));
    $('#scrim').addEventListener('click', () => toggleSidebar(false));
    $('#themeLight').addEventListener('click', () => applyTheme('light'));
    $('#themeDark').addEventListener('click', () => applyTheme('dark'));
    $('#notifBtn').addEventListener('click', openNotifications);

    try { applyTheme(localStorage.getItem('sbt_theme') || 'light'); } catch (e) { applyTheme('light'); }

    const items = navFor(role);
    buildNav(role);
    const nav = $('#mainNav');
    nav.addEventListener('click', (e) => { const b = e.target.closest('.nav-item'); if (!b) return; toggleSidebar(false); go(b.dataset.view); });

    const defaults = { DRV: 'my-trip', STU: 'my-bus' };
    const initial = (location.hash || '').replace(/^#\/?/, '') || defaults[role] || 'overview';
    const startView = items.some((i) => i.key === initial) ? initial : items[0].key;
    if (sess.api) { apiReady.then(() => go(startView)); } else { go(startView); }

    startTicker();
    updateLivePill();
    refreshBadges();
  }

  function toggleSidebar(open) {
    const sb = $('#sidebar'), sc = $('#scrim');
    sb.classList.toggle('open', open); sc.hidden = !open;
  }
  function updateLivePill() {
    const p = $('#livePill'); if (!p) return;
    const running = Store.activeTrips().length;
    p.classList.toggle('paused', !SB.state.live);
    p.innerHTML = '<span class="dot"></span> ' + (SB.state.live ? LT('Live', T('livepill')) + ' · ' + running + ' ' + LT('running', T('running')) : LT('Paused', T('pausedpill')));
  }
  SB.updateLivePill = updateLivePill;

  function refreshBadges() {
    const openAlerts = Store.data.alerts.filter((a) => a.status === 'open').length;
    const c = document.querySelector('[data-count="alerts"]');
    if (c) { c.textContent = openAlerts || ''; c.classList.toggle('hidden', !openAlerts); }
    const role = SB.state.user ? SB.state.user.role_code : '';
    const unread = Store.data.notifications.filter((n) => !n.read && (n.audience === 'all' || n.audience === role)).length;
    const dot = $('#notifDot'); if (dot) dot.classList.toggle('hidden', !unread);
  }
  SB.refreshBadges = refreshBadges;

  /* ---------------- notifications drawer ---------------- */
  function openNotifications() {
    const role = SB.state.user.role_code;
    const list = Store.data.notifications.filter((n) => n.audience === 'all' || n.audience === role || role === 'ADM');
    const root = $('#drawerRoot');
    root.innerHTML = '<div class="drawer-backdrop" data-close-drawer="1"></div><aside class="drawer" role="dialog" aria-label="' + LT('Notifications', T('notifications')) + '">' +
      '<div class="drawer-head"><h2>' + SB.icon('bell') + ' ' + LT('Notifications', T('notifications')) + '</h2><button class="icon-btn" data-close-drawer="1" aria-label="' + LT('Close', T('close')) + '">' + SB.icon('x') + '</button></div>' +
      '<div class="drawer-body"><ul class="list-plain">' +
      (list.length ? list.map((n) => '<li><span class="ico-bubble">' + (n.audience === 'STU' ? SB.icon('bus') : SB.icon('megaphone')) + '</span><div class="grow"><div class="t">' + esc(n.title) + (n.read ? '' : ' <span class="badge badge-soft">' + LT('New', T('newbadge')) + '</span>') + '</div><div class="d">' + esc(n.body) + '</div><div class="when" style="font-size:.72rem;color:var(--muted);margin-top:2px">' + relTime(n.at) + '</div></div></li>').join('') : '<li><div class="empty">' + LT('No notifications yet.', T('nonprofit')) + '</div></li>') +
      '</ul></div><div class="drawer-foot" style="padding:12px;border-top:1px solid var(--border)"><button class="btn btn-outline btn-block" id="markRead">' + LT('Mark all as read', T('markallread')) + '</button></div></aside>';
    root.querySelectorAll('[data-close-drawer]').forEach((b) => b.addEventListener('click', () => { root.innerHTML = ''; }));
    const mr = root.querySelector('#markRead');
    if (mr) mr.addEventListener('click', () => { list.forEach((n) => { n.read = true; }); Store.save(); refreshBadges(); openNotifications(); toast(LT('Notifications marked as read', 'Notifications marquées comme lues'), 'success'); });
  }

  /* ---------------- simulation ticker ---------------- */
  function startTicker() {
    if (SB.state.timer) clearInterval(SB.state.timer);
    SB.state.timer = setInterval(() => {
      if (!SB.state.live) return;
      const active = Store.activeTrips();
      let changed = false;
      active.forEach((t) => {
        if (t.status !== 'started') return;
        const prev = t.progress;
        t.progress = Math.min(1, t.progress + 0.0028);
        changed = true;
        const route = Store.route(t.route_id);
        if (route) {
          const segTotal = route.stops.length - 1;
          const stopAt = (idx) => idx / segTotal;
          const nextIdx = t.nextStopIdx ?? 0;
          if ((route.stops || []).length > 1 && nextIdx < route.stops.length && prev < stopAt(nextIdx) && t.progress >= stopAt(nextIdx)) {
            t.nextStopIdx = nextIdx + 1;
            if (nextIdx > 0) {
              const stop = route.stops[nextIdx];
              Store.alert('stop_arrival', 'low', (route.name || 'Bus') + ' arrived at ' + stop.name + ' stop', t.id);
              if (nextIdx === route.stops.length - 1) {
                t.progress = 1; t.status = 'completed'; t.ended_at = new Date().toISOString(); t.speed = 0;
                SB.onTripCompleted && SB.onTripCompleted(t);
              }
            }
          }
        }
      });
      // Grace period enforcement: reservations whose grace elapsed (or whose trip ended) expire and free their seat
      if (Store.expireReservations().length) changed = true;
      if (changed) {
        SB.onTick && SB.onTick();
        if (!document.querySelector('.modal-backdrop')) updateLivePill();
        refreshBadges();
      }
    }, 1200);
  }

  /* ---------------- router ---------------- */
  function go(view) {
    const allowed = navFor(SB.state.user.role_code).some((n) => n.key === view);
    if (!allowed) view = navFor(SB.state.user.role_code)[0].key;
    SB.state.view = view;
    if (location.hash !== '#/' + view) history.replaceState(null, '', '#/' + view);
    $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    render();
  }
  SB.go = go;

  const TITLES = {
    overview: ['Overview', 'Network health at a glance'], live: ['Live Map', 'Real-time bus positions & geofence status'], trips: ['Trips', 'Today’s schedule and trip history'],
    bookings: ['Seat Bookings', 'Reserve seats for students and monitor boarding'],
    alerts: ['Alerts', 'Operational alerts needing attention'], incidents: ['Incidents', 'Reported incidents across the fleet'], buses: ['Buses', 'Fleet register & compliance'],
    drivers: ['Drivers', 'Driver roster & licence compliance'], routes: ['Routes & Stops', 'Route plans, stops and timings'], students: ['Students', 'Student register & transport assignments'],
    reports: ['Reports', 'Operational insights & exports'], audit: ['Audit Log', 'Immutable activity trail'],
    users: ['Users & Roles', 'Accounts, roles and access'], settings: ['Settings', 'School configuration & sample data'], 'my-trip': ['My Trip', 'Today’s run and live navigation'],
    'my-bus': ['My Bus', 'Live status of your school bus'], notifications: ['Notifications', 'Updates about your school bus']
  };

  function render() {
    const v = SB.state.view;
    const t = titFor(v);
    $('#pageTitle').textContent = t[0]; $('#pageSub').textContent = t[1];
    document.title = (t[0] || 'School Bus Tracker') + ' · School Bus Tracker';
    const root = $('#viewRoot');
    root.innerHTML = '<div class="loading">' + LT('Loading…', T('loading')) + '</div>';
    const mods = SB.views || {};
    const fn = mods[v] || (v === 'overview' ? viewOverview : null);
    if (!fn) { root.innerHTML = '<div class="card"><div class="empty"><div class="big">' + SB.icon('hard-hat') + '</div>' + LT('This screen is not available for your role.', T('screenUnavailable')) + '</div></div>'; return; }
    root.innerHTML = '';
    try { fn(root); } catch (err) { console.error(err); root.innerHTML = '<div class="card"><div class="empty"><div class="big">' + SB.icon('triangle-alert') + '</div>' + LT('Something went wrong rendering this view.', T('renderError')) + '<br><small>' + esc(err.message) + '</small></div></div>'; }
    refreshBadges(); updateLivePill();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    SB.onRoute && SB.onRoute(v);
  }
  SB.rerender = render;
  SB.render = render;

  /* ==========================================================================
     OVERVIEW (Administrator)
     ========================================================================== */
  function recentActivityRows(d) {
    // Overview feed: never show the detail text, and never show administrator
    // activity to students or drivers. Admins see the full feed; other roles
    // only see their own (and system) activity, without details.
    const myRole = SB.state && SB.state.user ? (SB.state.user.role_code || SB.state.user.role) : null;
    const hideAdmin = myRole === 'STU' || myRole === 'DRV';
    return (d.audit || []).filter((a) => !hideAdmin || (a.role || '') !== 'ADM').slice(0, 6);
  }
  function viewOverview(root) {
    const d = Store.data;
    const trips = Store.todayTrips();
    const active = trips.filter((t) => t.status === 'started' || t.status === 'paused');
    const openAlerts = d.alerts.filter((a) => a.status === 'open');
    const studentsTotal = d.students.length;
    const fleetActive = d.buses.filter((b) => b.status === 'active').length;
    const seatTotals = trips.reduce((acc, t) => { const s = Store.seatStats(t); acc.capacity += s.capacity; acc.reserved += s.reserved; acc.occupied += s.occupied; acc.available += s.available; return acc; }, { capacity: 0, reserved: 0, occupied: 0, available: 0 });
    const fleetSegments = [
      { label: 'Active', value: d.buses.filter((b) => b.status === 'active').length, color: 'var(--chart-3)' },
      { label: 'Maintenance', value: d.buses.filter((b) => b.status === 'maintenance').length, color: 'var(--chart-4)' },
      { label: 'Retired', value: d.buses.filter((b) => b.status === 'retired').length, color: 'var(--chart-6)' }
    ].filter((s) => s.value > 0);

    root.innerHTML =
      '<div class="stack">' +
      (openAlerts.length ? '<div class="banner"><span class="b-ico">' + SB.icon('bell-ring') + '</span><div class="grow"><strong>' + openAlerts.length + ' open alert' + (openAlerts.length > 1 ? 's' : '') + '</strong> — ' + esc(openAlerts[0].message) + '</div>' + (SB.can('alert.ack') || SB.can('track.view') ? '<button class="btn btn-sm btn-primary" data-goto="alerts">Review</button>' : '') + '</div>' : '') +
      '<div class="grid grid-4">' +
      statCard('Students', studentsTotal, 'graduation-cap', '', d.routes.length + ' routes in service', '') +
      statCard('Active buses', fleetActive + ' / ' + d.buses.length, 'bus', 'green', d.drivers.filter((x) => x.status === 'active').length + ' active drivers', '') +
      statCard('Trips today', trips.length, 'map', 'cyan', active.length + ' running now', '') +
      statCard('Open alerts', openAlerts.length, 'bell', openAlerts.length ? 'red' : 'green', openAlerts.length ? 'Need acknowledgement' : 'All clear', '') +
      '</div>' +
      '<div class="grid grid-2-1">' +
      '<div class="card"><div class="card-head"><div><h2>Trips — last 12 school days</h2><div class="sub">Completed and scheduled runs per day</div></div><span class="badge badge-soft">simulated</span></div><div class="card-body"><div class="chart-box" id="trendChart"></div></div></div>' +
      '<div class="card"><div class="card-head"><h2>Fleet status</h2></div><div class="card-body">' + SB.charts.donut(fleetSegments) + '</div></div>' +
      '</div>' +
      '<div class="grid grid-3">' +
      statCard('Seats reserved', seatTotals.reserved, 'armchair', 'cyan', 'Held for students · ' + seatTotals.capacity + ' seats on today’s trips', '') +
      statCard('Seats occupied', seatTotals.occupied, 'circle-check', 'green', 'Students boarded and seated', '') +
      statCard('Seats available', seatTotals.available, 'armchair', '', 'Grace period ' + (d.school.grace_period_minutes || 3) + ' min after arrival', '') +
      '</div>' +
      '<div class="grid grid-2-1">' +
      '<div class="card"><div class="card-head"><h2>Active trips</h2><button class="btn btn-sm btn-outline" data-goto="live">Open live map ' + SB.icon('arrow-right') + '</button></div><div class="card-body flush"><div class="table-wrap"><table class="table stack"><thead><tr><th>Route</th><th>Bus / Driver</th><th style="width:160px">Progress</th><th>ETA</th><th>Status</th></tr></thead><tbody>' +
      (active.length ? active.map((t) => {
        const r = Store.route(t.route_id), b = Store.bus(t.bus_id), dr = Store.driver(t.driver_id);
        return '<tr><td data-label="Route"><div class="primary-cell">' + esc(r.name) + '</div><div class="secondary-cell">' + esc(r.direction === 'to_school' ? 'To IUG (Douala)' : 'From IUG (Douala)') + '</div></td>' +
          '<td data-label="Bus / Driver"><div class="primary-cell">' + esc(b.plate_no) + '</div><div class="secondary-cell">' + esc(dr.full_name) + '</div></td>' +
          '<td data-label="Progress"><div class="progress"><i style="width:' + Math.round(t.progress * 100) + '%"></i></div><div class="secondary-cell" style="margin-top:3px">' + Math.round(t.progress * 100) + '% complete</div></td>' +
          '<td data-label="ETA">' + SB.tripEta(t) + ' min</td><td data-label="Status">' + SB.statusBadge(t.status) + '</td></tr>';
      }).join('') : '<tr><td colspan="5"><div class="empty"><div class="big">' + SB.icon('route') + '</div>No trips running right now.</div></td></tr>') +
      '</tbody></table></div></div></div>' +
      '<div class="card"><div class="card-head"><h2>Latest alerts</h2><button class="btn btn-sm btn-ghost" data-goto="alerts">All</button></div><ul class="list-plain">' +
      d.alerts.slice(0, 5).map((a) => '<li><span class="ico-bubble" style="background:var(--' + ({ high: 'danger', critical: 'danger', medium: 'warning', low: 'info' }[a.severity]) + '-soft)">' + (a.type === 'delay' ? SB.icon('timer') : a.type === 'route_deviation' ? SB.icon('compass') : a.type === 'idle' ? SB.icon('pause') : SB.icon('map-pin')) + '</span><div class="grow"><div class="t">' + esc(a.message) + '</div><div class="d">' + SB.sevBadge(a.severity) + ' · ' + relTime(a.created_at) + '</div></div></li>').join('') +
      '</ul></div>' +
      '</div>' +
      '<div class="grid grid-2">' +
      '<div class="card"><div class="card-head"><h2>Fleet compliance</h2></div><div class="card-body"><div class="stack" style="gap:10px">' +
      d.buses.map((b) => {
        const ini = new Date(b.inspection_expiry) - new Date(); const days = Math.ceil(ini / 86400000);
        const bad = days < 30;
        return '<div class="bar-row"><span style="font-weight:600">' + esc(b.plate_no) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.max(8, Math.min(100, 100 - Math.max(0, days))) + '%;background:var(--' + (bad ? 'danger' : 'success') + ')"></div></div><span class="val">' + days + 'd</span></div>';
      }).join('') +
      '</div><p class="hint" style="text-align:left;margin-top:12px">Days until next inspection per bus. Red = due within 30 days.</p></div></div>' +
      '<div class="card"><div class="card-head"><h2>Recent activity</h2>' + (SB.can('audit.view') ? '<button class="btn btn-sm btn-ghost" data-goto="audit">Audit log</button>' : '') + '</div><ul class="list-plain">' +
      recentActivityRows(d).map((a) => '<li><span class="ico-bubble">' + SB.icon(({ SIGNIN_SUCCESS: 'log-in', TRIP_STARTED: 'bus', TRIP_ENDED: 'flag', ALERT_ACKNOWLEDGED: 'bell', STUDENT_ASSIGNED: 'graduation-cap', ROUTE_CREATED: 'map-pin', CONFIG_UPDATED: 'settings', USER_SUSPENDED: 'user-x', INCIDENT_CREATED: 'triangle-alert', INCIDENT_ACKNOWLEDGED: 'triangle-alert', SEAT_RESERVED: 'armchair', SEAT_RELEASED: 'undo-2', STUDENT_BOARDED: 'circle-check', RESERVATION_EXPIRED: 'hourglass', STOP_ARRIVAL: 'map-pin' }[a.action] || 'file-text')) + '</span><div class="grow"><div class="t">' + esc(a.actor) + ' · ' + esc(cap(a.action.replace(/_/g, ' ').toLowerCase())) + '</div></div><span class="when">' + relTime(a.at) + '</span></li>').join('') + (recentActivityRows(d).length ? '' : '<li><div class="empty small">No recent activity to show.</div></li>') +
      '</ul></div>' +
      '</div></div>';

    const hist = d.history.slice().reverse();
    $('#trendChart').innerHTML = SB.charts.line(hist.map((h) => h.trips), hist.map((h) => fmtShort(h.date)), 'var(--chart-1)');
    root.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => go(b.dataset.goto)));
  }
  SB.viewOverview = viewOverview;

  function statCard(label, value, icon, tone, delta, cls) {
    return '<div class="stat"><div class="stat-top"><span class="label">' + esc(label) + '</span><span class="ico ' + (tone || '') + '">' + (SB.hasIcon && SB.hasIcon(icon) ? SB.icon(icon) : icon) + '</span></div><div class="value">' + esc(value) + '</div><div class="delta ' + (cls || '') + '">' + esc(delta) + '</div></div>';
  }
  SB.statCard = statCard;

  /* ---------------- tiny shared helpers used by modules ---------------- */
  SB.bind = function (root, sel, evt, fn) { root.querySelectorAll(sel).forEach((el) => el.addEventListener(evt, (e) => fn(e, el))); };
  SB.permGuard = function (root, selector, perm) { if (!SB.can(perm)) root.querySelectorAll(selector).forEach((el) => el.remove()); };

  /* ==========================================================================
     BOOT
     ========================================================================== */
  function boot() {
    Store.load();
    SB.views = SB.views || {};
    applyStaticStrings();
    const isDash = !!document.getElementById('viewRoot');
    wireLangToggle(() => {
      try { const dr = $('#drawerRoot'); if (dr) dr.innerHTML = ''; } catch (e) { /* ignore */ }
      if (!isDash) { if (typeof renderAccountPicker === 'function') renderAccountPicker(); return; }
      const role = SB.state.user ? SB.state.user.role_code : '';
      const ur = $('#userRole'); if (ur && role) ur.textContent = SB.lang && SB.lang.isFr() ? roleLabel(role) : (ROLES[role] || {}).label;
      buildNav(role);
      if (SB.state.view) render(); else updateLivePill();
    });
    if (document.getElementById('loginForm')) { initLogin(); return; }
    if (isDash) { bootDashboard(); }
  }
  SB.boot = boot;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

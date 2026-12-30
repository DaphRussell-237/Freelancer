/* ==========================================================================
   School Bus Tracker — student portal
   My Bus (live bus status + map + stops) · Notifications & preferences
   ========================================================================== */
(function () {
  'use strict';
  const SB = window.SB, $ = SB.$, esc = SB.esc, Store = SB.Store;
  SB.views = SB.views || {};

  function myStudent() {
    return Store.studentByEmail(SB.state.user.email) || Store.data.students.find((s) => s.user_id === SB.state.user.id) || Store.data.students[0];
  }
  function busInfo(student) {
    const route = Store.route(student.route_id);
    if (!route) return null;
    const stops = route.stops || [];
    const stop = stops.find((s) => s.id === student.stop_id) || stops[0] || { id: null, name: 'IUG Campus Gate', scheduled_time: '' };
    const trips = Store.todayTrips().filter((t) => t.route_id === route.id);
    const trip = trips.find((t) => t.status === 'started' || t.status === 'paused') || trips.find((t) => t.status === 'scheduled') || trips.find((t) => t.status === 'completed') || null;
    const bus = trip ? Store.bus(trip.bus_id) : Store.bus(student.bus_id);
    const driver = trip ? Store.driver(trip.driver_id) : null;
    return { route, stop, trip, bus, driver };
  }
  function etaToStop(trip, route, stopId) {
    const idx = route.stops.findIndex((s) => s.id === stopId);
    const stopPos = Math.max(0, idx) / Math.max(1, route.stops.length - 1);
    if (trip.progress >= stopPos) return 0;
    const total = SB.tripEta(trip);
    const frac = (stopPos - trip.progress) / Math.max(0.01, 1 - trip.progress);
    return Math.max(1, Math.round(total * frac));
  }
  function statusOf(info) {
    const { trip, stop, route } = info;
    if (!trip) return { tone: 'soft', text: SB.LT('No trip scheduled today','Aucun trajet prévu aujourd’hui'), icon: 'calendar-days' };
    if (trip.status === 'completed') return { tone: 'success', text: SB.LT('Bus arrived at IUG campus, Douala','Le bus est arrivé au campus IUG, Douala'), icon: 'graduation-cap' };
    if (trip.status === 'paused') return { tone: 'warning', text: SB.LT('Bus is paused on the route','Le bus est en pause sur le trajet'), icon: 'pause-circle' };
    if (trip.status === 'started') {
      const eta = etaToStop(trip, route, stop.id);
      if (eta === 0) return { tone: 'info', text: SB.LT('Bus passed ','Le bus a dépassé ') + stop.name + SB.LT(' — arriving at school in ~',' — arrivée à l’université dans ~') + SB.tripEta(trip) + ' min', icon: 'bus' };
      return { tone: 'info', text: SB.LT('Bus is ~','Le bus est à ~') + eta + SB.LT(' min from ',' min de ') + stop.name, icon: 'bus' };
    }
    return { tone: 'soft', text: SB.LT('Bus departs at ','Le bus part à ') + (stop.scheduled_time || '—') + SB.LT(' from ',' depuis ') + stop.name, icon: 'clock' };
  }
  SB.studentBusInfo = busInfo;
  const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtDur = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60; return h ? h + 'h ' + m + 'm' : m ? m + 'm ' + String(ss).padStart(2, '0') + 's' : ss + 's'; };
  const hhmmToDate = (hm, base) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || '')); if (!m) return null; const d = new Date(base); d.setHours(Number(m[1]), Number(m[2]), 0, 0); return d; };

  // Self-service booking windows: morning 06:00-07:40, evening 16:00-17:00 (both TO IUG).
  function journeyPill(w, active, now) {
    const dot = w.isOpen ? 'var(--success)' : 'var(--muted)';
    const hours = esc(w.start || '') + ' – ' + esc(w.end || '');
    let state;
    if (w.isOpen) state = '<strong style="color:var(--success)">' + SB.LT('Open now · closes in ','Ouvert · ferme dans ') + fmtDur(w.msToClose || 0) + '</strong>';
    else state = SB.LT('Closed · opens in ','Fermé · ouvre dans ') + fmtDur(w.msToOpen || 0);
    const badge = w.isOpen ? '<span class="badge badge-success">' + SB.LT('Open','Ouvert') + '</span>' : '<span class="badge badge-soft">' + SB.LT('Closed','Fermé') + '</span>';
    return '<button type="button" class="win-pill' + (active ? ' active' : '') + (w.isOpen ? ' open' : '') + '" data-book-tab="' + w.key + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
      '<span class="wp-top"><span class="wp-dot" style="background:' + dot + '"></span><span class="wp-title">' + (w.key === 'morning' ? SB.icon('sunrise') + ' ' + SB.LT('Morning','Matin') : SB.icon('sunset') + ' ' + SB.LT('Evening','Soir')) + '</span>' + badge + '</span>' +
      '<span class="wp-sub">' + esc(SB.LT('To IUG','Vers l’IUG')) + ' · ' + hours + ' · ' + state + '</span></button>';
  }
  function seatCardHtml(me, info) {
    const t = info.trip, now = Date.now();
    const grace = Number(Store.data.school.grace_period_minutes) || 3;
    const head = '<div class="card-head"><div><h2>' + SB.icon('armchair') + ' ' + SB.LT('Your seat','Votre place') + '</h2><div class="sub">' + SB.LT('Reserved → Occupied once you board · Available when not held','Réservée → Occupée une fois à bord · Disponible si non détenue') + '</div></div>';
    if (!t) return head + '<span class="badge badge-soft">' + SB.LT('No trip','Aucun trajet') + '</span></div><div class="card-body"><p class="small muted">' + SB.LT('No trip is scheduled today.','Aucun trajet n’est prévu aujourd’hui.') + '</p></div>';
    const st = Store.seatStats(t);
    const res = Store.data.reservations.filter((r) => r.trip_id === t.id && r.student_id === me.id).sort((a, b) => new Date(b.booked_at) - new Date(a.booked_at))[0] || null;
    const counts = '<div class="small muted" style="margin-top:12px">' + SB.LT('This bus:','Ce bus :') + ' <strong>' + st.reserved + '</strong> ' + SB.LT('reserved','réservées') + ' · <strong>' + st.occupied + '</strong> ' + SB.LT('occupied','occupées') + ' · <strong>' + st.available + '</strong> ' + SB.LT('available','disponibles') + '</div>';
    if (!res) {
      return head + '<span class="badge badge-soft">' + SB.LT('Not booked','Non réservée') + '</span></div><div class="card-body">' +
        '<div class="banner" style="background:var(--surface-3);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('armchair') + '</span><div class="grow"><strong>' + SB.LT('No seat is reserved for you on this trip.','Aucune place ne vous est réservée sur ce trajet.') + '</strong><div class="small muted">' + SB.LT('Book one yourself in “Book a seat” below, or ask the administrator — a reserved seat cannot be taken without a reservation.','Réservez-en une ci-dessous dans « Réserver une place », ou demandez à l’administrateur — une place réservée ne peut être prise sans réservation.') + '</div></div></div>' + counts + '</div>';
    }
    const badge = SB.statusBadge(res.status);
    let body = '';
    if (res.status === 'reserved' && res.grace_expires_at && new Date(res.grace_expires_at).getTime() > now) {
      body = '<div class="banner" style="background:var(--warning-soft);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('bus') + '</span><div class="grow"><strong>' + SB.LT('The bus has arrived — board within','Le bus est arrivé — embarquez dans') + ' ' + fmtLeft(new Date(res.grace_expires_at).getTime() - now) + '</strong><div class="small muted">' + SB.LT('If you do not board before the timer ends, the reservation expires and the seat becomes Available to another student.','Si vous n’embarquez pas avant la fin du compte à rebours, la réservation expire et la place devient disponible pour un autre étudiant.') + '</div></div></div>' +
        '<div style="margin-top:12px"><button class="btn btn-primary" data-board="' + res.id + '">' + SB.icon('circle-check') + SB.LT(' Board now — seat #',' Embarquer maintenant — place n° ') + res.seat_no + '</button></div>';
    } else if (res.status === 'reserved' && res.grace_started_at) {
      body = '<div class="banner" style="background:var(--warning-soft);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('hourglass') + '</span><div class="grow"><strong>' + SB.LT('Grace period elapsed — your reservation is expiring…','Délai de grâce écoulé — votre réservation expire…') + '</strong></div></div>';
    } else if (res.status === 'reserved') {
      body = '<div class="banner" style="background:var(--info-soft);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('armchair') + '</span><div class="grow"><strong>' + SB.LT('Seat #','Place n° ') + res.seat_no + SB.LT(' is reserved for you on ',' vous est réservée sur ') + esc(info.route.name) + '</strong><div class="small muted">' + SB.LT('When the driver records the bus arrival, you will have ','Quand le chauffeur enregistrera l’arrivée du bus, vous aurez ') + esc(grace) + SB.LT(' minutes to board. You can cancel this reservation any time before boarding.',' minutes pour embarquer. Vous pouvez annuler cette réservation à tout moment avant l’embarquement.') + '</div></div></div>' +
        '<div style="margin-top:12px"><button type="button" class="btn btn-outline" data-cancel-seat="' + res.id + '">' + SB.icon('x') + SB.LT(' Cancel my reservation',' Annuler ma réservation') + '</button></div>';
    } else if (res.status === 'occupied') {
      body = '<div class="banner" style="background:var(--success-soft);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('circle-check') + '</span><div class="grow"><strong>' + SB.LT('Seat #','Place n° ') + res.seat_no + SB.LT(' is Occupied — you are on board',' est occupée — vous êtes à bord') + '</strong></div></div>';
    } else if (res.status === 'expired') {
      body = '<div class="banner" style="background:var(--danger-soft);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('hourglass') + '</span><div class="grow"><strong>' + SB.LT('Reservation expired — seat #','Réservation expirée — place n° ') + res.seat_no + SB.LT(' is now Available',' est maintenant disponible') + '</strong><div class="small muted">' + SB.LT('You did not board within the grace period. Book an available seat again below, or ask the administrator.','Vous n’avez pas embarqué pendant le délai de grâce. Réservez une place disponible ci-dessous, ou demandez à l’administrateur.') + '</div></div></div>';
    } else {
      body = '<div class="banner" style="background:var(--surface-3);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('undo-2') + '</span><div class="grow"><strong>' + SB.LT('Reservation cancelled — seat #','Réservation annulée — place n° ') + res.seat_no + SB.LT(' is now Available',' est maintenant disponible') + '</strong><div class="small muted">' + SB.LT('You can book an available seat again in “Book a seat” below.','Vous pouvez réserver une place disponible ci-dessous dans « Réserver une place ».') + '</div></div></div>';
    }
    return head + badge + '</div><div class="card-body">' + body + counts + '</div>';
  }

  /* ==========================================================================
     MY BUS
     ========================================================================== */
  SB.views['my-bus'] = function (root) {
    const me = myStudent();
    const info = me ? busInfo(me) : null;
    if (!info) { root.innerHTML = '<div class="card"><div class="empty"><div class="big">' + SB.icon('bus') + '</div>' + SB.LT('No route to IUG is assigned to your account yet. Please ask the administrator to assign you a route — you cannot choose a bus or stop yourself.','Aucun trajet vers l’IUG n’est encore assigné à votre compte. Demandez à l’administrateur de vous assigner un trajet — vous ne pouvez pas choisir un bus ou un arrêt vous-même.') + '</div></div>'; return; }
    const route = info.route;

    root.innerHTML =
      '<div class="stack">' +
        '<div class="banner" style="border-color:color-mix(in srgb,var(--info) 35%,transparent);background:var(--info-soft)"><span class="b-ico">' + SB.icon('smile') + '</span><div class="grow"><strong>' + SB.LT('Hello,','Bonjour,') + ' ' + esc(me.full_name.split(' ')[0]) + '.</strong> ' + SB.LT('Live status for your IUG bus — updated automatically.','Statut en direct de votre bus IUG — mis à jour automatiquement.') + '</div><span class="badge badge-soft">' + SB.LT('simulated live data','données simulées en direct') + '</span></div>' +
        '<div class="grid grid-2-1" style="align-items:start">' +
          '<div class="stack">' +
            '<div class="card" id="stuCard"></div>' +
            '<div class="card" id="stuSeatCard"></div>' +
            '<div class="card" id="stuBookCard"></div>' +
            '<div class="card"><div class="card-head"><h2>' + SB.LT('Live route map','Carte du trajet en direct') + '</h2><span class="badge badge-soft" id="stuMapNote"></span></div><div class="card-body flush"><div id="stuMap"></div></div></div>' +
          '</div>' +
          '<div class="stack">' +
            '<div class="card"><div class="card-head"><h2>' + SB.LT('Today’s stops','Arrêts du jour') + '</h2><span class="muted small">' + esc(route.name) + '</span></div><div class="card-body"><ul class="timeline" id="stuTimeline"></ul></div></div>' +
            '<div class="card"><div class="card-head"><h2>' + SB.LT('Your details','Vos informations') + '</h2></div><div class="card-body"><div class="stack" style="gap:10px">' +
              '<div><div class="small muted">' + SB.LT('Student','Étudiant') + '</div><div style="font-weight:650">' + esc(me.full_name) + '</div><div class="small muted">' + esc([me.programme, me.study_level ? SB.LT('Level ','Niveau ') + me.study_level : null, me.admission_no].filter(Boolean).join(' \u00b7 ') || (me.grade != null ? SB.LT('Grade ','Niveau ') + me.grade : '')) + '</div></div>' +
              '<div><div class="small muted">' + SB.LT('Driver','Conducteur') + '</div><div style="font-weight:650">' + esc(info.driver ? info.driver.full_name : '—') + '</div>' + (info.driver && info.driver.phone ? '<div class="small muted">' + esc(info.driver.phone) + '</div>' : '') + '</div>' +
            '</div></div></div>' +
          '</div>' +
        '</div>' +
        '<p class="small muted">' + SB.LT('Notifications for stop arrival, bus approaching and delays are managed in','Les notifications d’arrivée à l’arrêt, d’approche du bus et de retards se gèrent dans') + ' <button class="link-btn" id="goNotif">' + SB.LT('Notifications','Notifications') + '</button>.</p>' +
      '</div>';

    const liveTrips = () => (info.trip && (info.trip.status === 'started' || info.trip.status === 'paused') ? [info.trip] : []);
    const map = new SB.MapView($('#stuMap'), {
      routes: [route], controls: false, height: '320px', getTrips: liveTrips,
      overlay: (trips) => '<span class="map-pill"><span class="sw" style="background:' + (trips.length ? 'var(--success)' : 'var(--muted)') + '"></span>' + (trips.length ? SB.LT('Bus on the road','Bus sur la route') : SB.LT('No bus moving yet','Aucun bus en circulation')) + '</span>'
    });

    function renderCard() {
      if (SB.state.view !== 'my-bus') return;
      const st = statusOf(info), t = info.trip;
      const toneBg = st.tone === 'soft' ? 'var(--surface-3)' : 'var(--' + st.tone + '-soft)';
      $('#stuCard').innerHTML =
        '<div class="card-head"><div><h2>' + esc(info.route.name) + '</h2><div class="sub">' + SB.LT(info.route.direction === 'to_school' ? 'To IUG (Douala) · morning & evening runs' : 'Afternoon run · From IUG (Douala)', info.route.direction === 'to_school' ? 'Vers l’IUG (Douala) · trajets matin & soir' : 'Trajet du soir · Depuis l’IUG (Douala)') + '</div></div>' + SB.statusBadge(t ? t.status : 'scheduled') + '</div>' +
        '<div class="card-body"><div class="banner" style="background:' + toneBg + ';border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon(st.icon) + '</span><div class="grow"><strong id="stuStatusText">' + esc(st.text) + '</strong></div></div>' +
        '<div class="grid grid-3" style="margin-top:14px;gap:10px">' +
          '<div><div class="small muted">' + SB.LT('Route','Trajet') + '</div><div style="font-weight:650">' + esc(info.route.name) + '</div></div>' +
          '<div><div class="small muted">' + SB.LT('Departs','Départ') + '</div><div style="font-weight:650">' + esc((((info.route.stops || [])[0]) || {}).name || '—') + '</div><div class="small muted">' + esc((((info.route.stops || [])[0]) || {}).scheduled_time || '—') + '</div></div>' +
          '<div><div class="small muted">' + SB.LT('Bus','Bus') + '</div><div style="font-weight:650">' + esc(info.bus ? info.bus.plate_no : '—') + '</div><div class="small muted">' + esc(info.driver ? SB.LT('Driver ','Conducteur ') + info.driver.full_name : '') + '</div></div>' +
        '</div>' +
        (t && (t.status === 'started' || t.status === 'paused') ? '<div style="margin-top:14px"><div class="small muted" style="display:flex;justify-content:space-between;margin-bottom:4px"><span>' + SB.LT('Trip progress','Progression du trajet') + '</span><span>' + Math.round(t.progress * 100) + '%</span></div><div class="progress"><i style="width:' + Math.round(t.progress * 100) + '%;background:' + info.route.color + '"></i></div></div>' : '') +
        '</div>';
    }

    function renderTimeline() {
      if (SB.state.view !== 'my-bus') return;
      const t = info.trip;
      $('#stuTimeline').innerHTML = info.route.stops.map((s, idx) => {
        const isMine = false;
        let cls = ''; let note = '';
        if (t && (t.status === 'started' || t.status === 'paused' || t.status === 'completed')) {
          const st = SB.stopStatus(t, idx);
          cls = st === 'passed' ? 'done' : st === 'current' ? 'current' : '';
          if (st === 'passed') note = SB.LT(' · passed',' · passé');
          if (st === 'current' && t.status === 'started') note = SB.LT(' · next',' · prochain');
        }
        return '<li class="' + cls + '"><div class="tt">' + esc(s.name) + '</div><div class="td">' + esc(s.scheduled_time || '') + note + '</div></li>';
      }).join('');
      $('#stuMapNote').textContent = info.route.name + ' · Douala';
    }

    function renderSeat() {
      if (SB.state.view !== 'my-bus') return;
      const el = $('#stuSeatCard'); if (!el) return;
      el.innerHTML = seatCardHtml(me, info);
      SB.bind(el, '[data-cancel-seat]', 'click', async (e, b) => {
        if (!(await SB.confirmDialog(SB.LT('Cancel reservation','Annuler la réservation'), SB.LT('Cancel your reserved seat? The seat becomes available for other students.','Annuler votre place réservée ? La place devient disponible pour d’autres étudiants.'), SB.LT('Cancel reservation','Annuler la réservation'), true))) return;
        const out = await Store.cancelReservationViaApi(b.dataset.cancelSeat);
        if (!out.ok) { SB.toast(out.error, 'warning'); return; }
        SB.toast(SB.LT('Reservation cancelled — your seat is now available','Réservation annulée — votre place est maintenant disponible'), 'success');
        refresh(); SB.refreshBadges();
      });
      SB.bind(el, '[data-board]', 'click', async () => {
        const out = await Store.boardReservationViaApi(el.querySelector('[data-board]').dataset.board);
        if (!out.ok) { SB.toast(out.error, 'warning'); refresh(); SB.refreshBadges(); return; }
        SB.toast(SB.LT('You are on board — seat #','Vous êtes à bord — place n° ') + out.reservation.seat_no + SB.LT(' is now Occupied',' est maintenant occupée'), 'success');
        refresh(); SB.refreshBadges();
      });
    }

    /* ---------------- Book a seat (morning 06:00-07:40 · evening 16:00-17:00, both to IUG) ---------------- */
    const bookState = { tab: null, tripFor: {}, picked: null, pickedTrip: null };

    // Students never choose a bus, route or stop: the only bookable trip is the NEXT upcoming bus on their own route.
    function nextOwnTrip(journey) {
      const routeId = journey === 'evening' ? Store.eveningRouteFor(me) : me.route_id;
      if (!routeId) return null;
      return Store.nextTripOnRoute(routeId, 'to_school');
    }
    function ownTripFor(journey) { return nextOwnTrip(journey); }
    function tripOptionLabel(t) {
      const r = Store.route(t.route_id), b = Store.bus(t.bus_id), st = Store.seatStats(t);
      const dep = (r.stops || [])[0] ? ((r.stops || [])[0].scheduled_time || '') : '';
      return r.name + ' · ' + (b ? b.plate_no : SB.LT('Bus','Bus')) + (dep ? SB.LT(' · from ',' · départ ') + dep : '') + ' · ' + st.available + SB.LT(' seat',' place') + (st.available === 1 ? '' : SB.LT('s','s')) + SB.LT(' available',' disponible' + (st.available === 1 ? '' : 's'));
    }

    function renderBook() {
      if (SB.state.view !== 'my-bus') return;
      const el = $('#stuBookCard'); if (!el) return;
      const now = Store.nowMs();
      const win = Store.bookingWindowNow(now);
      const journey = bookState.tab || win.open || (win.morning.msToOpen <= win.evening.msToOpen ? 'morning' : 'evening');
      const w = win[journey];
      const trip = ownTripFor(journey);
      const mine = Store.activeJourneyReservation(me.id, journey); // active reservation on ANY trip for this journey
      const mineHere = trip && mine && mine.trip_id === trip.id ? mine : null;
      const canPick = w.isOpen && !!trip && !mine && (trip.status === 'scheduled' || trip.status === 'started' || trip.status === 'paused');

      // keep the picked seat valid (it may have been taken or the trip/tab changed)
      const activeSeat = {};
      if (trip) Store.reservationsFor(trip.id).forEach((r) => { if (r.status === 'reserved' || r.status === 'occupied') activeSeat[r.seat_no] = r; });
      if (bookState.pickedTrip !== (trip ? trip.id : null)) { bookState.picked = null; bookState.pickedTrip = trip ? trip.id : null; }
      if (bookState.picked != null && (!canPick || activeSeat[bookState.picked])) { bookState.picked = null; }
      const picked = canPick ? bookState.picked : null;

      let headRight = w.isOpen ? '<span class="badge badge-success">' + SB.LT('Booking open','Réservation ouverte') + '</span>' : '<span class="badge badge-soft">' + SB.LT('Booking closed','Réservation fermée') + '</span>';
      let tripHtml = '';
      if (trip) {
        const tr = Store.route(trip.route_id), tb = Store.bus(trip.bus_id);
        tripHtml = '<div class="banner" style="background:var(--surface-3);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('bus') + '</span><div class="grow"><strong>' + esc(SB.LT('Next bus to IUG','Prochain bus vers l’IUG')) + ' — ' + esc(tr ? tr.name : '') + '</strong><div class="small muted">' + esc(tb ? tb.plate_no : SB.LT('Bus','Bus')) + ' · ' + esc(trip.status) + ' · ' + esc(trip.service_date || '') + SB.LT(' — this is the bus assigned to your route. You cannot choose another bus, route or stop.',' — c’est le bus assigné à votre trajet. Vous ne pouvez pas choisir un autre bus, trajet ou arrêt.') + '</div></div></div>';
      } else {
        tripHtml = '<div class="small muted">' + (journey === 'morning' ? SB.LT('No upcoming morning bus is scheduled on your route (','Aucun bus du matin n’est prévu sur votre trajet (') + esc(route.name) + SB.LT(') yet.',') pour le moment.') : SB.LT('No upcoming evening bus is scheduled on your evening route to IUG yet.','Aucun bus du soir vers l’IUG n’est prévu sur votre trajet du soir pour le moment.')) + '</div>';
      }

      let seatsHtml = '';
      let stateHtml = '';
      if (trip) {
        const r = Store.route(trip.route_id), b = Store.bus(trip.bus_id), st = Store.seatStats(trip);
        let seats = '';
        for (let n = 1; n <= st.capacity; n++) {
          const sr = activeSeat[n], stu = sr ? Store.student(sr.student_id) : null;
          const label = sr ? SB.LT(sr.status === 'reserved' ? 'Reserved' : 'Occupied', sr.status === 'reserved' ? 'Réservée' : 'Occupée') : SB.LT('Available','Disponible');
          const isMine = !!(sr && sr.student_id === me.id);
          const tip = SB.LT('Seat','Place') + ' ' + n + ' · ' + label + (sr ? ' · ' + (stu ? stu.full_name : '') + (isMine ? SB.LT(' (you)',' (vous)') : '') : SB.LT(' · tap to select',' · touchez pour sélectionner'));
          if (!sr && canPick) seats += '<button type="button" class="seat available selectable' + (picked === n ? ' picked' : '') + '" data-seat="' + n + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '" aria-pressed="' + (picked === n ? 'true' : 'false') + '"><span class="n">' + n + '</span><span class="st">' + (picked === n ? SB.LT('Picked','Sélectionnée') : SB.LT('Free','Libre')) + '</span></button>';
          else seats += '<div class="seat ' + (sr ? sr.status : 'available') + (isMine ? ' mine' : '') + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"><span class="n">' + n + '</span><span class="st">' + (sr ? (sr.status === 'reserved' ? (isMine ? SB.LT('Yours','La vôtre') : SB.LT('Rsvd','Rés.')) : SB.LT('Occ','Occ.')) : SB.LT('Free','Libre')) + '</span></div>';
        }
        seatsHtml = '<div class="book-head"><div><div style="font-weight:650">' + esc(r.name) + '</div><div class="small muted">' + esc(b ? b.plate_no : '') + ' · ' + esc(SB.LT('To IUG (Douala)','Vers l’IUG (Douala)')) + ' · ' + st.capacity + SB.LT(' seats',' places') + '</div></div><div class="chip-row"><span class="badge badge-info">' + SB.LT('Reserved','Réservée') + '</span><span class="badge badge-success">' + SB.LT('Occupied','Occupée') + '</span><span class="badge badge-soft">' + SB.LT('Available','Disponible') + '</span>' + (picked ? '<span class="badge badge-warning">' + SB.LT('Selected #','Sélectionnée n° ') + picked + '</span>' : '') + '</div></div>' +
          '<div class="seat-grid" id="stuSeats">' + seats + '</div>' +
          '<div class="small muted" style="margin-top:10px">' + st.reserved + SB.LT(' reserved',' réservées') + ' · ' + st.occupied + SB.LT(' occupied',' occupées') + ' · <strong>' + st.available + SB.LT(' available',' disponibles') + '</strong> · ' + SB.LT('Confirmed reservations are protected and cannot be taken by other students.','Les réservations confirmées sont protégées et ne peuvent être prises par d’autres étudiants.') + '</div>';

        const closedBanner = () => '<div class="banner" style="background:var(--warning-soft);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('clock') + '</span><div class="grow"><strong>' + SB.LT(journey === 'morning' ? 'Morning booking is closed — it runs 06:00–07:40' : 'Evening booking is closed — it runs 16:00–17:00', journey === 'morning' ? 'La réservation du matin est fermée — elle est ouverte de 06h00 à 07h40' : 'La réservation du soir est fermée — elle est ouverte de 16h00 à 17h00') + '</strong><div class="small muted">' + esc(w.start || '') + ' – ' + esc(w.end || '') + ' · ' + SB.LT('Opens in ','Ouvre dans ') + fmtDur(w.msToOpen || 0) + SB.LT('. The bus reaches your route at the same time booking opens.',' Le bus arrive sur votre trajet dès l’ouverture de la réservation.') + '</div></div></div>';
        if (mineHere) {
          stateHtml = (!w.isOpen ? closedBanner() + '<div style="margin-top:10px"></div>' : '') +
            '<div class="banner" style="background:var(--' + (mineHere.status === 'occupied' ? 'success' : 'info') + '-soft);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('lock') + '</span><div class="grow"><strong>' + SB.LT('Seat #','Place n° ') + mineHere.seat_no + SB.LT(' is confirmed for you — ',' vous est confirmée — ') + esc(mineHere.status) + SB.LT(' · protected',' · protégée') + '</strong><div class="small muted">' + SB.LT('Only you can use this seat. It cannot be taken by another student; board when the driver records arrival at ','Seul vous pouvez utiliser cette place. Elle ne peut être prise par un autre étudiant ; embarquez quand le chauffeur enregistrera l’arrivée à ') + esc((r.stops.find((x) => x.id === mineHere.stop_id) || {}).name || SB.LT('your stop','votre arrêt')) + '.</div></div>' + SB.statusBadge(mineHere.status) + '</div>';
        } else if (mine) {
          const mt = Store.trip(mine.trip_id), mr = mt ? Store.route(mt.route_id) : null;
          stateHtml = (!w.isOpen ? closedBanner() + '<div style="margin-top:10px"></div>' : '') +
            '<div class="banner" style="background:var(--info-soft);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('lock') + '</span><div class="grow"><strong>' + SB.LT('You already hold seat #','Vous détenez déjà la place n° ') + mine.seat_no + SB.LT(' on ',' sur ') + esc(mr ? mr.name : SB.LT('another bus','un autre bus')) + SB.LT(' for the ',' pour le trajet du ') + esc(SB.LT(journey, journey === 'morning' ? 'matin' : 'soir')) + '.</strong><div class="small muted">' + SB.LT('One seat per journey — it is confirmed and protected.','Une place par trajet — elle est confirmée et protégée.') + '</div></div><button type="button" class="btn btn-sm btn-outline" data-jump-trip="' + mine.trip_id + '">' + SB.LT('View that bus','Voir ce bus') + '</button></div>';
        } else if (!w.isOpen) {
          stateHtml = closedBanner();
        } else if (picked) {
          stateHtml = '<div class="book-cta"><div class="grow"><strong>' + SB.LT('Seat #','Place n° ') + picked + SB.LT(' selected on ',' sélectionnée sur ') + esc(r.name) + '</strong><div class="small muted">' + SB.LT('Confirm to lock this seat — it becomes Reserved and protected for you.','Confirmez pour verrouiller cette place — elle devient réservée et protégée pour vous.') + '</div></div><button type="button" class="btn btn-primary" id="stuConfirmSeat">' + SB.icon('circle-check') + SB.LT(' Confirm seat #',' Confirmer la place n° ') + picked + '</button></div>';
        } else {
          stateHtml = '<div class="banner" style="background:var(--surface-3);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('mouse-pointer-click') + '</span><div class="grow"><strong>' + SB.LT('Tap an available seat above, then confirm.','Touchez une place disponible ci-dessus, puis confirmez.') + '</strong><div class="small muted">' + (st.available > 0 ? st.available + SB.LT(' seat',' place') + (st.available === 1 ? '' : SB.LT('s','s')) + SB.LT(' available on this bus.',' disponible' + (st.available === 1 ? '' : 's') + ' sur ce bus.') : SB.LT('This bus is full — please wait for the next bus on your route.','Ce bus est complet — veuillez attendre le prochain bus sur votre trajet.')) + '</div></div></div>';
        }
      } else {
        stateHtml = '<div class="banner" style="background:var(--surface-3);border-color:transparent;padding:11px 13px"><span class="b-ico">' + SB.icon('calendar-days') + '</span><div class="grow"><strong>' + SB.LT('No ','Aucun bus') + SB.LT(journey, journey === 'morning' ? ' du matin' : ' du soir') + SB.LT(' bus is scheduled today.',' n’est prévu aujourd’hui.') + '</strong></div></div>';
      }

      const hint = SB.LT('Booking opens at 06:00–07:40 for the morning run and 16:00–17:00 for the evening run — both to IUG, and the bus reaches your route at the same time booking opens. You can only book the next upcoming bus on your own route; the bus and boarding stop are assigned for you. Seats are first come, first served, your confirmed reservation is protected, and you can cancel your own reserved seat at any time before boarding.','La réservation est ouverte de 06h00 à 07h40 pour le trajet du matin et de 16h00 à 17h00 pour celui du soir — tous deux vers l’IUG, et le bus arrive sur votre trajet dès l’ouverture. Vous ne pouvez réserver que le prochain bus à venir sur votre propre trajet ; le bus et l’arrêt d’embarquement sont assignés pour vous. Les places sont au premier arrivé, votre réservation confirmée est protégée, et vous pouvez annuler votre place réservée à tout moment avant l’embarquement.');

      el.innerHTML =
        '<div class="card-head"><div><h2>' + SB.icon('ticket') + ' ' + SB.LT('Book a seat','Réserver une place') + '</h2><div class="sub">' + SB.LT('Next bus on your route to IUG · Morning 06:00–07:40 · Evening 16:00–17:00','Prochain bus sur votre trajet vers l’IUG · Matin 06h00–07h40 · Soir 16h00–17h00') + '</div></div>' + headRight + '</div>' +
        '<div class="card-body"><div class="win-row">' + journeyPill(win.morning, journey === 'morning', now) + journeyPill(win.evening, journey === 'evening', now) + '</div>' +
        '<div style="margin-top:14px">' + tripHtml + '</div>' +
        (seatsHtml ? '<div style="margin-top:14px">' + seatsHtml + '</div>' : '') +
        '<div style="margin-top:14px">' + stateHtml + '</div>' +
        '<p class="small muted" style="margin-top:10px">' + hint + '</p></div>';

      // --- events ---
      SB.bind(el, '[data-book-tab]', 'click', (e, b) => { bookState.tab = b.dataset.bookTab; bookState.picked = null; bookState.pickedTrip = null; renderBook(); });
      SB.bind(el, '[data-seat]', 'click', (e, b) => { const n = Number(b.dataset.seat); bookState.picked = bookState.picked === n ? null : n; bookState.pickedTrip = trip.id; renderBook(); });
      SB.bind(el, '[data-jump-trip]', 'click', () => { bookState.picked = null; bookState.pickedTrip = null; renderBook(); });
      const cbtn = $('#stuConfirmSeat', el);
      if (cbtn) cbtn.addEventListener('click', async () => {
        if (picked == null) return;
        if (!w.isOpen) { SB.toast(SB.LT(journey === 'morning' ? 'Morning booking is open 06:00-07:40' : 'Evening booking is open 16:00-17:00', journey === 'morning' ? 'La réservation du matin est ouverte de 06h00 à 07h40' : 'La réservation du soir est ouverte de 16h00 à 17h00'), 'warning'); renderBook(); return; }
        const out = await Store.bookSeatViaApi(trip.id, me.id, picked);
        if (!out.ok) { SB.toast(out.error, 'warning'); if (out.code) { bookState.picked = null; } renderBook(); return; }
        const rsv = out.reservation;
        bookState.picked = null;
        SB.toast(SB.LT('Seat #','Place n° ') + rsv.seat_no + SB.LT(' confirmed for the ',' confirmée pour le trajet du ') + SB.LT(journey, journey === 'morning' ? 'matin' : 'soir') + SB.LT(' journey — your reservation is protected',' — votre réservation est protégée'), 'success');
        refresh(); SB.refreshBadges();
      });
    }

    function refresh() { renderCard(); renderSeat(); renderBook(); renderTimeline(); map.update(); }
    refresh();

    $('#goNotif').addEventListener('click', () => SB.go('notifications'));
    SB.onTick = refresh;
  };

  /* ==========================================================================
     NOTIFICATIONS & PREFERENCES
     ========================================================================== */
  SB.views.notifications = function (root) {
    const d = Store.data, prefs = d.preferences || (d.preferences = { stopArrival: true, busApproaching: true, delay: true, sms: false, email: true });
    root.innerHTML = '<div class="grid grid-2-1" style="align-items:start">' +
      '<div class="card"><div class="card-head"><div><h2>' + SB.LT('Your notifications','Vos notifications') + '</h2><div class="sub">' + SB.LT('Arrival, approach and safety updates about your school bus','Mises à jour d’arrivée, d’approche et de sécurité concernant votre bus') + '</div></div><button class="btn btn-sm btn-outline" id="readAll">' + SB.LT('Mark all read','Tout marquer comme lu') + '</button></div><div class="card-body flush"><ul class="list-plain" id="notifList"></ul></div></div>' +
      '<div class="card"><div class="card-head"><h2>' + SB.LT('Notification preferences','Préférences de notification') + '</h2></div><div class="card-body" style="padding-top:6px">' +
      [
        ['stopArrival', SB.LT('Stop arrival','Arrivée à l’arrêt'), SB.LT('When the bus reaches your stop','Quand le bus atteint votre arrêt'), 'map-pin'],
        ['busApproaching', SB.LT('Bus approaching','Bus qui approche'), SB.LT('A few minutes before it reaches your stop','Quelques minutes avant qu’il n’atteigne votre arrêt'), 'bus'],
        ['delay', SB.LT('Delays & disruptions','Retards et perturbations'), SB.LT('Traffic delays and route changes','Retards de circulation et changements de trajet'), 'timer'],
        ['sms', SB.LT('SMS channel','Canal SMS'), SB.LT('Also send urgent alerts by SMS','Envoyer aussi les alertes urgentes par SMS'), 'smartphone'],
        ['email', SB.LT('Email channel','Canal e-mail'), SB.LT('Receive a daily summary by email','Recevoir un résumé quotidien par e-mail'), 'mail']
      ].map(([key, title, sub, ico]) => '<div class="roll-item" style="padding:11px 0;border-color:var(--border)"><span class="ico-bubble" style="width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:var(--surface-3)">' + SB.icon(ico) + '</span><div class="grow"><div style="font-weight:600;font-size:.87rem">' + title + '</div><div class="small muted">' + sub + '</div></div><label class="switch"><input type="checkbox" data-pref="' + key + '"' + (prefs[key] ? ' checked' : '') + ' aria-label="' + esc(title) + '"><span></span></label></div>').join('') +
      '</div><div class="card-foot"><span class="small muted">' + SB.LT('Preferences save instantly.','Les préférences sont enregistrées instantanément.') + '</span></div></div></div>';

    function render() {
      const list = d.notifications.filter((n) => n.audience === 'STU' || n.audience === 'all');
      $('#notifList').innerHTML = list.length ? list.map((n) => '<li data-nid="' + n.id + '"><span class="ico-bubble">' + (n.audience === 'STU' ? SB.icon('bus') : SB.icon('megaphone')) + '</span><div class="grow"><div class="t">' + esc(n.title) + (n.read ? '' : ' <span class="badge badge-soft">' + SB.LT('New','Nouveau') + '</span>') + '</div><div class="d">' + esc(n.body) + '</div><div class="small muted" style="margin-top:2px">' + SB.relTime(n.at) + '</div></div></li>').join('') : '<li><div class="empty"><div class="big">' + SB.icon('bell') + '</div>' + SB.LT('No notifications yet.','Aucune notification pour le moment.') + '</div></li>';
      SB.bind($('#notifList', root), 'li[data-nid]', 'click', (e, li) => {
        const n = list.find((x) => x.id === li.dataset.nid);
        if (n && !n.read) { n.read = true; Store.save(); render(); SB.refreshBadges(); }
      });
    }
    render();
    $('#readAll').addEventListener('click', () => { d.notifications.forEach((n) => { if (n.audience === 'STU' || n.audience === 'all') n.read = true; }); Store.save(); render(); SB.refreshBadges(); SB.toast(SB.LT('All notifications marked as read','Toutes les notifications marquées comme lues'), 'success'); });
    SB.bind(root, '[data-pref]', 'change', (e, el) => { prefs[el.dataset.pref] = el.checked; Store.save(); SB.toast(SB.LT('Preferences saved','Préférences enregistrées'), 'success'); });
  };
})();

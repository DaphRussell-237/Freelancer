/* ==========================================================================
   School Bus Tracker — driver workspace
   My Trip: live run controls, stop arrivals (grace period start),
   seat boarding (Reserved → Occupied), stop timeline, incident reporting.
   ========================================================================== */
(function () {
  'use strict';
  const SB = window.SB, $ = SB.$, esc = SB.esc, Store = SB.Store;
  SB.views = SB.views || {};

  function myDriver() {
    return Store.data.drivers.find((d) => d.user_email === SB.state.user.email) || Store.data.drivers[0];
  }
  function myTrip() {
    const dr = myDriver();
    return Store.todayTrips().find((t) => t.driver_id === dr.id) || null;
  }
  const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ==========================================================================
     MY TRIP
     ========================================================================== */
  SB.views['my-trip'] = function (root) {
    const trip = myTrip();
    if (!trip) {
      root.innerHTML = '<div class="card"><div class="empty"><div class="big">' + SB.icon('bus') + '</div>' + SB.LT('No trip is assigned to you today.', 'Aucun trajet ne vous est assigné aujourd’hui.') + '<div class="small" style="margin-top:6px">' + SB.LT('Contact your administrator if this looks wrong.', 'Contactez votre administrateur si cela semble incorrect.') + '</div></div></div>';
      return;
    }
    const route = Store.route(trip.route_id), bus = Store.bus(trip.bus_id);
    const drv = myDriver();
    const graceMin = () => Number(Store.data.school.grace_period_minutes) || 3;
    // default boarding stop: active grace → reserved → first stop
    let boardStopId = (() => {
      const res = Store.reservationsFor(trip.id).filter((r) => r.status === 'reserved');
      const now = Date.now();
      const inGrace = res.find((r) => r.grace_expires_at && new Date(r.grace_expires_at).getTime() > now);
      const fb = (route.stops || [])[0]; return ((inGrace || res[0] || fb || {}).stop_id) || (fb ? fb.id : null);
    })();

    root.innerHTML =
      '<div class="stack">' +
        '<div class="hero-trip" id="drvHero"></div>' +
        '<div class="grid grid-2-1" style="align-items:start">' +
          '<div class="card"><div class="card-head"><h2>' + SB.LT('Your route', 'Votre itinéraire') + '</h2><span class="badge badge-soft">' + SB.LT('simulated GPS', 'GPS simulé') + '</span></div><div class="card-body flush"><div id="drvMap"></div></div></div>' +
          '<div class="stack">' +
            '<div class="card"><div class="card-head"><h2>' + SB.LT('Quick actions', 'Actions rapides') + '</h2></div><div class="card-body"><div class="big-action">' +
              '<button type="button" id="qaSos"><span class="em">' + SB.icon('siren') + '</span>' + SB.LT('Report Incident', 'Signaler un incident') + '</button>' +
            '</div></div></div>' +
            '<div class="card"><div class="card-head"><div><h2>' + SB.LT('Boarding', 'Embarquement') + '</h2><div class="sub">' + SB.LT('Only students holding a Reserved seat inside the grace window can board', 'Seuls les étudiants ayant un siège réservé pendant le délai de grâce peuvent embarquer') + '</div></div><select id="drvStopSel" aria-label="' + SB.LT('Stop', 'Arrêt') + '" style="max-width:170px"></select></div><div class="card-body" id="drvBoard"></div></div>' +
            '<div class="card"><div class="card-head"><h2>' + SB.LT('Stop timeline', 'Chronologie des arrêts') + '</h2><span class="badge badge-soft" id="drvEta"></span></div><div class="card-body"><ul class="timeline" id="drvTimeline"></ul><p class="small muted" style="margin-top:10px">' + SB.LT('Record the arrival when the bus reaches a stop — the', 'Enregistrez l’arrivée lorsque le bus atteint un arrêt — le') + ' ' + esc(graceMin()) + ' ' + SB.LT('-minute grace period starts for that stop’s reservations.', 'minutes de délai de grâce commencent pour les réservations de cet arrêt.') + '</p></div></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    const map = new SB.MapView($('#drvMap'), { routes: [route], controls: false, height: '300px', getTrips: () => (trip.status === 'started' || trip.status === 'paused' ? [trip] : []) });

    const stopSel = $('#drvStopSel');
    stopSel.innerHTML = route.stops.map((s) => '<option value="' + s.id + '">' + esc(s.name) + '</option>').join('');
    stopSel.value = boardStopId;
    stopSel.addEventListener('change', () => { boardStopId = stopSel.value; renderBoard(); });

    function statusLabel() {
      return trip.status === 'started' ? SB.LT('Trip in progress', 'Trajet en cours') : trip.status === 'paused' ? SB.LT('Trip paused', 'Trajet en pause') : trip.status === 'completed' ? SB.LT('Trip completed', 'Trajet terminé') : trip.status === 'cancelled' ? SB.LT('Trip cancelled', 'Trajet annulé') : SB.LT('Trip scheduled — ready when you are', 'Trajet prévu — prêt quand vous l’êtes');
    }
    function statsHtml() {
      const st = Store.seatStats(trip);
      return '<span>' + SB.icon('timer') + ' ' + SB.LT('ETA', 'Arrivée estimée') + ' ' + (trip.status === 'completed' || trip.status === 'cancelled' ? '—' : SB.tripEta(trip) + ' min') + '</span>' +
        '<span>' + SB.icon('map-pin') + ' ' + Math.round(trip.progress * 100) + '% ' + SB.LT('complete', 'terminé') + '</span>' +
        '<span>' + SB.icon('armchair') + ' ' + st.occupied + ' ' + SB.LT('occupied', 'occupés') + ' · ' + st.reserved + ' ' + SB.LT('reserved', 'réservés') + ' · ' + st.available + ' ' + SB.LT('available', 'libres') + '</span>' +
        '<span>' + SB.icon('signal') + ' ' + esc(statusLabel()) + '</span>';
    }

    function renderHero() {
      let actions = '';
      if (trip.status === 'scheduled') actions = '<button class="btn" id="hStart">' + SB.icon('play') + ' ' + SB.LT('Start trip', 'Démarrer le trajet') + '</button>';
      else if (trip.status === 'started') actions = '<button class="btn ghost" id="hPause">' + SB.icon('pause') + ' ' + SB.LT('Pause', 'Mettre en pause') + '</button><button class="btn" id="hEnd">' + SB.icon('flag') + ' ' + SB.LT('End trip', 'Terminer le trajet') + '</button>';
      else if (trip.status === 'paused') actions = '<button class="btn" id="hResume">' + SB.icon('play') + ' ' + SB.LT('Resume trip', 'Reprendre le trajet') + '</button><button class="btn ghost" id="hEnd">' + SB.icon('flag') + ' ' + SB.LT('End trip', 'Terminer le trajet') + '</button>';
      $('#drvHero').innerHTML =
        '<div class="eyebrow">' + esc(route.direction === 'to_school' ? SB.LT('Morning run · To IUG (Douala)', 'Trajet du matin · Vers l’IUG (Douala)') : SB.LT('Afternoon run · From IUG (Douala)', 'Trajet de l’après-midi · Depuis l’IUG (Douala)')) + ' · ' + esc(SB.fmtDate(trip.service_date)) + '</div>' +
        '<h2>' + esc(route.name) + '</h2>' +
        '<p>' + esc(bus.plate_no) + ' · ' + esc(bus.model || '') + ' · ' + SB.LT('Driver', 'Chauffeur') + ' ' + esc(drv.full_name) + '</p>' +
        '<div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:14px;font-size:.86rem" id="drvHeroStats">' + statsHtml() + '</div>' +
        '<div class="progress" style="margin-top:12px;background:rgba(255,255,255,.22)"><i style="width:' + Math.round(trip.progress * 100) + '%;background:#fff"></i></div>' +
        (actions ? '<div class="hero-actions">' + actions + '</div>' : '');
      const on = (id, fn) => { const el = $('#' + id); if (el) el.addEventListener('click', fn); };
      const tripControl = async (action, localFn, okMsg, tone) => { const r = await Store.saveEntity('trips.php', action, { id: trip.id }); if (r.ok === false) { SB.toast(r.error, 'warning'); return; } if (r.local) { localFn(); Store.save(); } else { await Store.refreshApiData(); const fresh = Store.trip(trip.id); if (fresh) Object.assign(trip, fresh); } SB.toast(okMsg, tone || 'success'); renderAll(); SB.updateLivePill(); };
      on('hStart', () => tripControl('start', () => { trip.status = 'started'; trip.started_at = new Date().toISOString(); trip.progress = Math.max(0.02, trip.progress || 0.02); trip.nextStopIdx = 1; trip.speed = 26; Store.log('TRIP_STARTED', 'trip', route.name + ' · ' + bus.plate_no); }, SB.LT('Trip started. Drive safely!', 'Trajet démarré. Conduisez prudemment !')));
      on('hPause', () => tripControl('pause', () => { trip.status = 'paused'; Store.log('TRIP_PAUSED', 'trip', route.name); }, SB.LT('Trip paused', 'Trajet en pause'), 'warning'));
      on('hResume', () => tripControl('resume', () => { trip.status = 'started'; Store.log('TRIP_RESUMED', 'trip', route.name); }, SB.LT('Trip resumed', 'Trajet repris')));
      on('hEnd', async () => { if (await SB.confirmDialog(SB.LT('End trip', 'Terminer le trajet'), SB.LT('Mark this trip as completed? Reserved seats that were never boarded expire and become available.', 'Marquer ce trajet comme terminé ? Les sièges réservés jamais occupés expireront et redeviendront disponibles.'), SB.LT('End trip', 'Terminer le trajet'))) { tripControl('end', () => { trip.status = 'completed'; trip.ended_at = new Date().toISOString(); trip.progress = 1; trip.speed = 0; Store.expireReservations(); Store.log('TRIP_ENDED', 'trip', route.name); }, SB.LT('Trip completed', 'Trajet terminé')); } });
    }

    function renderTimeline() {
      const arrivals = trip.stop_arrivals || {};
      const now = Date.now();
      const tl = $('#drvTimeline'); if (!tl) return;
      tl.innerHTML = route.stops.map((s, i) => {
        const st = SB.stopStatus(trip, i);
        const arr = arrivals[s.id];
        const resCount = Store.reservationsFor(trip.id).filter((r) => r.stop_id === s.id && r.status === 'reserved').length;
        let badge = '';
        if (arr && arr.arrived_at) {
          const left = arr.grace_ends_at ? new Date(arr.grace_ends_at).getTime() - now : 0;
          badge = ' <span class="badge badge-success">' + SB.LT('Arrived', 'Arrivé') + ' ' + SB.fmtTime(arr.arrived_at) + '</span>' + (left > 0 ? ' <span class="badge badge-warning">' + SB.LT('Grace', 'Délai') + ' ' + fmtLeft(left) + '</span>' : '');
        }
        const canArrive = (trip.status === 'started' || trip.status === 'paused') && !(arr && arr.arrived_at);
        return '<li class="' + (st === 'passed' ? 'done' : st === 'current' ? 'current' : '') + '">' +
          '<div class="tt">' + esc(s.name) + (st === 'current' ? ' <span class="badge badge-soft">' + SB.LT('Next', 'Prochain') + '</span>' : '') + badge + '</div>' +
          '<div class="td">' + esc(s.scheduled_time || '') + (st === 'passed' ? ' · ' + SB.LT('passed', 'passé') : '') + (resCount ? ' · ' + resCount + ' ' + SB.LT('reserved seat', 'siège réservé') + (resCount > 1 ? 's' : '') : '') + '</div>' +
          (canArrive ? '<div style="margin-top:6px"><button class="btn btn-sm btn-outline" data-arrive="' + s.id + '">' + SB.icon('map-pin') + ' ' + SB.LT('Record arrival', 'Enregistrer l’arrivée') + '</button></div>' : '') +
          '</li>';
      }).join('');
      SB.bind(tl, '[data-arrive]', 'click', async (e, b) => {
        const sid = b.dataset.arrive, stop = route.stops.find((x) => x.id === sid);
        let out;
        if (Store.apiOn()) {
          const before = Store.reservationsFor(trip.id).filter((r) => r.stop_id === sid && r.status === 'reserved' && !r.grace_started_at).length;
          const r = await Store.saveEntity('tracking.php', 'stop_arrival', { trip_id: trip.id, stop_id: sid });
          if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
          if (r.local) out = Store.recordStopArrival(trip.id, sid);
          else { await Store.refreshApiData(); const fresh = Store.trip(trip.id); if (fresh) Object.assign(trip, fresh); out = { ok: true, count: before }; }
        } else out = Store.recordStopArrival(trip.id, sid);
        if (!out.ok) { SB.toast(out.error, 'warning'); return; }
        boardStopId = sid; stopSel.value = sid;
        SB.toast(SB.LT('Arrival at', 'Arrivée à') + ' ' + (stop ? stop.name : SB.LT('stop', 'arrêt')) + ' ' + SB.LT('recorded', 'enregistrée') + (out.count ? ' — ' + SB.LT('grace period', 'délai de grâce') + ' (' + graceMin() + ' min) ' + SB.LT('started for', 'commencé pour') + ' ' + out.count + ' ' + SB.LT('reservation', 'réservation') + (out.count > 1 ? 's' : '') : ' — ' + SB.LT('no reserved seats at this stop', 'aucun siège réservé à cet arrêt')), out.count ? 'success' : 'warning');
        refresh();
      });
    }

    function renderBoard() {
      const el = $('#drvBoard'); if (!el) return;
      const stop = (route.stops || []).find((x) => x.id === boardStopId) || (route.stops || [])[0];
      if (!stop) { el.innerHTML = '<div class="empty" style="padding:18px">' + SB.LT('This route has no stops yet.', 'Ce trajet n’a pas encore d’arrêt.') + '</div>'; return; }
      const now = Date.now();
      const all = Store.data.reservations.filter((r) => r.trip_id === trip.id && r.student_id);
      const resFor = (studentId) => all.filter((r) => r.student_id === studentId).sort((a, b) => new Date(b.booked_at) - new Date(a.booked_at))[0] || null;
      const students = SB.routeStudents(route.id).filter((s) => s.stop_id === stop.id);
      if (!students.length) { el.innerHTML = '<div class="empty" style="padding:18px">' + SB.LT('No students are assigned to', 'Aucun étudiant n’est assigné à') + ' ' + esc(stop.name) + '.</div>'; return; }
      el.innerHTML = '<div class="mini-list">' + students.map((s) => {
        const r = resFor(s.id);
        const av = '<span class="avatar" style="width:30px;height:30px;font-size:.7rem;background:var(--primary-soft);color:var(--primary)">' + esc(s.full_name.split(' ').map((x) => x[0]).slice(0, 2).join('')) + '</span>';
        if (!r) {
          return '<div class="mini-item" style="padding:9px 4px">' + av + '<div class="grow"><div class="title" style="font-size:.84rem">' + esc(s.full_name) + '</div><div class="sub">' + SB.LT('No reservation — cannot board a reserved seat', 'Aucune réservation — ne peut pas embarquer sur un siège réservé') + '</div></div><button class="btn btn-sm btn-outline" disabled title="' + SB.LT('This student has no seat reservation for this trip. Ask the administrator to book a seat.', 'Cet étudiant n’a aucune réservation de siège pour ce trajet. Demandez à l’administrateur de réserver un siège.') + '">' + SB.LT('Board', 'Embarquer') + '</button></div>';
        }
        if (r.status === 'occupied') {
          return '<div class="mini-item" style="padding:9px 4px">' + av + '<div class="grow"><div class="title" style="font-size:.84rem">' + esc(s.full_name) + '</div><div class="sub">' + SB.LT('Seat', 'Siège') + ' #' + r.seat_no + ' · ' + SB.LT('boarded', 'embarqué') + ' ' + SB.fmtTime(r.boarded_at) + '</div></div><span class="badge badge-success">' + SB.LT('Occupied', 'Occupé') + '</span></div>';
        }
        if (r.status === 'expired' || r.status === 'cancelled') {
          return '<div class="mini-item" style="padding:9px 4px">' + av + '<div class="grow"><div class="title" style="font-size:.84rem">' + esc(s.full_name) + '</div><div class="sub">' + SB.LT('Seat', 'Siège') + ' #' + r.seat_no + ' · ' + esc(r.status) + ' — ' + SB.LT('seat is available, rebook via admin', 'siège libre, réserver via l’admin') + '</div></div><span class="badge badge-danger">' + esc(r.status === 'expired' ? SB.LT('Expired', 'Expiré') : SB.LT('Cancelled', 'Annulé')) + '</span></div>';
        }
        // reserved
        if (r.grace_expires_at && new Date(r.grace_expires_at).getTime() > now) {
          return '<div class="mini-item" style="padding:9px 4px">' + av + '<div class="grow"><div class="title" style="font-size:.84rem">' + esc(s.full_name) + '</div><div class="sub">' + SB.LT('Seat', 'Siège') + ' #' + r.seat_no + ' · <strong style="color:var(--warning)">' + SB.LT('grace', 'délai') + ' ' + fmtLeft(new Date(r.grace_expires_at).getTime() - now) + ' ' + SB.LT('left', 'restant') + '</strong> — ' + SB.LT('must board now', 'doit embarquer maintenant') + '</div></div><span class="badge badge-info">' + SB.LT('Reserved', 'Réservé') + '</span><button class="btn btn-sm btn-primary" data-board="' + r.id + '">' + SB.LT('Board', 'Embarquer') + '</button></div>';
        }
        if (r.grace_started_at) {
          return '<div class="mini-item" style="padding:9px 4px">' + av + '<div class="grow"><div class="title" style="font-size:.84rem">' + esc(s.full_name) + '</div><div class="sub">' + SB.LT('Seat', 'Siège') + ' #' + r.seat_no + ' · ' + SB.LT('grace period elapsed — expiring…', 'délai de grâce écoulé — expiration…') + '</div></div><span class="badge badge-warning">' + SB.LT('Reserved', 'Réservé') + '</span></div>';
        }
        return '<div class="mini-item" style="padding:9px 4px">' + av + '<div class="grow"><div class="title" style="font-size:.84rem">' + esc(s.full_name) + '</div><div class="sub">' + SB.LT('Seat', 'Siège') + ' #' + r.seat_no + ' · ' + SB.LT('reserved — record arrival at', 'réservé — enregistrez l’arrivée à') + ' ' + esc(stop.name) + ' ' + SB.LT('to start the', 'pour démarrer le délai de grâce de') + ' ' + esc(graceMin()) + ' min</div></div><span class="badge badge-info">' + SB.LT('Reserved', 'Réservé') + '</span><button class="btn btn-sm btn-outline" disabled title="' + SB.LT('Record the bus arrival at this stop first.', 'Enregistrez d’abord l’arrivée du bus à cet arrêt.') + '">' + SB.LT('Board', 'Embarquer') + '</button></div>';
      }).join('') + '</div>';

      SB.bind(el, '[data-board]', 'click', async (e, b) => {
        const r = Store.data.reservations.find((x) => x.id === b.dataset.board);
        const stu = r ? Store.student(r.student_id) : null;
        const out = Store.apiOn() ? await Store.boardReservationViaApi(b.dataset.board) : Store.boardReservation(b.dataset.board);
        if (!out.ok) { SB.toast(out.error, 'warning'); renderBoard(); SB.refreshBadges(); return; }
        if (Store.apiOn()) await Store.refreshApiData();
        SB.toast((stu ? stu.full_name : SB.LT('Student', 'Étudiant')) + ' ' + SB.LT('boarded — seat', 'a embarqué — siège') + ' #' + (out.reservation ? out.reservation.seat_no : '') + ' ' + SB.LT('is now Occupied', 'est maintenant Occupé'), 'success');
        refresh(); SB.refreshBadges();
      });
    }

    function renderDynamic() {
      if (SB.state.view !== 'my-trip') return;
      renderTimeline();
      renderBoard();
      const eta = $('#drvEta'); if (eta) eta.textContent = trip.status === 'completed' ? SB.LT('Completed', 'Terminé') : trip.status === 'scheduled' ? SB.LT('Not started', 'Non démarré') : SB.LT('ETA', 'Arrivée estimée') + ' ' + SB.tripEta(trip) + ' min · ' + Math.round(trip.progress * 100) + '%';
      const hero = $('#drvHero');
      if (hero) {
        const stats = hero.querySelector('#drvHeroStats');
        if (stats) stats.innerHTML = statsHtml();
        const bar = hero.querySelector('.progress > i'); if (bar) bar.style.width = Math.round(trip.progress * 100) + '%';
      }
      map.update();
    }

    function refresh() { renderDynamic(); }
    function renderAll() { renderHero(); renderDynamic(); }
    renderAll();

    $('#qaSos').addEventListener('click', openSos);
    SB.onTick = renderDynamic;
  };

  function openSos() {
    const trip = myTrip();
    const trips = trip ? [trip] : Store.todayTrips();
    const m = SB.modal(
      '<div class="modal-head"><div><h2>' + SB.icon('siren') + ' ' + SB.LT('Report incident', 'Signaler un incident') + '</h2><div class="sub muted small">' + SB.LT('Administrators are alerted immediately', 'Les administrateurs sont alertés immédiatement') + '</div></div><button class="icon-btn" data-close="1" aria-label="' + SB.LT('Close', 'Fermer') + '">' + SB.icon('x') + '</button></div>' +
      '<div class="modal-body"><div class="form-grid">' +
      '<div><label for="sosType">Type</label><select id="sosType"><option>' + SB.LT('Medical emergency', 'Urgence médicale') + '</option><option>' + SB.LT('Vehicle breakdown', 'Panne du véhicule') + '</option><option>' + SB.LT('Traffic delay', 'Retard de circulation') + '</option><option>' + SB.LT('Route deviation', 'Déviation d’itinéraire') + '</option><option>' + SB.LT('Discipline', 'Discipline') + '</option><option>' + SB.LT('Accident', 'Accident') + '</option><option>' + SB.LT('Other', 'Autre') + '</option></select></div>' +
      '<div><label for="sosSev">' + SB.LT('Severity', 'Gravité') + '</label><select id="sosSev"><option value="medium">' + SB.LT('Medium', 'Moyenne') + '</option><option value="high" selected>' + SB.LT('High', 'Élevée') + '</option><option value="critical">' + SB.LT('Critical', 'Critique') + '</option></select></div>' +
      (trips.length > 1 ? '<div class="full"><label for="sosTrip">' + SB.LT('Trip', 'Trajet') + '</label><select id="sosTrip">' + trips.map((t) => '<option value="' + t.id + '">' + esc(Store.route(t.route_id).name + ' · ' + Store.bus(t.bus_id).plate_no) + '</option>').join('') + '</select></div>' : '') +
      '<div class="full"><label for="sosDesc">' + SB.LT('What happened?', 'Que s’est-il passé ?') + '</label><textarea id="sosDesc" placeholder="' + SB.LT('Briefly describe the situation…', 'Décrivez brièvement la situation…') + '"></textarea></div></div></div>' +
      '<div class="modal-foot"><button class="btn btn-outline" data-close="1">' + SB.LT('Cancel', 'Annuler') + '</button><button class="btn btn-danger" id="sosSend">' + SB.LT('Send alert', 'Envoyer l’alerte') + '</button></div>');
    SB.bind(m, '[data-close]', 'click', () => SB.closeModal());
    m.querySelector('#sosSend').addEventListener('click', async () => {
      const type = m.querySelector('#sosType').value, sev = m.querySelector('#sosSev').value, desc = m.querySelector('#sosDesc').value.trim();
      const tripId = m.querySelector('#sosTrip') ? m.querySelector('#sosTrip').value : (trip ? trip.id : null);
      if (!desc) { SB.toast(SB.LT('Please describe what happened', 'Veuillez décrire ce qui s’est passé'), 'warning'); return; }
      const r = await Store.saveEntity('incidents.php', 'create', { trip_id: tripId || undefined, type, severity: sev, description: desc });
      if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
      if (r.local) {
        Store.data.incidents.unshift({ id: SB.uid('inc'), trip_id: tripId, type, severity: sev, status: 'open', description: desc, created_at: new Date().toISOString(), reported_by: SB.state.user.full_name });
        Store.alert('incident', sev, SB.LT('Driver reported:', 'Chauffeur a signalé :') + ' ' + type + ' — ' + desc, tripId);
        Store.notify(SB.LT('Driver incident reported', 'Incident signalé par le chauffeur'), type + ' (' + sev + '): ' + desc, 'all');
        Store.log('INCIDENT_CREATED', 'incident', type + ' (' + sev + ')');
        Store.save();
      } else { await Store.refreshApiData(); }
      SB.closeModal(); SB.toast(SB.LT('Incident reported — administrators have been notified', 'Incident signalé — les administrateurs ont été notifiés'), 'success');
    });
  }
})();

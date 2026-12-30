/* ==========================================================================
   School Bus Tracker — operations module (shared map + dispatcher screens)
   MapView (SVG live map with pan/zoom) · Live Map · Trips · Alerts · Incidents
   ========================================================================== */
(function () {
  'use strict';
  const SB = window.SB, $ = SB.$, esc = SB.esc, Store = SB.Store, cap = SB.cap;
  SB.views = SB.views || {};
  function trCap(v){const m={all:'Tous',started:'Démarré',paused:'En pause',completed:'Terminé',cancelled:'Annulé',scheduled:'Programmé',open:'Ouvert',acknowledged:'Confirmé',in_review:'En examen',closed:'Fermé'};const r=String(v||'');const en=cap(r.replace('_',' '));return SB.LT(en,m[r]||m[r.replace('_',' ')]||en);}

  /* ==========================================================================
     LeafletMapView — real OpenStreetMap tiles (Leaflet, vendored locally)
     centred on Douala, Cameroon. No API key or account is needed; the bus
     positions are the same browser-simulated GPS points as the SVG map.
     ========================================================================== */
  function LeafletMapView(container, opts) {
    opts = opts || {};
    const L = window.L;
    const d = Store.data, school = d.school;
    const routes = opts.routes || d.routes;
    const city = school.city || 'Douala', country = school.country || 'Cameroon';

    container.innerHTML =
      '<div class="map-wrap map-leaflet-wrap">' +
        '<div class="map-leaflet"></div>' +
        '<div class="map-overlay"></div>' +
        (opts.controls === false ? '' : '<div class="map-controls map-controls-tr"><button type="button" data-z="in" aria-label="' + SB.LT('Zoom in','Agrandir') + '" title="' + SB.LT('Zoom in','Agrandir') + '">' + SB.icon('plus') + '</button><button type="button" data-z="out" aria-label="' + SB.LT('Zoom out','Réduire') + '" title="' + SB.LT('Zoom out','Réduire') + '">' + SB.icon('minus') + '</button><button type="button" data-z="reset" aria-label="' + SB.LT('Fit all routes','Ajuster tous les trajets') + '" title="' + SB.LT('Fit all routes','Ajuster tous les trajets') + '">' + SB.icon('locate-fixed') + '</button></div>') +
      '</div>';

    const wrap = container.querySelector('.map-wrap');
    const mapEl = container.querySelector('.map-leaflet');
    const overlay = container.querySelector('.map-overlay');
    mapEl.style.height = opts.height || '440px';

    const map = L.map(mapEl, { zoomControl: false, attributionControl: true, minZoom: 11, maxZoom: 18, zoomSnap: 0.25 });
    map.attributionControl.setPrefix(false);

    // OpenStreetMap public tiles — attribution is required and always shown on the map.
    let tileErrors = 0, tilesOffline = false;
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors · Routing <a href="https://project-osrm.org/" target="_blank" rel="noopener">OSRM</a>'
    });
    tiles.on('tileerror', () => { tileErrors++; if (tileErrors >= 4 && !tilesOffline) { tilesOffline = true; wrap.classList.add('tiles-offline'); update(); } });
    tiles.on('tileload', () => { if (tilesOffline) { tilesOffline = false; tileErrors = 0; wrap.classList.remove('tiles-offline'); update(); } });
    tiles.addTo(map);

    // ---- bounds (school + every stop on the routes shown + any cached road geometry) ----
    const allPts = [[school.lat, school.lng]];
    routes.forEach((r) => {
      (r.stops || []).forEach((s) => { if (isFinite(s.lat) && isFinite(s.lng)) allPts.push([s.lat, s.lng]); });
      const c = SB.OSM && SB.OSM.cachedRoute(r);
      if (c) c.geometry.forEach((p) => allPts.push(p));
    });
    const bounds = L.latLngBounds(allPts);
    // Extra top room for the status pills and bottom room for the school name label.
    function fitAll(animate) { map.fitBounds(bounds, { paddingTopLeft: [30, 46], paddingBottomRight: [30, 68], animate: !!animate }); }
    let userAdjusted = false; // once the user pans/zooms/focuses a bus, stop auto-refitting
    map.on('dragstart', () => { userAdjusted = true; });

    // ---- route lines, stop markers, school marker (built once) ----
    const routeLayer = L.layerGroup().addTo(map);
    const runningNow = () => (opts.getTrips ? opts.getTrips() : []).filter((t) => t.status === 'started' || t.status === 'paused');
    const runningRoutes = {};
    runningNow().forEach((t) => { runningRoutes[t.route_id] = true; });
    // One route on screen (student / driver) → label every stop; whole city → label only routes with a bus on the road.
    const labelAll = routes.length <= 1;
    const seenStops = {};
    // OSM road routing (OSRM): start with the straight stop-to-stop line, then snap it
    // onto real Douala streets once the route comes back (cached, so it is instant next time).
    let routedRoutes = 0;
    const markRouted = () => { routedRoutes++; wrap.classList.add('has-routing'); wrap.dataset.routing = 'osrm'; wrap.dataset.routedRoutes = String(routedRoutes); };
    routes.forEach((r) => {
      const lineStops = (r.stops || []).filter((s) => isFinite(s.lat) && isFinite(s.lng));
      const line = L.polyline(lineStops.map((s) => [s.lat, s.lng]), {
        color: r.color, weight: runningRoutes[r.id] ? 5 : 3.5, opacity: runningRoutes[r.id] ? 0.9 : 0.55,
        dashArray: r.direction === 'to_school' ? null : '9 7', lineCap: 'round', lineJoin: 'round', smoothFactor: 0.6
      }).addTo(routeLayer);
      const cachedRoad = SB.OSM && SB.OSM.cachedRoute(r);
      if (cachedRoad) { line.setLatLngs(cachedRoad.geometry); markRouted(); }
      else if (SB.OSM && opts.routing !== false && (r.stops || []).length > 1) {
        SB.OSM.fetchRoute(r).then((entry) => {
          if (!entry || !document.body.contains(mapEl)) return;
          line.setLatLngs(entry.geometry); markRouted();
          // Street geometry can reach beyond the stop markers (one-way streets etc.) — grow the fit for it.
          let grew = false;
          entry.geometry.forEach((p) => { if (!bounds.contains(p)) { bounds.extend(p); grew = true; } });
          if (grew && !userAdjusted) fitAll(false);
          update(); // bus positions now follow the road geometry
          if (opts.onRouted) opts.onRouted(r, entry);
        });
      }
      (r.stops || []).forEach((s) => {
        if (!isFinite(s.lat) || !isFinite(s.lng)) return;
        if (/^(school gate|iug campus gate)$/i.test(s.name)) return; // represented by the school marker
        const key = s.lat.toFixed(4) + ',' + s.lng.toFixed(4) + ',' + s.name;
        if (seenStops[key]) return;
        seenStops[key] = true;
        const m = L.marker([s.lat, s.lng], {
          icon: L.divIcon({ className: 'map-pin-stop', html: '<span style="border-color:' + r.color + '"></span>', iconSize: [14, 14], iconAnchor: [7, 7] }),
          keyboard: false, zIndexOffset: 200
        });
        if (labelAll || runningRoutes[r.id]) m.bindTooltip(esc(s.name), { permanent: true, direction: 'right', offset: [10, 0], className: 'map-stop-label' });
        else m.bindTooltip(esc(s.name) + ' · ' + esc(s.scheduled_time || ''), { direction: 'top', offset: [0, -8], className: 'map-stop-label' });
        m.addTo(routeLayer);
      });
    });
    L.marker([school.lat, school.lng], {
      icon: L.divIcon({ className: 'map-pin-school', html: '<span class="pin">' + SB.icon('graduation-cap') + '</span><span class="lbl">' + esc(school.short_name || school.name) + '</span>', iconSize: [0, 0], iconAnchor: [0, 0] }),
      keyboard: false, interactive: false, zIndexOffset: 800
    }).addTo(map);

    // ---- live buses ----
    const busMarkers = new Map();
    function tripsWithPos() {
      return runningNow().map((t) => ({ t, p: SB.tripPoint(t) })).filter((x) => x.p);
    }
    function busHtml(t, route, bus) {
      const moving = t.status === 'started';
      const label = bus.plate_no + ' · ' + (moving ? SB.tripEta(t) + ' min' : SB.LT('Paused','En pause'));
      return '<span class="bus-dot' + (moving ? ' moving' : ' paused') + '" style="background:' + route.color + '">' + SB.icon(moving ? 'bus' : 'pause') + '</span><span class="bus-lbl">' + esc(label) + '</span>';
    }
    function update() {
      const list = tripsWithPos(), seen = {};
      list.forEach(({ t, p }) => {
        seen[t.id] = true;
        const route = Store.route(t.route_id), bus = Store.bus(t.bus_id);
        const moving = t.status === 'started';
        const tip = route.name + ' — ' + bus.plate_no + ' — ' + bus.plate_no + ' · ' + (moving ? SB.tripEta(t) + ' min' : SB.LT('Paused','En pause'));
        const html = busHtml(t, route, bus);
        let m = busMarkers.get(t.id);
        if (!m) {
          m = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'map-pin-bus', html, iconSize: [0, 0], iconAnchor: [0, 0] }), keyboard: false, zIndexOffset: 1000 });
          m.on('click', () => { if (opts.onSelect) opts.onSelect(t.id); });
          m.bindTooltip(esc(tip), { direction: 'top', offset: [0, -18], className: 'map-stop-label' });
          m.addTo(map);
          busMarkers.set(t.id, m);
        } else {
          m.setLatLng([p.lat, p.lng]);
          m.setIcon(L.divIcon({ className: 'map-pin-bus', html, iconSize: [0, 0], iconAnchor: [0, 0] }));
          m.setTooltipContent(esc(tip));
        }
      });
      busMarkers.forEach((m, id) => { if (!seen[id]) { map.removeLayer(m); busMarkers.delete(id); } });
      updateOverlay();
    }

    function updateOverlay() {
      const pills = '<span class="map-pill map-pill-city">' + SB.icon('map-pin') + ' ' + esc(city + ', ' + country) + '</span>' +
        (tilesOffline ? '<span class="map-pill map-pill-warn">' + SB.icon('triangle-alert') + '' + SB.LT(' Map tiles offline — showing schematic positions',' Carte hors ligne — positions schématiques affichées') + '</span>' : '');
      overlay.innerHTML = (opts.overlay ? opts.overlay(tripsWithPos().map((x) => x.t)) : '') + pills;
    }

    // ---- controls & helpers ----
    SB.bind(container, '[data-z]', 'click', (e, b) => {
      const z = b.dataset.z;
      if (z === 'in') { userAdjusted = true; map.zoomIn(1, { animate: false }); } else if (z === 'out') { userAdjusted = true; map.zoomOut(1, { animate: false }); } else { userAdjusted = false; fitAll(false); }
    });
    function zoom(factor) { userAdjusted = true; map.setZoom(Math.round(map.getZoom() + (factor < 1 ? 1 : -1)), { animate: false }); }
    function focusTrip(tripId) {
      const item = tripsWithPos().find((x) => x.t.id === tripId);
      if (!item) return;
      userAdjusted = true;
      map.setView([item.p.lat, item.p.lng], Math.max(map.getZoom(), 14), { animate: false });
    }
    function proj(lat, lng) { const p = map.latLngToContainerPoint([lat, lng]); return { x: p.x, y: p.y }; }

    fitAll(false);
    update();
    // Leaflet needs one layout pass once the card is painted; then re-fit and refresh bus positions.
    setTimeout(() => { if (!document.body.contains(mapEl)) return; map.invalidateSize(); fitAll(false); update(); }, 80);

    return { update, focusTrip, zoom, proj, setOverlay: (fn) => { opts.overlay = fn; updateOverlay(); }, map, mode: 'leaflet' };
  }

  /* ==========================================================================
     MapView — Leaflet + OpenStreetMap when available, otherwise a built-in
     lightweight SVG map (decorative roads + route lines + live buses) so the
     page keeps working offline.
     ========================================================================== */
  function MapView(container, opts) {
    const api = (window.L && typeof window.L.map === 'function') ? LeafletMapView(container, opts) : SvgMapView(container, opts);
    SB.lastMap = api; // most recently created map (used by tests / debugging)
    return api;
  }

  function SvgMapView(container, opts) {
    opts = opts || {};
    const d = Store.data, school = d.school;
    const routes = opts.routes || d.routes;
    const W = 1000, H = 620, PAD = 64;

    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
    const add = (lat, lng) => { minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat); minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng); };
    routes.forEach((r) => (r.stops || []).forEach((s) => { if (isFinite(s.lat) && isFinite(s.lng)) add(s.lat, s.lng); }));
    add(school.lat, school.lng);
    const midLat = (minLat + maxLat) / 2, cos = Math.cos((midLat * Math.PI) / 180);
    const spanLat = Math.max(0.002, maxLat - minLat), spanLng = Math.max(0.002, (maxLng - minLng) * cos);
    const scale = Math.min((W - 2 * PAD) / spanLng, (H - 2 * PAD) / spanLat);
    const offX = (W - spanLng * scale) / 2, offY = (H - spanLat * scale) / 2;
    const proj = (lat, lng) => ({ x: offX + (lng - minLng) * cos * scale, y: offY + (maxLat - lat) * scale });

    const vb = { x: 0, y: 0, w: W, h: H };

    // ---- static decorative layer ----
    let grid = '';
    for (let x = 50; x < W; x += 62) grid += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '" stroke="var(--map-grid)" stroke-width="1"/>';
    for (let y = 50; y < H; y += 62) grid += '<line x1="0" y1="' + y + '" x2="' + W + '" y2="' + y + '" stroke="var(--map-grid)" stroke-width="1"/>';
    const roads =
      '<path d="M0 160 C 220 130, 360 250, 620 200 S 880 110, 1000 150" fill="none" stroke="var(--map-road)" stroke-width="16" stroke-linecap="round"/>' +
      '<path d="M0 160 C 220 130, 360 250, 620 200 S 880 110, 1000 150" fill="none" stroke="var(--map-grid)" stroke-width="2" stroke-dasharray="10 12"/>' +
      '<path d="M120 620 C 140 430, 250 380, 330 250 S 470 60, 520 0" fill="none" stroke="var(--map-road)" stroke-width="14" stroke-linecap="round"/>' +
      '<path d="M720 620 C 700 480, 800 380, 760 240 S 820 70, 900 0" fill="none" stroke="var(--map-road)" stroke-width="13" stroke-linecap="round"/>' +
      '<path d="M0 470 C 240 450, 400 520, 640 470 S 880 420, 1000 460" fill="none" stroke="var(--map-road)" stroke-width="12" stroke-linecap="round"/>' +
      '<path d="M430 620 C 450 520, 520 470, 590 360 S 640 120, 700 0" fill="none" stroke="var(--map-road)" stroke-width="10" stroke-linecap="round"/>' +
      '<ellipse cx="865" cy="560" rx="96" ry="58" fill="var(--map-road)" opacity=".65"/><text x="865" y="564" text-anchor="middle" style="font-size:11px;fill:var(--muted)">Ndokoti PK8, Douala</text>' +
      '<path d="M0 300 C 180 270, 300 340, 520 300 S 820 330, 1000 290" fill="none" stroke="var(--info)" stroke-width="7" opacity=".18" stroke-linecap="round"/>';

    // ---- route layer (built once) ----
    let routeLayer = '';
    routes.forEach((r) => {
      const road = SB.OSM && SB.OSM.cachedRoute(r); // reuse OSM road shape when already known
      const pts = (road ? road.geometry : (r.stops || []).filter((s) => isFinite(s.lat) && isFinite(s.lng)).map((s) => [s.lat, s.lng])).map((c) => { const p = proj(c[0], c[1]); return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ');
      const moving = (opts.getTrips ? opts.getTrips() : []).some((t) => t.route_id === r.id);
      routeLayer += '<polyline points="' + pts + '" fill="none" stroke="' + r.color + '" stroke-width="' + (moving ? 5 : 3.5) + '" stroke-linecap="round" stroke-linejoin="round" opacity="' + (moving ? 0.9 : 0.45) + '" stroke-dasharray="' + (r.direction === 'to_school' ? '0' : '10 7') + '"/>';
      (r.stops || []).forEach((s) => {
        if (!isFinite(s.lat) || !isFinite(s.lng)) return;
        const p = proj(s.lat, s.lng);
        const isSchool = /(school|iug campus)/i.test(s.name);
        routeLayer += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="6.5" fill="var(--surface)" stroke="' + r.color + '" stroke-width="3"/>';
        if (!isSchool) routeLayer += '<text x="' + (p.x + 11).toFixed(1) + '" y="' + (p.y - 9).toFixed(1) + '" font-size="12.5" font-weight="600" fill="var(--text-2)" stroke="var(--surface)" stroke-width="4" paint-order="stroke" style="pointer-events:none">' + esc(s.name) + '</text>';
      });
    });

    // school marker
    const sp = proj(school.lat, school.lng);
    const schoolMarker =
      '<g transform="translate(' + sp.x.toFixed(1) + ',' + sp.y.toFixed(1) + ')" style="pointer-events:none">' +
      '<circle r="19" fill="var(--primary)" opacity=".16"/><circle r="13" fill="var(--primary)" stroke="#fff" stroke-width="2.5"/>' +
      SB.iconAt('graduation-cap', -8, -8, 16, '#fff') +
      '<text y="34" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--text)" stroke="var(--surface)" stroke-width="4" paint-order="stroke">' + esc(school.short_name || school.name) + '</text></g>';

    container.innerHTML =
      '<div class="map-wrap">' +
      '<svg class="map-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + SB.LT('Live bus map','Carte des bus en direct') + '">' +
      '<g class="map-static">' + grid + roads + '</g>' +
      '<g class="map-routes">' + routeLayer + schoolMarker + '</g>' +
      '<g class="map-buses"></g>' +
      '</svg>' +
      '<div class="map-overlay"></div>' +
      (opts.controls === false ? '' : '<div class="map-controls"><button type="button" data-z="in" aria-label="' + SB.LT('Zoom in','Agrandir') + '" title="' + SB.LT('Zoom in','Agrandir') + '">' + SB.icon('plus') + '</button><button type="button" data-z="out" aria-label="' + SB.LT('Zoom out','Réduire') + '" title="' + SB.LT('Zoom out','Réduire') + '">' + SB.icon('minus') + '</button><button type="button" data-z="reset" aria-label="' + SB.LT('Reset view','Réinitialiser la vue') + '" title="' + SB.LT('Reset view','Réinitialiser la vue') + '">' + SB.icon('locate-fixed') + '</button></div>') +
      '</div>';

    const wrap = container.querySelector('.map-wrap');
    const svg = container.querySelector('svg');
    const busLayer = container.querySelector('.map-buses');
    const overlay = container.querySelector('.map-overlay');
    container.style.height = '';
    if (opts.height) svg.style.height = opts.height;

    function applyVb() { svg.setAttribute('viewBox', vb.x.toFixed(1) + ' ' + vb.y.toFixed(1) + ' ' + vb.w.toFixed(1) + ' ' + vb.h.toFixed(1)); }
    function clampVb() {
      const k = vb.w / W;
      const minX = -W * (k - 1) - 40, maxX = 40;
      vb.x = Math.max(-W * k, Math.min(W, vb.x)); vb.y = Math.max(-H * k, Math.min(H, vb.y));
    }
    function zoom(factor, cx, cy) {
      const nw = Math.max(W / 5, Math.min(W * 1.15, vb.w * factor));
      const ratio = nw / vb.w;
      const px = cx == null ? vb.x + vb.w / 2 : cx, py = cy == null ? vb.y + vb.h / 2 : cy;
      vb.x = px - (px - vb.x) * ratio; vb.y = py - (py - vb.y) * ratio;
      vb.w = nw; vb.h = (H / W) * nw; clampVb(); applyVb();
    }

    // controls & pan
    SB.bind(container, '[data-z]', 'click', (e, b) => {
      const z = b.dataset.z;
      if (z === 'in') zoom(0.75); else if (z === 'out') zoom(1.33); else { vb.x = 0; vb.y = 0; vb.w = W; vb.h = H; applyVb(); }
    });
    let drag = null;
    svg.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-trip]')) return;
      drag = { x: e.clientX, y: e.clientY, vx: vb.x, vy: vb.y };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const r = svg.getBoundingClientRect();
      const k = vb.w / r.width;
      vb.x = drag.vx - (e.clientX - drag.x) * k; vb.y = drag.vy - (e.clientY - drag.y) * k;
      clampVb(); applyVb();
    });
    const endDrag = () => { drag = null; };
    svg.addEventListener('pointerup', endDrag); svg.addEventListener('pointercancel', endDrag);
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const px = vb.x + ((e.clientX - r.left) / r.width) * vb.w, py = vb.y + ((e.clientY - r.top) / r.height) * vb.h;
      zoom(e.deltaY < 0 ? 0.86 : 1.16, px, py);
    }, { passive: false });

    // bus marker clicks (delegated)
    svg.addEventListener('click', (e) => {
      const g = e.target.closest('[data-trip]');
      if (g && opts.onSelect) opts.onSelect(g.dataset.trip);
    });

    function tripsWithPos() {
      const list = (opts.getTrips ? opts.getTrips() : []).filter((t) => t.status === 'started' || t.status === 'paused');
      return list.map((t) => ({ t, p: SB.tripPoint(t) })).filter((x) => x.p);
    }

    function update() {
      let html = '';
      tripsWithPos().forEach(({ t, p }) => {
        const route = Store.route(t.route_id), bus = Store.bus(t.bus_id);
        const pt = proj(p.lat, p.lng);
        const moving = t.status === 'started';
        const col = moving ? route.color : 'var(--muted)';
        const label = bus.plate_no + ' · ' + (moving ? SB.tripEta(t) + ' min' : SB.LT('Paused','En pause'));
        html += '<g data-trip="' + t.id + '" transform="translate(' + pt.x.toFixed(1) + ',' + pt.y.toFixed(1) + ')" style="cursor:pointer">' +
          '<title>' + esc(route.name + ' — ' + bus.plate_no + ' — ' + label) + '</title>' +
          (moving ? '<circle r="22" fill="' + col + '" opacity=".2"><animate attributeName="r" values="14;26;14" dur="2.2s" repeatCount="indefinite"/><animate attributeName="opacity" values=".32;.05;.32" dur="2.2s" repeatCount="indefinite"/></circle>' : '') +
          '<rect x="-18" y="-12" width="36" height="24" rx="7" fill="' + col + '" stroke="#fff" stroke-width="2.5"/>' +
          SB.iconAt(moving ? 'bus' : 'pause', -8, -8, 16, '#fff') +
          '<text y="31" text-anchor="middle" font-size="12.5" font-weight="700" fill="var(--text)" stroke="var(--surface)" stroke-width="4" paint-order="stroke">' + esc(label) + '</text>' +
          '</g>';
      });
      if (!html) html = '<text x="' + (W / 2) + '" y="' + (H / 2) + '" text-anchor="middle" font-size="17" fill="var(--muted)">' + SB.LT('No buses are moving right now','Aucun bus ne circule pour le moment') + '</text>';
      busLayer.innerHTML = html;
      if (opts.overlay) overlay.innerHTML = opts.overlay(tripsWithPos().map((x) => x.t));
    }

    function focusTrip(tripId) {
      const item = tripsWithPos().find((x) => x.t.id === tripId);
      if (!item) return;
      const pt = proj(item.p.lat, item.p.lng);
      const nw = W * 0.42;
      vb.w = nw; vb.h = (H / W) * nw; vb.x = pt.x - nw / 2; vb.y = pt.y - vb.h / 2; clampVb(); applyVb();
    }

    update();
    return { update, focusTrip, zoom, proj, setOverlay: (fn) => { opts.overlay = fn; update(); }, mode: 'svg-fallback' };
  }
  SB.MapView = MapView;

  /* ==========================================================================
     LIVE MAP (dispatcher / admin)
     ========================================================================== */
  SB.views.live = function (root) {
    const d = Store.data, today = SB.todayStr();
    const running = () => d.trips.filter((t) => t.service_date === today && (t.status === 'started' || t.status === 'paused'));
    const openAlerts = () => d.alerts.filter((a) => a.status === 'open');
    let selected = SB.state.selectedTrip || (running()[0] && running()[0].id);

    root.innerHTML =
      '<div class="stack">' +
      '<div class="grid grid-2-1" style="align-items:start">' +
        '<div class="card"><div class="card-head"><div><h2>' + SB.LT('Fleet live view','Vue en direct de la flotte') + '</h2><div class="sub">' + SB.LT('Douala, Cameroon · OpenStreetMap · drag to pan · scroll or +/− to zoom · click a bus for details','Douala, Cameroun · OpenStreetMap · glisser pour déplacer · défiler ou +/− pour zoomer · cliquer sur un bus pour les détails') + '</div></div>' +
          '<div style="display:flex;gap:8px;align-items:center"><span class="badge badge-soft">' + SB.LT('simulated positions','positions simulées') + '</span><button class="btn btn-sm btn-outline" id="toggleLive">' + SB.LT('Pause live','Mettre en pause le direct') + '</button></div></div>' +
          '<div class="card-body flush"><div id="liveMap"></div>' +
          '<div class="map-legend"><span><i style="background:var(--primary);border-radius:50%"></i> ' + SB.LT('Moving bus','Bus en circulation') + '</span><span><i style="background:var(--muted)"></i> ' + SB.LT('Paused','En pause') + '</span><span><i style="background:var(--surface);border:2px solid var(--primary);border-radius:50%"></i> ' + SB.LT('Stop','Arrêt') + '</span><span><i style="background:var(--primary);border-radius:50%"></i> ' + SB.icon('graduation-cap') + SB.LT(' School',' École') + '</span></div></div></div>' +
        '<div class="stack">' +
          '<div class="card"><div class="card-head"><h2>' + SB.LT('Running trips','Trajets en cours') + '</h2><span class="badge badge-soft" id="runCount"></span></div><div class="card-body flush" id="tripList"></div></div>' +
          '<div class="card"><div class="card-head"><h2>' + SB.LT('Open alerts','Alertes ouvertes') + '</h2><button class="btn btn-sm btn-ghost" id="goAlerts">' + SB.LT('All alerts','Toutes les alertes') + '</button></div><ul class="list-plain" id="liveAlerts"></ul></div>' +
        '</div>' +
      '</div>' +
      '<div class="card" id="tripDetailCard"></div>' +
      '</div>';

    const map = new MapView($('#liveMap'), {
      getTrips: running,
      onSelect: (id) => { selected = id; SB.state.selectedTrip = id; refresh(); map.focusTrip(id); },
      overlay: (trips) => '<span class="map-pill"><span class="sw" style="background:var(--success)"></span>' + trips.filter((t) => t.status === 'started').length + SB.LT(' moving',' en circulation') + '</span>' +
        '<span class="map-pill"><span class="sw" style="background:var(--danger)"></span>' + openAlerts().length + SB.LT(' open alerts',' alertes ouvertes') + '</span>'
    });

    function tripCard(t) {
      const r = Store.route(t.route_id), b = Store.bus(t.bus_id), dr = Store.driver(t.driver_id);
      const students = SB.routeStudents(r.id);
      const stopNo = Math.min(r.stops.length, Math.floor(t.progress * (r.stops.length - 1)) + 1);
      const timeline = (r.stops || []).map((s, i) => {
        const st = SB.stopStatus(t, i);
        return '<li class="' + (st === 'passed' ? 'done' : st === 'current' ? 'current' : '') + '"><div class="tt">' + esc(s.name) + (st === 'current' ? ' <span class="badge badge-soft">' + SB.LT('Next','Suivant') + '</span>' : '') + '</div><div class="td">' + esc(s.scheduled_time) + (st === 'passed' ? SB.LT(' · passed',' · passé') : '') + '</div></li>';
      }).join('');
      return '<div class="card-head"><div><h2><span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + r.color + '"></span> ' + esc(r.name) + ' · ' + esc(b.plate_no) + '</h2>' +
        '<div class="sub">' + esc(dr ? dr.full_name : SB.LT('Unassigned driver','Conducteur non assigné')) + SB.LT(' · started ',' · démarré à ') + (t.started_at ? fmtClock(t.started_at) : '—') + ' · ' + esc(SB.LT(r.direction === 'to_school' ? 'To IUG (Douala)' : 'From IUG (Douala)', r.direction === 'to_school' ? 'Vers IUG (Douala)' : 'Depuis IUG (Douala)')) + '</div></div>' + SB.statusBadge(t.status) + '</div>' +
        '<div class="card-body"><div class="grid grid-3">' +
          '<div><div class="label small muted">' + SB.LT('ETA to IUG','Arrivée estimée à IUG') + '</div><div style="font-size:1.5rem;font-weight:750">' + SB.tripEta(t) + ' min</div><div class="progress" style="margin-top:6px"><i style="width:' + Math.round(t.progress * 100) + '%"></i></div></div>' +
          '<div><div class="label small muted">' + SB.LT('Progress','Progression') + '</div><div style="font-size:1.5rem;font-weight:750">' + Math.round(t.progress * 100) + '<span class="muted" style="font-size:.9rem;font-weight:500">%</span></div><div class="small muted">' + SB.LT('Stop ','Arrêt ') + stopNo + SB.LT(' of ',' sur ') + r.stops.length + '</div></div>' +
          '<div><div class="label small muted">' + SB.LT('Speed / GPS','Vitesse / GPS') + '</div><div style="font-size:1.5rem;font-weight:750">' + (t.status === 'started' ? Math.round(t.speed || 24) : 0) + ' <span class="muted" style="font-size:.9rem;font-weight:500">km/h</span></div><div class="small muted">' + esc(b.gps_device_id || '—') + '</div></div>' +
        '</div>' +
        '<div class="grid grid-2" style="margin-top:16px"><div><h3 style="margin-bottom:8px">' + SB.LT('Stops','Arrêts') + '</h3><ul class="timeline">' + timeline + '</ul></div>' +
        '<div><h3 style="margin-bottom:8px">' + SB.LT('Students on this route','Élèves sur ce trajet') + '</h3>' + (students.length ? '<div class="mini-list">' + students.map((s) => {
          const stop = r.stops.find((x) => x.id === s.stop_id);
          return '<div class="mini-item" style="padding:8px 11px"><span class="avatar" style="width:28px;height:28px;font-size:.68rem;background:var(--primary-soft);color:var(--primary)">' + esc(s.full_name.split(' ').map((x) => x[0]).slice(0, 2).join('')) + '</span><div class="grow"><div class="title" style="font-size:.83rem">' + esc(s.full_name) + '</div><div class="sub">' + esc([s.programme, s.study_level ? SB.LT('Level ','Niveau ') + s.study_level : null, s.grade && !s.programme && !s.study_level ? SB.LT('Grade ','Classe ') + s.grade : null].filter(Boolean).join(' \u00b7 ')) + (stop ? ' · ' + esc(stop.name) : '') + '</div></div></div>';
        }).join('') + '</div>' : '<div class="empty">' + SB.LT('No students are assigned to this route yet.','Aucun élève n’est encore assigné à ce trajet.') + '</div>') + '</div></div></div>';
    }

    function fmtClock(iso) { const x = new Date(iso); return pad(x.getHours()) + ':' + pad(x.getMinutes()); }
    function pad(n) { return String(n).padStart(2, '0'); }

    function refresh() {
      if (SB.state.view !== 'live') return;
      const trips = running();
      if (!trips.some((t) => t.id === selected)) { selected = trips[0] ? trips[0].id : null; }
      $('#runCount').textContent = trips.length + SB.LT(' active',' actif(s)');
      $('#tripList').innerHTML = trips.length ? trips.map((t) => {
        const r = Store.route(t.route_id), b = Store.bus(t.bus_id);
        return '<button type="button" class="roll-item" data-trip="' + t.id + '" style="width:100%;border:0;background:' + (t.id === selected ? 'var(--primary-soft)' : 'transparent') + ';cursor:pointer;text-align:left;border-bottom:1px solid var(--border)">' +
          '<span class="avatar" style="background:' + r.color + '">' + SB.icon('bus') + '</span><div class="grow"><div class="title" style="font-weight:650;font-size:.88rem">' + esc(r.name) + ' <span class="muted" style="font-weight:500">· ' + esc(b.plate_no) + '</span></div>' +
          '<div class="sub" style="font-size:.76rem;color:var(--muted)">' + SB.tripEta(t) + SB.LT(' min ETA · ',' min d’arrivée estimée · ') + Math.round(t.progress * 100) + SB.LT('% complete','% terminé') + '</div>' +
          '<div class="progress" style="margin-top:5px"><i style="width:' + Math.round(t.progress * 100) + '%;background:' + r.color + '"></i></div></div>' +
          (t.status === 'paused' ? '<span class="badge badge-warning">' + SB.LT('Paused','En pause') + '</span>' : '<span class="badge badge-success">' + SB.LT('Moving','En circulation') + '</span>') + '</button>';
      }).join('') : '<div class="empty">' + SB.LT('No trips running right now.','Aucun trajet en cours pour le moment.') + '</div>';

      const alerts = openAlerts();
      $('#liveAlerts').innerHTML = alerts.length ? alerts.slice(0, 4).map((a) => {
        const t = a.trip_id ? Store.trip(a.trip_id) : null, r = t ? Store.route(t.route_id) : null;
        return '<li><span class="ico-bubble">' + (a.severity === 'high' || a.severity === 'critical' ? SB.icon('siren') : a.severity === 'medium' ? SB.icon('triangle-alert') : SB.icon('info')) + '</span><div class="grow"><div class="t">' + esc(a.message) + '</div><div class="d">' + (r ? esc(r.name) + ' · ' : '') + SB.relTime(a.created_at) + '</div></div></li>';
      }).join('') : '<li><div class="empty" style="padding:20px">' + SB.LT('No open alerts','Aucune alerte ouverte') + '</div></li>';

      const t = trips.find((x) => x.id === selected);
      $('#tripDetailCard').innerHTML = t ? tripCard(t) : '<div class="empty"><div class="big">' + SB.icon('map') + '</div>' + SB.LT('No trip selected — click a running trip to see its stops.','Aucun trajet sélectionné — cliquez sur un trajet en cours pour voir ses arrêts.') + '</div>';

      SB.bind($('#tripList'), '[data-trip]', 'click', (e, b) => { selected = b.dataset.trip; SB.state.selectedTrip = selected; map.focusTrip(selected); refresh(); });
      map.update();
      SB.updateLivePill();
    }

    refresh();

    $('#toggleLive').addEventListener('click', () => {
      SB.state.live = !SB.state.live;
      $('#toggleLive').textContent = SB.LT(SB.state.live ? 'Pause live' : 'Resume live', SB.state.live ? 'Mettre en pause le direct' : 'Reprendre le direct');
      SB.updateLivePill();
      SB.toast(SB.state.live ? SB.LT('Live simulation resumed','Simulation en direct reprise') : SB.LT('Live simulation paused','Simulation en direct mise en pause'), SB.state.live ? 'success' : 'warning');
    });
    $('#goAlerts').addEventListener('click', () => SB.go('alerts'));
    SB.onTick = refresh;
  };

  /* ==========================================================================
     TRIPS
     ========================================================================== */
  SB.views.trips = function (root) {
    const d = Store.data, today = SB.todayStr();
    let tab = 'today', filter = 'all';
    const canManage = SB.can('trip.manage');
    root.innerHTML = '<div class="card"><div class="tabs" style="padding:0 10px"><button class="tab active" data-tab="today">' + SB.LT('Today','Aujourd’hui') + '</button><button class="tab" data-tab="history">' + SB.LT('History','Historique') + '</button><button class="tab" data-tab="scheduled">' + SB.LT('Scheduled','Programmé') + '</button></div>' +
      '<div class="toolbar"><div class="chip-row" id="tripChips"></div>' + (canManage ? '<div style="margin-left:auto"><button class="btn btn-primary btn-sm" id="newTrip">' + SB.icon('plus') + SB.LT(' New trip',' Nouveau trajet') + '</button></div>' : '') + '</div><div id="tripTable"></div></div>';
    const newTripBtn = $('#newTrip', root); if (newTripBtn) newTripBtn.addEventListener('click', () => newTripForm());
    function newTripForm() {
      const activeBuses = d.buses.filter((b) => b.status === 'active');
      const activeDrivers = d.drivers.filter((x) => x.status === 'active');
      if (!d.routes.length || !activeBuses.length || !activeDrivers.length) { SB.toast(SB.LT('You need at least one route, one active bus and one active driver first.','Vous avez d’abord besoin d’au moins un trajet, un bus actif et un conducteur actif.'), 'warning'); return; }
      SB.formModal(SB.LT('New trip','Nouveau trajet'), [
        { name: 'route_id', label: SB.LT('Route','Trajet'), type: 'select', required: true, options: d.routes.map((r) => ({ value: r.id, label: r.name + (SB.LT(r.direction === 'to_school' ? ' (To IUG)' : ' (From IUG)', r.direction === 'to_school' ? ' (Vers IUG)' : ' (Depuis IUG)')) + (((r.stops || [])[0] && parseInt(String((r.stops || [])[0].scheduled_time || '').slice(0, 2), 10) >= 12) ? SB.LT(' · evening run',' · trajet du soir') : SB.LT(' · morning run',' · trajet du matin')) })) },
        { name: 'bus_id', label: SB.LT('Bus','Bus'), type: 'select', required: true, options: activeBuses.map((b) => ({ value: b.id, label: b.plate_no + (b.model ? ' \u00b7 ' + b.model : '') + ' (' + b.capacity + SB.LT(' seats',' places') + ')' })) },
        { name: 'driver_id', label: SB.LT('Driver','Conducteur'), type: 'select', required: true, options: activeDrivers.map((x) => ({ value: x.id, label: x.full_name })) },
        { name: 'service_date', label: SB.LT('Date','Date'), type: 'date', required: true, def: today },
        { name: 'direction', label: SB.LT('Direction','Sens'), type: 'select', options: [{ value: 'to_school', label: SB.LT('To IUG (Douala)','Vers l’IUG (Douala)') }], def: 'to_school', hint: SB.LT('All trips run to IUG — there is no journey back home. Pick the route: its morning run or its evening (PM) run decides the session.','Tous les trajets vont vers l’IUG — aucun retour à la maison. Choisissez le trajet : son trajet du matin ou du soir (PM) détermine la session.') },
        { name: 'start_now', label: SB.LT('Start trip now','Démarrer le trajet maintenant'), type: 'checkbox', def: true, hint: SB.LT('If ticked, the trip becomes \"Started\" immediately (admin starts the platform). If unticked, it stays \"Scheduled\" until someone presses Start.','Si coché, le trajet devient \"Démarré\" immédiatement (l’admin démarre la plateforme). Sinon, il reste \"Programmé\" jusqu’à ce que quelqu’un appuie sur Démarrer.') }
      ], {}, async (v) => {
        const payload = { route_id: v.route_id, bus_id: v.bus_id, driver_id: v.driver_id, service_date: v.service_date, direction: v.direction };
        const res = await Store.saveEntity('trips.php', 'create', payload);
        if (res.ok === false) { SB.toast(res.error, 'warning'); return; }
        let tripId = null;
        if (res.local) { tripId = SB.uid('tr'); const t = Object.assign({ id: tripId, status: 'scheduled', progress: 0, nextStopIdx: 0, speed: 0, started_at: null, ended_at: null, stop_arrivals: {} }, payload); d.trips.unshift(t); Store.log('TRIP_CREATED', 'trip', Store.route(payload.route_id) ? Store.route(payload.route_id).name : SB.LT('Trip','Trajet')); Store.save(); }
        else { tripId = (res.data || {}).id; await Store.refreshApiData(); }
        if (v.start_now && tripId) { const s = await Store.saveEntity('trips.php', 'start', { id: tripId }); if (s.ok === false) { SB.toast(SB.LT('Trip created, but could not be started: ','Trajet créé, mais impossible de le démarrer : ') + s.error, 'warning'); } else { if (s.local) { const t = Store.trip(tripId); if (t) { t.status = 'started'; t.started_at = new Date().toISOString(); t.progress = 0.02; t.nextStopIdx = 1; t.speed = 26; } Store.save(); } else { await Store.refreshApiData(); } } }
        SB.closeModal(); SB.toast(v.start_now ? SB.LT('Trip created and started','Trajet créé et démarré') : SB.LT('Trip scheduled','Trajet programmé'), 'success'); tab = v.service_date >= today ? (v.service_date === today ? 'today' : 'scheduled') : 'history'; root.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === tab)); render(); SB.updateLivePill();
      });
    }
    SB.bind(root, '.tab', 'click', (e, b) => { tab = b.dataset.tab; filter = 'all'; root.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b)); render(); });
    const render = () => {
      const tabToday = tab === 'today';
      $('#tripChips').innerHTML = tabToday
        ? ['all', 'started', 'paused', 'completed', 'scheduled'].map((f) => '<button class="chip ' + (filter === f ? 'active' : '') + '" data-f="' + f + '">' + trCap(f) + '</button>').join('')
        : tab === 'history' ? ['all', 'completed', 'cancelled'].map((f) => '<button class="chip ' + (filter === f ? 'active' : '') + '" data-f="' + f + '">' + trCap(f) + '</button>').join('')
          : '<button class="chip active" data-f="all">' + SB.LT('All upcoming','Tous les trajets à venir') + '</button>';
      let list = tabToday ? d.trips.filter((t) => t.service_date === today)
        : tab === 'history' ? d.trips.filter((t) => t.service_date < today)
          : d.trips.filter((t) => t.service_date >= today && t.status === 'scheduled');
      if (tabToday && filter !== 'all') list = list.filter((t) => t.status === filter);
      if (tab === 'history' && filter !== 'all') list = list.filter((t) => t.status === filter);
      $('#tripTable').innerHTML = list.length
        ? '<div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('Route','Trajet') + '</th><th>' + SB.LT('Date','Date') + '</th><th>' + SB.LT('Bus','Bus') + '</th><th>' + SB.LT('Driver','Conducteur') + '</th><th>' + SB.LT('Started','Démarré') + '</th><th>' + SB.LT('Status','Statut') + '</th><th style="text-align:right">' + SB.LT('Actions','Actions') + '</th></tr></thead><tbody>' + list.map((t) => {
          const r = Store.route(t.route_id), b = Store.bus(t.bus_id), dr = Store.driver(t.driver_id);
          return '<tr><td data-label="' + SB.LT('Route','Trajet') + '"><div class="primary-cell">' + esc(r ? r.name : '—') + '</div><div class="secondary-cell">' + esc(r ? (SB.LT(r.direction === 'to_school' ? 'To IUG (Douala)' : 'From IUG (Douala)', r.direction === 'to_school' ? 'Vers IUG (Douala)' : 'Depuis IUG (Douala)')) : '') + '</div></td>' +
            '<td data-label="' + SB.LT('Date','Date') + '">' + SB.fmtShort(t.service_date) + '</td><td data-label="' + SB.LT('Bus','Bus') + '">' + esc(b ? b.plate_no : '—') + '</td><td data-label="' + SB.LT('Driver','Conducteur') + '">' + esc(dr ? dr.full_name : '—') + '</td>' +
            '<td data-label="' + SB.LT('Started','Démarré') + '">' + (t.started_at ? SB.fmtTime(t.started_at) : '—') + '</td><td data-label="' + SB.LT('Status','Statut') + '">' + SB.statusBadge(t.status) + '</td>' +
            '<td data-label="' + SB.LT('Actions','Actions') + '" class="actions">' +
            (canManage && t.status === 'scheduled' ? '<button class="btn btn-sm btn-success" data-start="' + t.id + '">' + SB.LT('Start','Démarrer') + '</button>' : '') + (canManage && t.status === 'scheduled' ? '<button class="btn btn-sm btn-ghost" data-cancel="' + t.id + '" style="color:var(--danger)">' + SB.LT('Cancel','Annuler') + '</button>' : '') +
            (canManage && t.status === 'started' ? '<button class="btn btn-sm btn-outline" data-pause="' + t.id + '">' + SB.LT(t.status === 'started' ? 'Pause' : 'Resume', t.status === 'started' ? 'Pause' : 'Reprendre') + '</button><button class="btn btn-sm btn-danger" data-end="' + t.id + '">' + SB.LT('End','Terminer') + '</button>' : '') +
            (canManage && t.status === 'paused' ? '<button class="btn btn-sm btn-success" data-resume="' + t.id + '">' + SB.LT('Resume','Reprendre') + '</button>' : '') +
            '<button class="btn btn-sm btn-outline" data-view="' + t.id + '">' + SB.LT('Details','Détails') + '</button></td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<div class="empty"><div class="big">' + SB.icon('bus') + '</div>' + SB.LT('No trips found for this filter.','Aucun trajet trouvé pour ce filtre.') + '</div>';

      SB.bind($('#tripChips', root), '[data-f]', 'click', (e, b) => { filter = b.dataset.f; render(); });
      SB.bind($('#tripTable', root), '[data-view]', 'click', (e, b) => tripDetail(b.dataset.view));
      const tripControl = async (id, action, localFn, okMsg) => { const t = Store.trip(id); if (!t) return; const r = await Store.saveEntity('trips.php', action, { id }); if (r.ok === false) { SB.toast(r.error, 'warning'); return; } if (r.local) { localFn(t); Store.save(); } else { await Store.refreshApiData(); } if (okMsg) SB.toast(okMsg, action === 'pause' ? 'warning' : 'success'); render(); SB.updateLivePill(); };
      SB.bind($('#tripTable', root), '[data-start]', 'click', (e, b) => tripControl(b.dataset.start, 'start', (t) => { t.status = 'started'; t.started_at = new Date().toISOString(); t.progress = 0.02; t.nextStopIdx = 1; t.speed = 26; Store.log('TRIP_STARTED', 'trip', Store.route(t.route_id).name); }, SB.LT('Trip started','Trajet démarré')));
      SB.bind($('#tripTable', root), '[data-pause]', 'click', (e, b) => tripControl(b.dataset.pause, 'pause', (t) => { t.status = 'paused'; Store.log('TRIP_PAUSED', 'trip', Store.route(t.route_id).name); }));
      SB.bind($('#tripTable', root), '[data-resume]', 'click', (e, b) => tripControl(b.dataset.resume, 'resume', (t) => { t.status = 'started'; Store.log('TRIP_RESUMED', 'trip', Store.route(t.route_id).name); }, SB.LT('Trip resumed','Trajet repris')));
      SB.bind($('#tripTable', root), '[data-end]', 'click', (e, b) => tripControl(b.dataset.end, 'end', (t) => { t.status = 'completed'; t.ended_at = new Date().toISOString(); t.progress = 1; t.speed = 0; Store.log('TRIP_ENDED', 'trip', Store.route(t.route_id).name); }, SB.LT('Trip ended','Trajet terminé')));
      SB.bind($('#tripTable', root), '[data-cancel]', 'click', async (e, b) => { const t = Store.trip(b.dataset.cancel); if (!t) return; const rn = Store.route(t.route_id); if (await SB.confirmDialog(SB.LT('Cancel trip','Annuler le trajet'), SB.LT('Cancel the scheduled trip on ','Annuler le trajet programmé sur ') + rn.name + SB.LT(' for ',' pour le ') + SB.fmtShort(t.service_date) + '?', SB.LT('Cancel trip','Annuler le trajet'), true)) tripControl(t.id, 'cancel', (x) => { x.status = 'cancelled'; x.ended_at = new Date().toISOString(); x.speed = 0; Store.log('TRIP_CANCELLED', 'trip', rn.name); }, SB.LT('Trip cancelled','Trajet annulé')); });
    };
    render();
  };

  function tripDetail(id) {
    const t = Store.trip(id); if (!t) return;
    const r = Store.route(t.route_id), b = Store.bus(t.bus_id), dr = Store.driver(t.driver_id);
    const students = SB.routeStudents(t.route_id);
    const timeline = r.stops.map((s, i) => {
      const st = SB.stopStatus(t, i);
      return '<li class="' + (st === 'passed' ? 'done' : st === 'current' ? 'current' : '') + '"><div class="tt">' + esc(s.name) + '</div><div class="td">' + SB.LT('Scheduled ','Programmé à ') + esc(s.scheduled_time) + (st === 'passed' ? SB.LT(' · passed',' · passé') : '') + '</div></li>';
    }).join('');
    const infoRows = [
      [SB.LT('Route','Trajet'), r.name],
      [SB.LT('Direction','Sens'), SB.LT(r.direction === 'to_school' ? 'To IUG (Douala)' : 'From IUG (Douala)', r.direction === 'to_school' ? 'Vers IUG (Douala)' : 'Depuis IUG (Douala)')],
      [SB.LT('Bus','Bus'), b.plate_no + (b.model ? ' · ' + b.model : '')],
      [SB.LT('Capacity','Capacité'), b.capacity + SB.LT(' seats',' places')],
      [SB.LT('Students on route','Élèves sur le trajet'), String(students.length)],
      [SB.LT('Driver','Conducteur'), dr ? dr.full_name + (dr.phone ? ' · ' + dr.phone : '') : '—'],
      [SB.LT('Started','Démarré'), t.started_at ? SB.fmtTime(t.started_at) : '—'],
      [SB.LT('Ended','Terminé'), t.ended_at ? SB.fmtTime(t.ended_at) : '—']
    ];
    const m = SB.modal(
      '<div class="modal-head"><div><h2>' + esc(r.name) + ' · ' + esc(b.plate_no) + '</h2><div class="sub muted small">' + SB.fmtDate(t.service_date) + SB.LT(' · Driver ',' · Conducteur ') + esc(dr ? dr.full_name : '—') + '</div></div><button class="icon-btn" data-close="1" aria-label="' + SB.LT('Close','Fermer') + '">' + SB.icon('x') + '</button></div>' +
      '<div class="modal-body"><div style="margin-bottom:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">' + SB.statusBadge(t.status) + '<span class="badge">' + esc(SB.LT(r.direction === 'to_school' ? 'To IUG (Douala)' : 'From IUG (Douala)', r.direction === 'to_school' ? 'Vers IUG (Douala)' : 'Depuis IUG (Douala)')) + '</span>' + (t.started_at ? '<span class="badge">' + SB.LT('Started ','Démarré à ') + SB.fmtTime(t.started_at) + '</span>' : '') + (t.ended_at ? '<span class="badge">' + SB.LT('Ended ','Terminé à ') + SB.fmtTime(t.ended_at) + '</span>' : '') + '</div>' +
      '<div class="grid grid-2"><div><h3 style="margin-bottom:8px">' + SB.LT('Stop timeline','Chronologie des arrêts') + '</h3><ul class="timeline">' + timeline + '</ul></div>' +
      '<div><h3 style="margin-bottom:8px">' + SB.LT('Trip info','Infos du trajet') + '</h3><div class="mini-list">' + infoRows.map(([k, v]) => '<div class="mini-item" style="padding:8px 11px"><div class="grow"><div class="sub">' + esc(k) + '</div><div class="title" style="font-size:.86rem">' + esc(v) + '</div></div></div>').join('') + '</div></div></div></div>' +
      '<div class="modal-foot"><button class="btn btn-outline" data-close="1">' + SB.LT('Close','Fermer') + '</button></div>', { wide: true });
    SB.bind(m, '[data-close]', 'click', () => SB.closeModal());
  }

  /* ==========================================================================
     ALERTS
     ========================================================================== */
  SB.views.alerts = function (root) {
    const d = Store.data;
    let filter = 'open';
    root.innerHTML = '<div class="card"><div class="toolbar"><div class="chip-row" id="alertChips"></div><span class="muted small" id="alertSummary" style="margin-left:auto"></span></div><div id="alertList"></div></div>';
    const render = () => {
      $('#alertChips').innerHTML = ['open', 'acknowledged', 'all'].map((f) => '<button class="chip ' + (filter === f ? 'active' : '') + '" data-f="' + f + '">' + trCap(f) + '</button>').join('');
      const list = d.alerts.filter((a) => filter === 'all' ? true : (filter === 'open' ? a.status === 'open' : a.status === 'acknowledged'));
      $('#alertSummary').textContent = list.length + SB.LT(' alert',' alerte') + (list.length === 1 ? '' : SB.LT('s','s'));
      const canAck = SB.can('alert.ack') || SB.can('track.view');
      $('#alertList').innerHTML = list.length ? '<div class="table-wrap"><table class="table stack"><thead><tr>,<th style="text-align:right">Action</th></tr></thead><tbody>' + list.map((a) => {
        const t = a.trip_id ? Store.trip(a.trip_id) : null; const r = t ? Store.route(t.route_id) : null;
        return '<tr><td data-label="' + SB.LT('Severity','Gravité') + '">' + SB.sevBadge(a.severity) + '</td><td data-label="' + SB.LT('Alert','Alerte') + '"><div class="primary-cell">' + esc(a.message) + '</div><div class="secondary-cell">' + esc(cap(a.type.replace(/_/g, ' '))) + '</div></td>' +
          '<td data-label="' + SB.LT('Route / Trip','Trajet') + '">' + (r ? esc(r.name) : '—') + '</td><td data-label="' + SB.LT('When','Quand') + '">' + SB.relTime(a.created_at) + '</td><td data-label="' + SB.LT('Status','Statut') + '">' + SB.statusBadge(a.status) + '</td>' +
          '<td data-label="' + SB.LT('Action','Action') + '" class="actions">' + (a.status === 'open' && canAck ? '<button class="btn btn-sm btn-primary" data-ack="' + a.id + '">' + SB.LT('Acknowledge','Confirmer') + '</button>' : '') + (a.status === 'open' && SB.can('incident.manage') ? '<button class="btn btn-sm btn-outline" data-inc="' + a.id + '">' + SB.LT('Create incident','Créer un incident') + '</button>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">' + SB.icon('circle-check') + '</div>' + SB.LT('No alerts in this view.','Aucune alerte dans cette vue.') + '</div>';
      SB.bind($('#alertChips', root), '[data-f]', 'click', (e, b) => { filter = b.dataset.f; render(); });
      SB.bind($('#alertList', root), '[data-ack]', 'click', async (e, b) => {
        const a = d.alerts.find((x) => x.id === b.dataset.ack); if (!a) return;
        const r = await Store.saveEntity('alerts.php', 'acknowledge', { id: a.id });
        if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
        if (r.local) { a.status = 'acknowledged'; a.acknowledged = true; a.acknowledged_at = new Date().toISOString(); Store.log('ALERT_ACKNOWLEDGED', 'alert', a.message); Store.save(); }
        else { await Store.refreshApiData(); }
        SB.toast(SB.LT('Alert acknowledged','Alerte confirmée'), 'success'); render(); SB.refreshBadges();
      });
      SB.bind($('#alertList', root), '[data-inc]', 'click', async (e, b) => {
        const a = d.alerts.find((x) => x.id === b.dataset.inc); if (!a) return;
        const type = cap(String(a.type).replace(/_/g, ' '));
        const r = await Store.saveEntity('incidents.php', 'create', { trip_id: a.trip_id || undefined, type, severity: a.severity || 'medium', description: a.message });
        if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
        if (r.local) { d.incidents.unshift({ id: SB.uid('inc'), trip_id: a.trip_id, type, severity: a.severity, status: 'open', description: a.message, created_at: new Date().toISOString() }); Store.log('INCIDENT_CREATED', 'incident', a.message); Store.save(); }
        else { await Store.refreshApiData(); }
        SB.toast(SB.LT('Incident created from alert','Incident créé à partir de l’alerte'), 'success');
      });
    };
    render();
  };

  /* ==========================================================================
     INCIDENTS
     ========================================================================== */
  SB.views.incidents = function (root) {
    const d = Store.data;
    let filter = 'all';
    const canManage = SB.can('incident.manage');
    root.innerHTML = '<div class="stack"><div class="page-head" style="margin-bottom:0"><p class="muted small">' + SB.LT('Incidents reported by drivers, dispatchers or generated from alerts.','Incidents signalés par les conducteurs, l’équipe de répartition ou générés à partir d’alertes.') + '</p>' + (canManage ? '<div class="actions"><button class="btn btn-primary btn-sm" id="newInc">' + SB.icon('plus') + ' Report incident</button></div>' : '') + '</div>' +
      '<div class="card"><div class="toolbar"><div class="chip-row" id="incChips"></div></div><div id="incList"></div></div></div>';

    const render = () => {
      $('#incChips').innerHTML = ['all', 'open', 'acknowledged', 'in_review', 'closed'].map((f) => '<button class="chip ' + (filter === f ? 'active' : '') + '" data-f="' + f + '">' + trCap(f) + '</button>').join('');
      const list = d.incidents.filter((i) => filter === 'all' || i.status === filter);
      $('#incList').innerHTML = list.length ? '<div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('Type','Type') + '</th><th>' + SB.LT('Severity','Gravité') + '</th><th>' + SB.LT('Trip / Route','Trajet') + '</th><th>' + SB.LT('Reported','Signalé le') + '</th><th>' + SB.LT('Status','Statut') + '</th><th style="text-align:right">' + SB.LT('Action','Action') + '</th></tr></thead><tbody>' + list.map((i) => {
        const t = i.trip_id ? Store.trip(i.trip_id) : null; const r = t ? Store.route(t.route_id) : null;
        return '<tr><td data-label="' + SB.LT('Type','Type') + '"><div class="primary-cell">' + esc(i.type) + '</div><div class="secondary-cell">' + esc(i.description || '') + '</div></td><td data-label="' + SB.LT('Severity','Gravité') + '">' + SB.sevBadge(i.severity) + '</td>' +
          '<td data-label="' + SB.LT('Trip / Route','Trajet') + '">' + (r ? esc(r.name) : '—') + '</td><td data-label="' + SB.LT('Reported','Signalé le') + '">' + SB.relTime(i.created_at) + '</td><td data-label="' + SB.LT('Status','Statut') + '">' + SB.statusBadge(i.status) + '</td>' +
          '<td data-label="' + SB.LT('Action','Action') + '" class="actions"><button class="btn btn-sm btn-outline" data-open="' + i.id + '">' + SB.LT('Open','Ouvrir') + '</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">' + SB.icon('triangle-alert') + '</div>' + SB.LT('No incidents in this view.','Aucun incident dans cette vue.') + '</div>';

      SB.bind($('#incChips', root), '[data-f]', 'click', (e, b) => { filter = b.dataset.f; render(); });
      SB.bind($('#incList', root), '[data-open]', 'click', (e, b) => openIncident(b.dataset.open));
    };

    function openIncident(id) {
      const inc = d.incidents.find((x) => x.id === id); if (!inc) return;
      const t = inc.trip_id ? Store.trip(inc.trip_id) : null; const r = t ? Store.route(t.route_id) : null;
      const next = { open: ['acknowledged', SB.LT('Acknowledge','Confirmer')], acknowledged: ['in_review', SB.LT('Move to review','Passer en examen')], in_review: ['closed', SB.LT('Close incident','Clore l’incident')], closed: [] }[inc.status] || [];
      const m = SB.modal('<div class="modal-head"><div><h2>' + esc(inc.type) + '</h2><div class="sub muted small">' + (r ? esc(r.name) + ' · ' : '') + SB.LT('Reported ','Signalé ') + SB.relTime(inc.created_at) + '</div></div><button class="icon-btn" data-close="1" aria-label="' + SB.LT('Close','Fermer') + '">' + SB.icon('x') + '</button></div>' +
        '<div class="modal-body"><div style="display:flex;gap:8px;margin-bottom:12px">' + SB.sevBadge(inc.severity) + SB.statusBadge(inc.status) + '</div><p style="color:var(--text-2)">' + esc(inc.description || SB.LT('No description provided.','Aucune description fournie.')) + '</p></div>' +
        '<div class="modal-foot"><button class="btn btn-outline" data-close="1">' + SB.LT('Close','Fermer') + '</button>' + (canManage && next.length ? '<button class="btn btn-primary" id="incNext">' + next[1] + '</button>' : '') + '</div>');
      SB.bind(m, '[data-close]', 'click', () => SB.closeModal());
      const btn = m.querySelector('#incNext');
      if (btn) btn.addEventListener('click', async () => { const r = await Store.saveEntity('incidents.php', 'update', { id: inc.id, status: next[0] }); if (r.ok === false) { SB.toast(r.error, 'warning'); return; } if (r.local) { inc.status = next[0]; if (next[0] === 'closed') inc.closed_at = new Date().toISOString(); Store.log('INCIDENT_' + next[0].toUpperCase(), 'incident', inc.type); Store.save(); } else { await Store.refreshApiData(); } SB.closeModal(); SB.toast(SB.LT('Incident updated','Incident mis à jour'), 'success'); render(); });
    }

    const newBtn = $('#newInc', root);
    if (newBtn) newBtn.addEventListener('click', () => {
      const trips = Store.todayTrips();
      const m = SB.modal('<div class="modal-head"><h2>' + SB.LT('Report incident','Signaler un incident') + '</h2><button class="icon-btn" data-close="1" aria-label="' + SB.LT('Close','Fermer') + '">' + SB.icon('x') + '</button></div>' +
        '<div class="modal-body"><div class="form-grid">' +
        '<div><label for="incType">' + SB.LT('Type','Type') + '</label><select id="incType"><option value="Traffic delay">' + SB.LT('Traffic delay','Retard dû au trafic') + '</option><option value="Vehicle issue">' + SB.LT('Vehicle issue','Problème de véhicule') + '</option><option value="Route deviation">' + SB.LT('Route deviation','Écart d’itinéraire') + '</option><option value="Discipline">' + SB.LT('Discipline','Discipline') + '</option><option value="Medical">' + SB.LT('Medical','Médical') + '</option><option value="Other">' + SB.LT('Other','Autre') + '</option></select></div>' +
        '<div><label for="incSev">' + SB.LT('Severity','Gravité') + '</label><select id="incSev"><option value="low">' + SB.LT('low','faible') + '</option><option value="medium" selected>' + SB.LT('medium','moyenne') + '</option><option value="high">' + SB.LT('high','élevée') + '</option><option value="critical">' + SB.LT('critical','critique') + '</option></select></div>' +
        '<div class="full"><label for="incTrip">' + SB.LT('Trip','Trajet') + '</label><select id="incTrip">' + trips.map((t) => '<option value="' + t.id + '">' + esc(Store.route(t.route_id).name + ' · ' + Store.bus(t.bus_id).plate_no) + '</option>').join('') + '</select></div>' +
        '<div class="full"><label for="incDesc">' + SB.LT('Description','Description') + '</label><textarea id="incDesc" placeholder="' + SB.LT('What happened?','Que s’est-il passé ?') + '"></textarea></div></div></div>' +
        '<div class="modal-foot"><button class="btn btn-outline" data-close="1">' + SB.LT('Cancel','Annuler') + '</button><button class="btn btn-primary" id="incSave">' + SB.LT('Report incident','Signaler un incident') + '</button></div>');
      SB.bind(m, '[data-close]', 'click', () => SB.closeModal());
      m.querySelector('#incSave').addEventListener('click', async () => {
        const type = m.querySelector('#incType').value, sev = m.querySelector('#incSev').value, desc = m.querySelector('#incDesc').value.trim();
        if (!desc) { SB.toast(SB.LT('Please add a short description','Veuillez ajouter une courte description'), 'warning'); return; }
        const tripId = m.querySelector('#incTrip').value;
        const r = await Store.saveEntity('incidents.php', 'create', { trip_id: tripId, type, severity: sev, description: desc });
        if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
        if (r.local) { d.incidents.unshift({ id: SB.uid('inc'), trip_id: tripId, type, severity: sev, status: 'open', description: desc, created_at: new Date().toISOString() }); Store.log('INCIDENT_CREATED', 'incident', type); Store.save(); }
        else { await Store.refreshApiData(); }
        SB.closeModal(); SB.toast(SB.LT('Incident reported','Incident signalé'), 'success'); render();
      });
    });
    render();
  };
})();

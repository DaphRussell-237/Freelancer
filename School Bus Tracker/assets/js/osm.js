/* ----- School Bus Tracker — OpenStreetMap API integration  ------ */
(function () {
  'use strict';

  const SB = (window.SB = window.SB || {});
  const CACHE_KEY = 'sbt_osm_v1';
  const NOMINATIM = 'https://nominatim.openstreetmap.org';
  const OSRM = 'https://router.project-osrm.org';
  // Douala, Cameroon bounding box (left, top, right, bottom) — keeps searches local.
  const DOUALA = { left: 9.58, top: 4.16, right: 9.94, bottom: 3.86 };
  const DOUALA_VIEWBOX = [DOUALA.left, DOUALA.top, DOUALA.right, DOUALA.bottom].join(',');

  /* ---------------- cache (in memory + localStorage) ---------------- */
  let mem = null;
  function readAll() {
    if (mem) return mem;
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      mem = c && typeof c === 'object' && c.routes && typeof c.routes === 'object' ? c : { routes: {} };
    } catch (e) { mem = { routes: {} }; }
    return mem;
  }
  function persist() {
    try {
      const r = readAll().routes, keys = Object.keys(r);
      if (keys.length > 60) { keys.sort((a, b) => (r[a].at || 0) - (r[b].at || 0)).slice(0, keys.length - 60).forEach((k) => delete r[k]); }
      localStorage.setItem(CACHE_KEY, JSON.stringify({ routes: r }));
    } catch (e) { /* storage blocked/full — cache stays in memory for this session */ }
  }

  /* ---------------- OSRM driving routes ---------------- */
  // Cache key = route id + stop coordinates, so editing a stop re-routes automatically.
  function signature(route) {
    return route.id + '|' + (route.stops || []).map((s) => (+s.lat).toFixed(5) + ',' + (+s.lng).toFixed(5)).join(';');
  }
  function cachedRoute(route) {
    if (!route || !route.stops || route.stops.length < 2) return null;
    const e = readAll().routes[signature(route)];
    return e && Array.isArray(e.geometry) && e.geometry.length >= 2 ? e : null;
  }

  const inflight = {};
  let queue = Promise.resolve(), lastStart = 0;
  const MIN_GAP_MS = 320; // be gentle with the public OSRM demo server

  function fetchRoute(route) {
    if (!route || !route.stops || route.stops.length < 2) return Promise.resolve(null);
    const hit = cachedRoute(route);
    if (hit) return Promise.resolve(hit);
    const sig = signature(route);
    if (inflight[sig]) return inflight[sig];
    const coords = route.stops.map((s) => (+s.lng).toFixed(5) + ',' + (+s.lat).toFixed(5)).join(';');
    const url = OSRM + '/route/v1/driving/' + coords + '?overview=full&geometries=geojson&alternatives=false&steps=false';
    const p = new Promise((resolve) => {
      const go = () => fetch(url, { headers: { Accept: 'application/json' } })
        .then((r) => { if (!r.ok) throw new Error('OSRM HTTP ' + r.status); return r.json(); })
        .then((j) => {
          const rt = j && j.code === 'Ok' && j.routes && j.routes[0];
          const cs = rt && rt.geometry && rt.geometry.coordinates;
          if (!Array.isArray(cs) || cs.length < 2) throw new Error('No driving route returned');
          const entry = {
            geometry: cs.map((c) => [+(+c[1]).toFixed(5), +(+c[0]).toFixed(5)]), // [lng,lat] → [lat,lng]
            distance: Math.round(rt.distance || 0), duration: Math.round(rt.duration || 0),
            legs: (rt.legs || []).map((l) => ({ distance: Math.round(l.distance || 0), duration: Math.round(l.duration || 0) })),
            at: Date.now()
          };
          readAll().routes[sig] = entry; persist();
          resolve(entry);
        })
        .catch(() => resolve(null)); // offline / rate-limited → the map keeps the straight stop-to-stop line
      queue = queue.then(() => new Promise((res) => {
        const wait = Math.max(0, MIN_GAP_MS - (Date.now() - lastStart));
        setTimeout(() => { lastStart = Date.now(); res(); }, wait);
      })).then(go);
    });
    inflight[sig] = p.then((r) => { delete inflight[sig]; return r; });
    return inflight[sig];
  }

  /* ---------------- geometry helpers ---------------- */
  function haversine(a, b) {
    const R = 6371000, toRad = Math.PI / 180;
    const dLat = (b[0] - a[0]) * toRad, dLng = (b[1] - a[1]) * toRad;
    const s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * toRad) * Math.cos(b[0] * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(s));
  }
  function cumulative(geometry) {
    const cum = [0];
    for (let i = 1; i < geometry.length; i++) cum.push(cum[i - 1] + haversine(geometry[i - 1], geometry[i]));
    return cum;
  }
  // Length of the driven road route in metres (null when not routed yet).
  function routeDistance(route) {
    const e = cachedRoute(route); if (!e) return null;
    const cum = cumulative(e.geometry);
    return cum[cum.length - 1] || null;
  }
  // Position of a bus at route progress (0..1). Each stop-to-stop leg owns an equal
  // share of progress (matching SB.stopStatus), and the bus follows the road between them.
  function routePoint(route, progress) {
    const e = cachedRoute(route); if (!e) return null;
    const g = e.geometry, legs = route.stops.length - 1;
    if (legs < 1) return null;
    const p = Math.max(0, Math.min(1, +progress || 0));
    const u = p * legs;
    let leg = Math.floor(u); if (leg >= legs) leg = legs - 1;
    const k = u - leg;
    const cum = cumulative(g), total = cum[cum.length - 1];
    if (!total) return null;
    // Prefer OSRM's own leg lengths so progress follows real distances; fall back to equal shares.
    const w = e.legs && e.legs.length === legs ? e.legs.map((l) => l.distance || 0) : null;
    const sumW = w ? w.reduce((a, b) => a + b, 0) : 0;
    let lo = leg / legs, hi = (leg + 1) / legs;
    if (w && sumW > 0) { let acc = 0; for (let i = 0; i < leg; i++) acc += w[i] / sumW; lo = acc; hi = acc + w[leg] / sumW; }
    const target = total * (lo + (hi - lo) * k);
    let i = 1; while (i < g.length - 1 && cum[i] < target) i++;
    const seg = cum[i] - cum[i - 1] || 1e-9;
    const t = Math.max(0, Math.min(1, (target - cum[i - 1]) / seg));
    return { lat: g[i - 1][0] + (g[i][0] - g[i - 1][0]) * t, lng: g[i - 1][1] + (g[i][1] - g[i - 1][1]) * t, index: leg, routed: true };
  }

  /* ---------------- Nominatim place search ---------------- */
  let lastSearch = 0;
  // Resolves to an array of { name, label, lat, lng, type } ([] = no match, null = service unavailable).
  function search(query, opts) {
    opts = opts || {};
    const q = String(query || '').trim();
    if (q.length < 2) return Promise.resolve([]);
    const wait = Math.max(0, 1100 - (Date.now() - lastSearch)); // Nominatim policy: max 1 request per second
    return new Promise((resolve) => {
      setTimeout(() => {
        lastSearch = Date.now();
        const bb = opts.viewbox || DOUALA_VIEWBOX;
        const params = 'format=jsonv2&addressdetails=1&limit=' + (opts.limit || 6) + '&countrycodes=cm&viewbox=' + bb + '&bounded=1&accept-language=en&q=' + encodeURIComponent(q);
        fetch(NOMINATIM + '/search?' + params, { headers: { Accept: 'application/json' } })
          .then((r) => { if (!r.ok) throw new Error('Nominatim HTTP ' + r.status); return r.json(); })
          .then((list) => resolve((Array.isArray(list) ? list : []).map((x) => ({
            name: x.name || String(x.display_name || '').split(',')[0].trim(),
            label: x.display_name || x.name || '',
            lat: +x.lat, lng: +x.lon, type: x.addresstype || x.type || ''
          })).filter((x) => isFinite(x.lat) && isFinite(x.lng))))
          .catch(() => resolve(null));
      }, wait);
    });
  }

  SB.OSM = {
    search: search,
    fetchRoute: fetchRoute,
    cachedRoute: cachedRoute,
    routePoint: routePoint,
    routeDistance: routeDistance,
    isInDouala: (lat, lng) => lat >= DOUALA.bottom && lat <= DOUALA.top && lng >= DOUALA.left && lng <= DOUALA.right,
    clearCache: () => { mem = { routes: {} }; try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* ignore */ } },
    cacheKey: CACHE_KEY,
    endpoints: { nominatim: NOMINATIM, osrm: OSRM }
  };
})();

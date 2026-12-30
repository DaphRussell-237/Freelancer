/* API client — talks to api/*.php with Bearer-token session tokens.
   Multi-session: each signed-in account keeps its own token slot in
   localStorage (sbt_slots_v1), so admin/driver/student can all stay
   signed in on the same browser and be switched between instantly.
   The "active" account for this tab is sessionStorage sbt_active_slot,
   so two tabs can even run different accounts at once. */
(function () {
  const SB = (window.SB = window.SB || {});
  const SLOT_KEY = 'sbt_slots_v1';
  const ACTIVE_KEY = 'sbt_active_slot';
  const LEGACY_TOKEN = 'sbt_api_token';
  const LEGACY_REMEMBER = 'sbt_api_remember';
  const SESSION_KEY = 'sbt_session';

  function loadSlots() {
    try { const s = JSON.parse(localStorage.getItem(SLOT_KEY) || 'null'); if (s && typeof s === 'object' && !Array.isArray(s)) return s; } catch (e) { /* ignore */ }
    return {};
  }
  function saveSlots(m) { try { localStorage.setItem(SLOT_KEY, JSON.stringify(m)); } catch (e) { /* storage unavailable */ } }

  function normEmail(email) { return String(email || '').trim().toLowerCase(); }

  function activeSlotKey() {
    try { return sessionStorage.getItem(ACTIVE_KEY) || ''; } catch (e) { return ''; }
  }
  function setActiveSlotKey(key) {
    try { if (key) sessionStorage.setItem(ACTIVE_KEY, key); else sessionStorage.removeItem(ACTIVE_KEY); } catch (e) { /* ignore */ }
  }

  // Migrate a legacy single-token login (pre-multi-session) into a slot so
  // existing "Remember me" logins survive the upgrade.
  function migrateLegacy() {
    try {
      const legacy = sessionStorage.getItem(LEGACY_TOKEN) || localStorage.getItem(LEGACY_TOKEN) || '';
      const sess = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      const slots = loadSlots();
      if (legacy && sess && sess.user && sess.user.email && !slots[normEmail(sess.user.email)]) {
        slots[normEmail(sess.user.email)] = { token: legacy, user: sess.user, expires_at: sess.expires_at || null, at: Date.now() };
        saveSlots(slots);
      }
    } catch (e) { /* ignore */ }
  }

  function readToken() {
    migrateLegacy();
    const slots = loadSlots();
    const active = activeSlotKey();
    if (active && slots[active] && slots[active].token) return slots[active].token;
    // Fall back to the most recently used slot.
    const keys = Object.keys(slots).sort((a, b) => (slots[b].at || 0) - (slots[a].at || 0));
    if (keys.length && slots[keys[0]].token) return slots[keys[0]].token;
    try { return sessionStorage.getItem(LEGACY_TOKEN) || localStorage.getItem(LEGACY_TOKEN) || ''; } catch (e) { return ''; }
  }
  function readSlots() { migrateLegacy(); return loadSlots(); }
  function activeSlot() {
    const slots = loadSlots(); const active = activeSlotKey();
    if (active && slots[active]) return Object.assign({ key: active }, slots[active]);
    const keys = Object.keys(slots).sort((a, b) => (slots[b].at || 0) - (slots[a].at || 0));
    return keys.length ? Object.assign({ key: keys[0] }, slots[keys[0]]) : null;
  }

  function storeSlot(email, token, user, expiresAt, remember) {
    const key = normEmail(email); if (!key || !token) return;
    const slots = loadSlots();
    slots[key] = { token, user: user || null, expires_at: expiresAt || null, at: Date.now(), remember: !!remember };
    saveSlots(slots);
    setActiveSlotKey(key);
    // Keep legacy keys in sync for any old code path, and honour tab-vs-remember scope loosely.
    try { sessionStorage.setItem(LEGACY_TOKEN, token); localStorage.setItem(LEGACY_TOKEN, token); localStorage.setItem(LEGACY_REMEMBER, remember ? '1' : '0'); } catch (e) { /* ignore */ }
  }

  function removeSlot(email) {
    const key = normEmail(email); const slots = loadSlots();
    if (slots[key]) delete slots[key];
    saveSlots(slots);
    if (activeSlotKey() === key) setActiveSlotKey(null);
    try { sessionStorage.removeItem(LEGACY_TOKEN); localStorage.removeItem(LEGACY_TOKEN); localStorage.removeItem(LEGACY_REMEMBER); } catch (e) { /* ignore */ }
  }

  function clearToken() {
    // Clear only the ACTIVE slot (the one that just failed/expired), not all accounts.
    const slot = activeSlot();
    const slots = loadSlots();
    try {
      if (slot && slot.key) { delete slots[slot.key]; saveSlots(slots); }
      sessionStorage.removeItem(LEGACY_TOKEN); localStorage.removeItem(LEGACY_TOKEN);
      localStorage.removeItem(LEGACY_REMEMBER); localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(ACTIVE_KEY);
    } catch (e) { /* ignore */ }
  }

  async function request(path, opts) {
    opts = opts || {};
    const headers = Object.assign({ 'Accept': 'application/json' }, opts.headers || {});
    const token = opts.token !== undefined ? opts.token : readToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    const init = { method: opts.method || 'GET', headers };
    if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.json);
    } else if (opts.body !== undefined) { init.body = opts.body; }
    let res;
    try { res = await fetch(path, init); }
    catch (e) { const err = new Error('Network error — cannot reach the server.'); err.code = 'network'; err.cause = e; throw err; }
    let data = null;
    const text = await res.text();
    if (text) { try { data = JSON.parse(text); } catch (e) { data = null; } }
    if (res.status === 401 && opts.session !== false) {
      clearToken();
      if (!SB.state || !SB.state._loggingOut) { try { location.replace('index.php'); } catch (e) { /* ignore */ } }
    }
    if (!res.ok) { const err = new Error((data && data.error) || ('Request failed (' + res.status + ')')); err.status = res.status; err.data = data; throw err; }
    return data || {};
  }

  function qs(params) {
    const parts = [];
    Object.keys(params || {}).forEach((k) => { const v = params[k]; if (v !== undefined && v !== null && v !== '') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); });
    return parts.length ? '?' + parts.join('&') : '';
  }

  const api = {
    request,
    get(path, params) { return request('api/' + path.replace(/^\//, '') + qs(params)); },
    post(path, json) { return request('api/' + path.replace(/^\//, ''), { method: 'POST', json }); },
    token: readToken,
    hasToken() { return !!readToken(); },
    // --- multi-session API ---
    slots: readSlots,
    activeSlot,
    switchTo(email) { const key = normEmail(email); const slots = loadSlots(); if (!slots[key]) return false; setActiveSlotKey(key); slots[key].at = Date.now(); saveSlots(slots); try { localStorage.setItem(SESSION_KEY, JSON.stringify({ user: slots[key].user })); } catch (e) { /* ignore */ } return true; },
    signOutSlot(email) { removeSlot(email); },
    clearAllSlots() { try { localStorage.removeItem(SLOT_KEY); localStorage.removeItem(LEGACY_TOKEN); localStorage.removeItem(LEGACY_REMEMBER); localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(LEGACY_TOKEN); sessionStorage.removeItem(ACTIVE_KEY); } catch (e) { /* ignore */ } },
    // Legacy single-token helpers kept for compatibility.
    setToken(token, remember) { const slot = activeSlot(); storeSlot(slot && slot.user ? slot.user.email : '', token, slot ? slot.user : null, null, remember); },
    clearToken,

    async login(email, password, remember) {
      const data = await request('api/auth.php?action=login', { method: 'POST', json: { email, password }, session: false });
      if (!data.session || !data.session.token) throw new Error('Server did not return a session token.');
      const u = data.user || {};
      const user = { id: u.id, full_name: u.name || u.full_name, email: u.email || email, role_code: u.role, role: u.role, school_id: u.school_id, must_change_password: !!u.must_change_password };
      storeSlot(email, data.session.token, user, data.session.expires_at, remember);
      try { localStorage.setItem(SESSION_KEY, JSON.stringify({ user })); } catch (e) { /* ignore */ }
      return { user, token: data.session.token, expires_at: data.session.expires_at };
    },
    async me() { return request('api/auth.php?action=me'); },
    async logout() {
      const token = readToken(); const slot = activeSlot();
      if (token) { try { await request('api/auth.php?action=logout', { method: 'POST', json: {}, session: false, token }); } catch (e) { /* server session may already be gone */ } }
      clearToken();
      return slot;
    },
    async logoutSlot(email) {
      const slots = loadSlots(); const key = normEmail(email); const slot = slots[key];
      if (slot && slot.token) { try { await request('api/auth.php?action=logout', { method: 'POST', json: {}, session: false, token: slot.token }); } catch (e) { /* ignore */ } }
      removeSlot(email);
    },
    async changePassword(current, next) {
      const data = await request('api/auth.php?action=change_password', { method: 'POST', json: { current_password: current, new_password: next } });
      if (data.session && data.session.token) { const slot = activeSlot(); const email = slot && slot.user ? slot.user.email : ''; const user = slot ? slot.user : null; if (user) user.must_change_password = false; storeSlot(email, data.session.token, user, data.session.expires_at, slot ? slot.remember : true); }
      return data;
    },
    async requestReset(email) { return request('api/auth.php?action=request_reset', { method: 'POST', json: { email }, session: false }); },
    async resetPassword(token, newPassword) { return request('api/auth.php?action=reset', { method: 'POST', json: { token, new_password: newPassword }, session: false }); },
    async dashboard() { return request('api/dashboard.php'); },
    async list(file, params) { return request('api/' + file.replace(/^\//, '') + qs(Object.assign({ action: 'list' }, params || {}))); },
    async call(file, action, json, params) { return request('api/' + file.replace(/^\//, '') + qs(Object.assign({ action }, params || {})), { method: 'POST', json: json || {} }); }
  };

  SB.api = api;
})();

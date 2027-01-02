/* ==========================================================================
   School Bus Tracker — administration module
   Buses · Drivers · Routes & Stops · Students · Users ·
   Reports · Audit log · Settings
   ========================================================================== */
(function () {
  'use strict';
  const SB = window.SB, $ = SB.$, esc = SB.esc, Store = SB.Store, cap = SB.cap;
  // University label: "BSc Computer Science · Level 200 · IUG-2026001" (legacy Grade shown only if no programme/level yet)
  function stuLabel(s) { if (!s) return ''; const p = []; if (s.programme) p.push(s.programme); if (s.study_level) p.push(SB.LT('Level ','Niveau ') + s.study_level); if (!p.length && s.grade != null) p.push(SB.LT('Grade ','Niveau ') + s.grade); if (s.admission_no) p.push(s.admission_no); return p.join(' \u00b7 '); }
  SB.views = SB.views || {};

  /* ---------------- reusable form modal ---------------- */
  function formModal(title, fields, values, onSubmit, wide) {
    values = values || {};
    const body = fields.map((f) => {
      const v = values[f.name] != null ? values[f.name] : (f.def != null ? f.def : '');
      const id = 'fm_' + f.name;
      if (f.type === 'checkbox') {
        const checked = v === true || v === 1 || v === '1' ? ' checked' : '';
        return '<div class="full"><label class="check" for="' + id + '"><input type="checkbox" id="' + id + '"' + checked + '> ' + esc(f.label) + '</label>' + (f.hint ? '<div class="small muted" style="margin-left:22px">' + esc(f.hint) + '</div>' : '') + '</div>';
      }
      let input;
      if (f.type === 'select') {
        input = '<select id="' + id + '">' + (f.options || []).map((o) => { const val = typeof o === 'string' ? o : o.value; const lab = typeof o === 'string' ? (SB.lang&&SB.lang.isFr() ? ({active:'Actif',inactive:'Inactif',maintenance:'Maintenance',retired:'Retiré',suspended:'Suspendu',invited:'Invité',cancelled:'Annulé',scheduled:'Planifié',started:'Démarré',paused:'En pause',pending:'En attente',reserved:'Réservé',occupied:'Occupé',available:'Disponible',expired:'Expiré'}[o]||cap(o)) : cap(o)) : o.label; return '<option value="' + esc(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join('') + '</select>';
      } else if (f.type === 'textarea') {
        input = '<textarea id="' + id + '" placeholder="' + esc(f.placeholder || '') + '">' + esc(v) + '</textarea>';
      } else if (f.type === 'color') {
        input = '<input type="color" id="' + id + '" value="' + esc(v || '#2563eb') + '" style="height:40px;padding:3px;width:100%">';
      } else {
        input = '<input type="' + (f.type || 'text') + '" id="' + id + '" value="' + esc(v) + '" placeholder="' + esc(f.placeholder || '') + '"' + (f.min != null ? ' min="' + f.min + '"' : '') + (f.max != null ? ' max="' + f.max + '"' : '') + (f.step ? ' step="' + f.step + '"' : '') + '>';
      }
      return '<div class="' + (f.full || f.type === 'textarea' ? 'full' : '') + '"><label for="' + id + '">' + esc(f.label) + (f.required ? ' *' : '') + '</label>' + input + (f.hint ? '<div class="small muted" style="margin-top:3px">' + esc(f.hint) + '</div>' : '') + '</div>';
    }).join('');
    const m = SB.modal(
      '<div class="modal-head"><h2>' + esc(title) + '</h2><button class="icon-btn" data-close="1" aria-label="' + SB.LT('Close','Fermer') + '">' + SB.icon('x') + '</button></div>' +
      '<div class="modal-body"><div class="form-grid">' + body + '</div></div>' +
      '<div class="modal-foot"><button class="btn btn-outline" data-close="1">' + SB.LT('Cancel','Annuler') + '</button><button class="btn btn-primary" id="fmSave">' + SB.LT('Save','Enregistrer') + '</button></div>', { wide: !!wide });
    SB.bind(m, '[data-close]', 'click', () => SB.closeModal());
    m.querySelector('#fmSave').addEventListener('click', () => {
      const out = {};
      for (const f of fields) {
        const el = m.querySelector('#fm_' + f.name); if (!el) continue;
        if (f.type === 'checkbox') out[f.name] = el.checked;
        else if (f.type === 'number') out[f.name] = el.value === '' ? null : Number(el.value);
        else out[f.name] = el.value.trim ? el.value.trim() : el.value;
        if (f.required && (out[f.name] === '' || out[f.name] == null)) { SB.toast(f.label + SB.LT(' is required',' est requis'), 'warning'); el.focus(); return; }
      }
      onSubmit(out);
    });
    return m;
  }
  SB.formModal = formModal;

  function exportCsv(filename, headers, rows) {
    const csv = [headers].concat(rows).map((r) => r.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  SB.exportCsv = exportCsv;

  /* ==========================================================================
     BUSES
     ========================================================================== */
  SB.views.buses = function (root) {
    const d = Store.data; const canManage = SB.can('bus.manage');
    root.innerHTML = '<div class="card"><div class="toolbar"><div class="search"><input type="search" id="busSearch" placeholder="' + SB.LT('Search plate, model, device…','Rechercher plaque, modèle, appareil…') + '" aria-label="' + SB.LT('Search buses','Rechercher des bus') + '"></div>' + (canManage ? '<button class="btn btn-primary btn-sm" id="addBus">' + SB.icon('plus') + ' ' + SB.LT('Add bus','Ajouter un bus') + '</button>' : '') + '</div><div id="busTable"></div></div>';
    const render = (q) => {
      q = (q || '').toLowerCase();
      const list = d.buses.filter((b) => !q || (b.plate_no + ' ' + (b.model || '') + ' ' + (b.gps_device_id || '') + ' ' + b.status).toLowerCase().includes(q));
      $('#busTable', root).innerHTML = list.length ? '<div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('Bus','Bus') + '</th><th>' + SB.LT('Capacity','Capacité') + '</th><th>' + SB.LT('GPS device','Appareil GPS') + '</th><th>' + SB.LT('Insurance','Assurance') + '</th><th>' + SB.LT('Inspection','Inspection') + '</th><th>' + SB.LT('Status','Statut') + '</th><th style="text-align:right">' + SB.LT('Actions','Actions') + '</th></tr></thead><tbody>' + list.map((b) => {
        const insDays = Math.ceil((new Date(b.insurance_expiry) - Date.now()) / 86400000), inspDays = Math.ceil((new Date(b.inspection_expiry) - Date.now()) / 86400000);
        return '<tr><td data-label="' + SB.LT('Bus','Bus') + '"><div class="primary-cell">' + esc(b.plate_no) + '</div><div class="secondary-cell">' + esc(b.model || '—') + '</div></td>' +
          '<td data-label="' + SB.LT('Capacity','Capacité') + '">' + b.capacity + SB.LT(' seats',' sièges') + '</td><td data-label="' + SB.LT('GPS device','Appareil GPS') + '">' + esc(b.gps_device_id || '—') + '</td>' +
          '<td data-label="' + SB.LT('Insurance','Assurance') + '"><span class="badge badge-' + (insDays < 30 ? 'warning' : 'success') + '">' + SB.fmtShort(b.insurance_expiry) + '</span></td>' +
          '<td data-label="' + SB.LT('Inspection','Inspection') + '"><span class="badge badge-' + (inspDays < 0 ? 'danger' : inspDays < 30 ? 'warning' : 'success') + '">' + SB.fmtShort(b.inspection_expiry) + '</span></td>' +
          '<td data-label="' + SB.LT('Status','Statut') + '">' + SB.statusBadge(b.status) + '</td><td data-label="' + SB.LT('Actions','Actions') + '" class="actions">' +
          (canManage ? '<button class="btn btn-sm btn-outline" data-edit="' + b.id + '">' + SB.LT('Edit','Modifier') + '</button><button class="btn btn-sm btn-ghost" data-del="' + b.id + '" style="color:var(--danger)">' + SB.LT(SB.LT('Delete','Supprimer'),'Supprimer') + '</button>' : '<span class="muted small">' + SB.LT('View only','Lecture seule') + '</span>') +
          '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">' + SB.icon('bus') + '</div>' + SB.LT('No buses match your search.','Aucun bus ne correspond à votre recherche.') + '</div>';

      const add = $('#addBus', root); if (add) add.addEventListener('click', () => openForm());
      SB.bind($('#busTable', root), '[data-edit]', 'click', (e, b) => openForm(d.buses.find((x) => x.id === b.dataset.edit)));
      SB.bind($('#busTable', root), '[data-del]', 'click', async (e, b) => { const bus = Store.bus(b.dataset.del); if (await SB.confirmDialog(SB.LT('Delete bus','Supprimer le bus'), SB.LT('Delete ','Supprimer ') + bus.plate_no + SB.LT('? This cannot be undone.',' ? Cette action est irréversible.'), SB.LT('Delete','Supprimer'), true)) { const r = await Store.saveEntity('buses.php', 'delete', { id: bus.id }); if (r.ok === false) { SB.toast(r.error, 'warning'); return; } if (r.local) { d.buses = d.buses.filter((x) => x.id !== bus.id); Store.log('BUS_DELETED', 'bus', bus.plate_no); Store.save(); } else { bus._gone = true; await Store.refreshApiData(); d.buses = d.buses.filter((x) => x.id !== bus.id); } SB.toast(SB.LT('Bus deleted','Bus supprimé'), 'success'); render($('#busSearch', root).value); } });
    };
    const openForm = (bus) => {
      formModal(bus ? SB.LT('Edit bus','Modifier le bus') : SB.LT('Add bus','Ajouter un bus'), [
        { name: 'plate_no', label: SB.LT('Plate number','Numéro d’immatriculation'), required: true, placeholder: 'LT 1234 AB' },
        { name: 'model', label: SB.LT('Model','Modèle'), placeholder: 'Volvo 9400' },
        { name: 'capacity', label: SB.LT('Capacity (seats)','Capacité (sièges)'), type: 'number', required: true, min: 1, def: 40 },
        { name: 'status', label: SB.LT('Status','Statut'), type: 'select', options: ['active', 'maintenance', 'retired'], def: 'active' },
        { name: 'gps_device_id', label: SB.LT('GPS device ID','ID de l’appareil GPS'), placeholder: 'GPS-1006' },
        { name: 'insurance_expiry', label: SB.LT('Insurance expiry','Expiration de l’assurance'), type: 'date' },
        { name: 'inspection_expiry', label: SB.LT('Inspection expiry','Expiration du contrôle technique'), type: 'date' }
      ], bus || {}, async (v) => {
        const payload = Object.assign({}, v, bus ? { id: bus.id } : {});
        const r = await Store.saveEntity('buses.php', bus ? 'update' : 'create', payload);
        if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
        if (r.local) {
          if (bus) { Object.assign(bus, v); Store.log('BUS_UPDATED', 'bus', v.plate_no); }
          else { d.buses.push(Object.assign({ id: SB.uid('bus') }, v)); Store.log('BUS_CREATED', 'bus', v.plate_no); }
          Store.save();
        } else { await Store.refreshApiData(); }
        SB.closeModal(); SB.toast(bus ? SB.LT('Bus updated','Bus mis à jour') : SB.LT('Bus added','Bus ajouté'), 'success'); render($('#busSearch', root).value);
      });
    };
    render('');
    $('#busSearch', root).addEventListener('input', (e) => render(e.target.value));
  };

  /* ==========================================================================
     DRIVERS
     ========================================================================== */
  SB.views.drivers = function (root) {
    const d = Store.data; const canManage = SB.can('driver.manage');
    root.innerHTML = '<div class="card"><div class="toolbar"><div class="search"><input type="search" id="drvSearch" placeholder="' + SB.LT('Search driver, licence, bus…','Rechercher chauffeur, permis, bus…') + '" aria-label="' + SB.LT('Search drivers','Rechercher des chauffeurs') + '"></div>' + (canManage ? '<button class="btn btn-primary btn-sm" id="addDrv">' + SB.icon('plus') + ' ' + SB.LT('Add driver','Ajouter un chauffeur') + '</button>' : '') + '</div><div id="drvTable"></div></div>';
    const render = (q) => {
      q = (q || '').toLowerCase();
      const list = d.drivers.filter((x) => !q || (x.full_name + ' ' + x.license_no + ' ' + (x.phone || '')).toLowerCase().includes(q));
      $('#drvTable', root).innerHTML = list.length ? '<div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('Driver','Chauffeur') + '</th><th>' + SB.LT('Licence','Permis') + '</th><th>' + SB.LT(SB.LT('Assigned bus','Bus assigné'),'Bus assigné') + '</th><th>' + SB.LT('Status','Statut') + '</th><th style="text-align:right">' + SB.LT('Actions','Actions') + '</th></tr></thead><tbody>' + list.map((dr) => {
        const days = Math.ceil((new Date(dr.license_expiry) - Date.now()) / 86400000);
        const bus = dr.assigned_bus_id ? Store.bus(dr.assigned_bus_id) : null;
        return '<tr><td data-label="' + SB.LT('Driver','Chauffeur') + '"><div class="primary-cell">' + esc(dr.full_name) + '</div><div class="secondary-cell">' + esc(dr.phone || '—') + '</div></td>' +
          '<td data-label="' + SB.LT('Licence','Permis') + '"><div class="primary-cell">' + esc(dr.license_no) + '</div><div class="secondary-cell"><span class="badge badge-' + (days < 0 ? 'danger' : days < 30 ? 'warning' : 'success') + '">' + esc(dr.license_expiry) + (days < 30 ? ' · ' + (days < 0 ? SB.LT('expired','expiré') : days + SB.LT('d left',' j restants')) : '') + '</span></div></td>' +
          '<td data-label="' + SB.LT(SB.LT('Assigned bus','Bus assigné'),'Bus assigné') + '">' + (bus ? esc(bus.plate_no) : '<span class="muted">' + SB.LT(SB.LT('Unassigned','Non assigné'),'Non assigné') + '</span>') + '</td><td data-label="' + SB.LT('Status','Statut') + '">' + SB.statusBadge(dr.status) + '</td>' +
          '<td data-label="' + SB.LT('Actions','Actions') + '" class="actions">' + (canManage ? '<button class="btn btn-sm btn-outline" data-edit="' + dr.id + '">' + SB.LT('Edit','Modifier') + '</button>' : '<span class="muted small">' + SB.LT('View only','Lecture seule') + '</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">' + SB.icon('contact-round') + '</div>' + SB.LT('No drivers match your search.','Aucun chauffeur ne correspond à votre recherche.') + '</div>';
      const add = $('#addDrv', root); if (add) add.addEventListener('click', () => openForm());
      SB.bind($('#drvTable', root), '[data-edit]', 'click', (e, b) => openForm(d.drivers.find((x) => x.id === b.dataset.edit)));
    };
    const openForm = (dr) => {
      formModal(dr ? SB.LT('Edit driver','Modifier le chauffeur') : SB.LT('Add driver','Ajouter un chauffeur'), [
        { name: 'full_name', label: SB.LT('Full name','Nom complet'), required: true },
        { name: 'phone', label: SB.LT('Phone','Téléphone'), type: 'tel', placeholder: '+237 6xx xxx xxx' },
        { name: 'license_no', label: SB.LT('Licence number','Numéro de permis'), required: true },
        { name: 'license_expiry', label: SB.LT('Licence expiry','Expiration du permis'), type: 'date', required: true },
        { name: 'assigned_bus_id', label: SB.LT('Assigned bus','Bus assigné'), type: 'select', options: [{ value: '', label: SB.LT('Unassigned','Non assigné') }].concat(d.buses.map((b) => ({ value: b.id, label: b.plate_no + ' · ' + (b.model || '') }))) },
        { name: 'status', label: SB.LT('Status','Statut'), type: 'select', options: ['active', 'inactive'], def: 'active' }
      ], dr ? Object.assign({}, dr, { assigned_bus_id: dr.assigned_bus_id || '' }) : {}, async (v) => {
        if (v.assigned_bus_id === '') v.assigned_bus_id = null;
        const payload = Object.assign({}, v, dr ? { id: dr.id } : {});
        const r = await Store.saveEntity('drivers.php', dr ? 'update' : 'create', payload);
        if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
        if (r.local) {
          if (dr) { Object.assign(dr, v); Store.log('DRIVER_UPDATED', 'driver', v.full_name); }
          else { d.drivers.push(Object.assign({ id: SB.uid('drv') }, v)); Store.log('DRIVER_CREATED', 'driver', v.full_name); }
          Store.save();
        } else { await Store.refreshApiData(); }
        SB.closeModal(); SB.toast(dr ? SB.LT('Driver updated','Chauffeur mis à jour') : SB.LT('Driver added','Chauffeur ajouté'), 'success'); render($('#drvSearch', root).value);
      });
    };
    render('');
    $('#drvSearch', root).addEventListener('input', (e) => render(e.target.value));
  };

  /* ==========================================================================
     ROUTES & STOPS
     ========================================================================== */
  SB.views.routes = function (root) {
    const d = Store.data; const canManage = SB.can('route.manage');
    render();
    function render() {
      root.innerHTML = '<div class="stack">' +
        '<div class="page-head" style="margin-bottom:0"><p class="muted small">' + d.routes.length + SB.LT(' routes · ',' trajets · ') + d.routes.reduce((n, r) => n + (r.stops ? r.stops.length : 0), 0) + SB.LT(' stops',' arrêts') + '</p>' + (canManage ? '<div class="actions"><button class="btn btn-primary btn-sm" id="addRoute">' + SB.icon('plus') + ' ' + SB.LT('Add route','Ajouter un trajet') + '</button></div>' : '') + '</div>' +
        '<div class="grid grid-2">' + d.routes.map((r) => {
          const students = SB.routeStudents(r.id).length;
          return '<div class="card"><div class="card-head"><div><h2><span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + r.color + '"></span> ' + esc(r.name) + '</h2>' +
            '<div class="sub">' + esc(r.direction === 'to_school' ? SB.LT('To IUG (Douala)','Vers IUG (Douala)') : SB.LT('From IUG (Douala)','De IUG (Douala)')) + ' · ' + (r.stops ? r.stops.length : 0) + SB.LT(' stops · ',' arrêts · ') + students + SB.LT(' students',' étudiants') + '</div></div>' +
            '<span class="badge badge-soft">' + r.geofence_radius_m + SB.LT(' m geofence',' m de géorepérage') + '</span></div>' +
            '<div class="card-body flush"><ul class="timeline" style="padding:16px 18px 6px">' + (r.stops || []).map((s, i) => '<li><div class="tt">' + esc(s.name) + '</div><div class="td">' + esc(s.scheduled_time || '—') + ' · ' + (Number(s.lat) || 0).toFixed(4) + ', ' + (Number(s.lng) || 0).toFixed(4) + '</div></li>').join('') + '</ul></div>' +
            '<div class="card-foot">' + (canManage ? '<button class="btn btn-sm btn-outline" data-stops="' + r.id + '">' + SB.LT('Manage stops','Gérer les arrêts') + '</button><button class="btn btn-sm btn-ghost" data-edit="' + r.id + '">' + SB.LT(SB.LT('Edit route','Modifier le trajet'),'Modifier le trajet') + '</button><button class="btn btn-sm btn-ghost" data-delroute="' + r.id + '" style="color:var(--danger)">' + SB.LT(SB.LT('Delete','Supprimer'),'Supprimer') + '</button>' : '<span class="muted small">' + SB.LT('Read-only','Lecture seule') + '</span>') + '</div></div>';
        }).join('') + '</div></div>';
      const add = $('#addRoute', root); if (add) add.addEventListener('click', () => routeForm());
      SB.bind(root, '[data-edit]', 'click', (e, b) => routeForm(Store.route(b.dataset.edit)));
      SB.bind(root, '[data-stops]', 'click', (e, b) => stopsModal(Store.route(b.dataset.stops)));
      SB.bind(root, '[data-delroute]', 'click', async (e, b) => { const r = Store.route(b.dataset.delroute); if (!r) return; const nStops = (r.stops || []).length, nStu = SB.routeStudents(r.id).length; const openTrips = (d.trips || []).filter((x) => x.route_id === r.id && (x.status === 'scheduled' || x.status === 'started' || x.status === 'paused')).length; if (openTrips) { SB.toast(SB.LT('This route cannot be deleted yet: ' + openTrips + (openTrips === 1 ? ' trip is' : ' trips are') + ' not completed. Complete or cancel those trips first, then delete the route.','Ce trajet ne peut pas encore être supprimé : ' + openTrips + (openTrips === 1 ? ' trajet n’est pas terminé.' : ' trajets ne sont pas terminés.') + ' Terminez ou annulez ces trajets d’abord, puis supprimez le trajet.'), 'warning'); return; } const msg = SB.LT('Delete route ','Supprimer le trajet ') + '"' + r.name + '"?' + (nStops ? SB.LT(' Its ',' Ses ') + nStops + SB.LT(' stop',' arrêt') + (nStops === 1 ? '' : SB.LT('s','s')) + SB.LT(' will also be removed.',' seront également supprimés.') : '') + (nStu ? ' ' + nStu + SB.LT(' student assignment',' affectation d’étudiant') + (nStu === 1 ? '' : SB.LT('s','s')) + SB.LT(' on this route will also be removed.',' sur ce trajet seront également supprimées.') : '') + SB.LT(' This cannot be undone.',' Cette action est irréversible.'); if (!(await SB.confirmDialog(SB.LT('Delete route','Supprimer le trajet'), msg, SB.LT('Delete route','Supprimer le trajet'), true))) return; const res = await Store.saveEntity('routes.php', 'delete', { id: r.id }); if (res.ok === false) { SB.toast(res.error, 'warning'); return; } if (res.local) { d.trips = (d.trips || []).filter((x) => x.route_id !== r.id); d.routes = d.routes.filter((x) => x.id !== r.id); Store.log('ROUTE_DELETED', 'route', r.name); Store.save(); } else { await Store.refreshApiData(); if (Store.route(r.id)) { d.routes = d.routes.filter((x) => x.id !== r.id); } } SB.toast(SB.LT('Route deleted','Trajet supprimé'), 'success'); render(); });
    }
    function routeForm(r) {
      formModal(r ? SB.LT('Edit route','Modifier le trajet') : SB.LT('Add route','Ajouter un trajet'), [
        { name: 'name', label: SB.LT('Route name','Nom du trajet'), required: true, full: true },
        { name: 'direction', label: SB.LT('Direction','Direction'), type: 'select', options: [{ value: 'to_school', label: SB.LT('To IUG (Douala) — morning & evening runs','Vers l’IUG (Douala) — trajets matin & soir') }], def: 'to_school', hint: SB.LT('All routes run to IUG — there is no journey back home. A line has a morning route and an evening (PM) route with the same name.','Tous les trajets vont vers l’IUG — aucun retour à la maison. Une ligne a un trajet du matin et un trajet du soir (PM) portant le même nom.') },
        { name: 'color', label: SB.LT('Colour','Couleur'), type: 'color', def: '#2563eb' },
        { name: 'geofence_radius_m', label: SB.LT('Geofence radius (m)','Rayon de géorepérage (m)'), type: 'number', def: 80, min: 10 },
        { name: 'dwell_seconds', label: SB.LT('Dwell time (s)','Temps d’arrêt (s)'), type: 'number', def: 20, min: 0 }
      ], r || {}, async (v) => {
        const payload = Object.assign({}, v, r ? { id: r.id } : {});
        const res = await Store.saveEntity('routes.php', r ? 'update' : 'create', payload);
        if (res.ok === false) { SB.toast(res.error, 'warning'); return; }
        if (res.local) {
          if (r) { Object.assign(r, v); Store.log('ROUTE_UPDATED', 'route', v.name); }
          else { d.routes.push(Object.assign({ id: SB.uid('rt'), stops: [] }, v)); Store.log('ROUTE_CREATED', 'route', v.name); }
          Store.save();
        } else { await Store.refreshApiData(); }
        SB.closeModal(); SB.toast(res.local && !r ? SB.LT('Route added — now add stops','Trajet ajouté — ajoutez maintenant les arrêts') : (r ? SB.LT('Route updated','Trajet mis à jour') : SB.LT('Route added — now add stops','Trajet ajouté — ajoutez maintenant les arrêts')), 'success'); render();
      });
    }
    function stopsModal(r) {
      if (!r) return; r.stops = r.stops || [];
      const draw = () => {
        const m = SB.modal('<div class="modal-head"><div><h2>' + esc(r.name) + SB.LT(' — stops',' — arrêts') + '</h2><div class="sub muted small">' + (r.stops ? r.stops.length : 0) + SB.LT(' stops · ordered by sequence',' arrêts · triés par séquence') + '</div></div><button class="icon-btn" data-close="1" aria-label="' + SB.LT('Close','Fermer') + '">' + SB.icon('x') + '</button></div>' +
          '<div class="modal-body"><div class="mini-list" style="margin-bottom:16px">' + ((r.stops && r.stops.length) ? r.stops.slice().sort((a, b) => a.sequence - b.sequence).map((s) => '<div class="mini-item" style="padding:9px 12px"><span class="avatar" style="width:28px;height:28px;font-size:.72rem;background:' + r.color + '">' + s.sequence + '</span><div class="grow"><div class="title" style="font-size:.86rem">' + esc(s.name) + '</div><div class="sub">' + esc(s.scheduled_time || '—') + ' · ' + (Number(s.lat) || 0).toFixed(4) + ', ' + (Number(s.lng) || 0).toFixed(4) + '</div></div><button class="btn btn-sm btn-outline" data-editstop="' + s.id + '">' + SB.LT('Edit','Modifier') + '</button><button class="btn btn-sm btn-ghost" data-dels="' + s.id + '" style="color:var(--danger)">' + SB.LT('Remove','Retirer') + '</button></div>').join('') : '<div class="empty">' + SB.LT('No stops yet — add the first one below.','Aucun arrêt pour le moment — ajoutez le premier ci-dessous.') + '</div>') + '</div>' +
          '<div class="osm-finder"><label for="s_search">' + SB.LT('Find a place in Douala ','Trouver un lieu à Douala ') + '<span class="osm-badge">' + SB.LT('OpenStreetMap search','Recherche OpenStreetMap') + '</span></label>' +
          '<div class="input-row"><input id="s_search" type="search" placeholder="' + SB.LT('e.g. Akwa, Bonapriso, Makepe, Deido…','ex. Akwa, Bonapriso, Makepe, Deido…') + '" autocomplete="off"><button class="btn btn-outline" type="button" id="s_find">' + SB.LT('Search','Rechercher') + '</button></div>' +
          '<div id="s_results" class="osm-results" aria-live="polite"></div>' +
          '<div class="small muted">' + SB.LT('Searches OpenStreetMap (Nominatim) inside Douala and fills in the stop name and coordinates below.','Recherche sur OpenStreetMap (Nominatim) dans Douala et remplit le nom de l’arrêt et les coordonnées ci-dessous.') + '</div></div>' +
          '<h3 style="margin-bottom:8px" id="s_form_title">' + SB.LT('Add stop','Ajouter un arrêt') + '</h3><div class="form-grid">' +
          '<div><label for="s_name">' + SB.LT('Stop name *','Nom de l’arrêt *') + '</label><input id="s_name" type="text" placeholder="' + SB.LT('e.g. Akwa','ex. Akwa') + '"></div>' +
          '<div><label for="s_time">' + SB.LT('Scheduled time','Heure prévue') + '</label><input id="s_time" type="time"></div>' +
          '<div><label for="s_seq">' + SB.LT('Sequence (order)','Séquence (ordre)') + '</label><input id="s_seq" type="number" min="0" step="1"></div>' +
          '<div></div>' +
          '<div><label for="s_lat">' + SB.LT('Latitude *','Latitude *') + '</label><input id="s_lat" type="number" step="0.0001" value="' + (Number(d.school.lat) || 4.0419242).toFixed(4) + '"></div>' +
          '<div><label for="s_lng">' + SB.LT('Longitude *','Longitude *') + '</label><input id="s_lng" type="number" step="0.0001" value="' + (Number(d.school.lng) || 9.7542796).toFixed(4) + '"></div>' +
          '</div></div><div class="modal-foot"><button class="btn btn-outline" data-close="1">' + SB.LT('Close','Fermer') + '</button><button class="btn btn-primary" id="s_add">' + SB.LT('Add stop','Ajouter un arrêt') + '</button><button class="btn btn-primary" id="s_save" style="display:none">' + SB.LT('Save changes','Enregistrer les modifications') + '</button></div>', { wide: true });
        SB.bind(m, '[data-close]', 'click', () => SB.closeModal());
        SB.bind(m, '[data-dels]', 'click', async (e, b) => { const sid = b.dataset.dels; const res = await Store.saveEntity('routes.php', 'delete_stop', { id: sid }); if (res.ok === false) { SB.toast(res.error, 'warning'); return; } if (res.local) { r.stops = (r.stops || []).filter((s) => s.id !== sid); Store.log('STOP_DELETED', 'stop', r.name); Store.save(); } else { await Store.refreshApiData(); const fresh = Store.route(b.dataset.dels ? r.id : r.id); if (fresh) { r = fresh; } } SB.closeModal(); SB.toast(SB.LT('Stop removed','Arrêt retiré'), 'success'); render(); stopsModal(r); });
        // Edit a stop: pre-fill the form below and switch it to update mode.
        let editingStopId = null;
        const setFormMode = (stop) => {
          editingStopId = stop ? stop.id : null;
          const title = m.querySelector('#s_form_title'), addBtn = m.querySelector('#s_add'), saveBtn = m.querySelector('#s_save');
          if (stop) {
            title.textContent = SB.LT('Edit stop','Modifier l’arrêt');
            addBtn.style.display = 'none'; saveBtn.style.display = '';
            m.querySelector('#s_name').value = stop.name || '';
            const t = String(stop.scheduled_time || ''); m.querySelector('#s_time').value = t.length >= 5 ? t.slice(0, 5) : '';
            m.querySelector('#s_seq').value = (stop.sequence != null ? stop.sequence : '');
            m.querySelector('#s_lat').value = (Number(stop.lat) || 0).toFixed(5);
            m.querySelector('#s_lng').value = (Number(stop.lng) || 0).toFixed(5);
            m.querySelector('#s_name').focus();
          } else {
            title.textContent = SB.LT('Add stop','Ajouter un arrêt');
            addBtn.style.display = ''; saveBtn.style.display = 'none';
            const seqIn = m.querySelector('#s_seq'); if (seqIn) seqIn.value = '';
          }
        };
        SB.bind(m, '[data-editstop]', 'click', (e, b) => { const s = (r.stops || []).find((x) => x.id === b.dataset.editstop); if (s) setFormMode(s); });
        const saveBtnEl = m.querySelector('#s_save');
        if (saveBtnEl) saveBtnEl.addEventListener('click', async () => {
          if (!editingStopId) return;
          const name = m.querySelector('#s_name').value.trim(), lat = parseFloat(m.querySelector('#s_lat').value), lng = parseFloat(m.querySelector('#s_lng').value);
          if (!name || isNaN(lat) || isNaN(lng)) { SB.toast(SB.LT('Name, latitude and longitude are required','Le nom, la latitude et la longitude sont requis'), 'warning'); return; }
          const seqVal = m.querySelector('#s_seq').value;
          const payload = { id: editingStopId, name, lat, lng, scheduled_time: m.querySelector('#s_time').value || '' };
          if (seqVal !== '') payload.sequence = Number(seqVal);
          const res = await Store.saveEntity('routes.php', 'update_stop', payload);
          if (res.ok === false) { SB.toast(res.error, 'warning'); return; }
          if (res.local) { const s = (r.stops || []).find((x) => x.id === editingStopId); if (s) Object.assign(s, { name, lat, lng, scheduled_time: payload.scheduled_time || null }); if (s && payload.sequence != null) s.sequence = payload.sequence; Store.log('STOP_UPDATED', 'stop', r.name + ' → ' + name); Store.save(); }
          else { await Store.refreshApiData(); const fresh = Store.route(r.id); if (fresh) r = fresh; }
          SB.closeModal(); SB.toast(SB.LT('Stop updated','Arrêt mis à jour'), 'success'); render(); stopsModal(r);
        });
        m.querySelector('#s_add').addEventListener('click', async () => {
          const name = m.querySelector('#s_name').value.trim(), lat = parseFloat(m.querySelector('#s_lat').value), lng = parseFloat(m.querySelector('#s_lng').value);
          if (!name || isNaN(lat) || isNaN(lng)) { SB.toast(SB.LT('Name, latitude and longitude are required','Le nom, la latitude et la longitude sont requis'), 'warning'); return; }
          const seq = ((r.stops || []).reduce((mx, s) => Math.max(mx, Number(s.sequence) || 0), 0) + 1);
          const res = await Store.saveEntity('routes.php', 'add_stop', { route_id: r.id, name, lat, lng, sequence: seq, scheduled_time: m.querySelector('#s_time').value || null });
          if (res.ok === false) { SB.toast(res.error, 'warning'); return; }
          if (res.local) { (r.stops = r.stops || []).push({ id: SB.uid('st'), name, lat, lng, sequence: seq, scheduled_time: m.querySelector('#s_time').value || null }); Store.log('STOP_CREATED', 'stop', r.name + ' → ' + name); Store.save(); }
          else { await Store.refreshApiData(); const fresh = Store.route(r.id); if (fresh) r = fresh; }
          SB.closeModal(); SB.toast(SB.LT('Stop added','Arrêt ajouté'), 'success'); render(); stopsModal(r);
        });

        // ---- OpenStreetMap place search (Nominatim), limited to Douala ----
        const sIn = m.querySelector('#s_search'), sRes = m.querySelector('#s_results');
        let sSeq = 0, sTimer = null;
        const fillFromOsm = (x) => {
          m.querySelector('#s_name').value = x.name;
          m.querySelector('#s_lat').value = (Number(x.lat) || 0).toFixed(5);
          m.querySelector('#s_lng').value = (Number(x.lng) || 0).toFixed(5);
          if (!m.querySelector('#s_time').value) { const d2 = new Date(); m.querySelector('#s_time').value = String(d2.getHours()).padStart(2, '0') + ':' + String(Math.min(59, d2.getMinutes() + 5)).padStart(2, '0'); }
        };
        function runPlaceSearch() {
          clearTimeout(sTimer);
          const q = sIn.value.trim();
          if (q.length < 2) { sRes.innerHTML = '<div class="osm-msg">' + SB.LT('Type at least 2 characters to search.','Tapez au moins 2 caractères pour rechercher.') + '</div>'; return; }
          if (!SB.OSM) { sRes.innerHTML = '<div class="osm-msg">' + SB.LT('OpenStreetMap search is not available. Enter the name and coordinates manually.','La recherche OpenStreetMap n’est pas disponible. Saisissez le nom et les coordonnées manuellement.') + '</div>'; return; }
          const seq = ++sSeq;
          sRes.innerHTML = '<div class="osm-msg">' + SB.LT('Searching OpenStreetMap…','Recherche sur OpenStreetMap…') + '</div>';
          SB.OSM.search(q).then((list) => {
            if (seq !== sSeq || !document.body.contains(sRes)) return;
            if (list === null || list === undefined) { sRes.innerHTML = '<div class="osm-msg">' + SB.LT('OpenStreetMap search is unavailable right now (offline?). Enter the name and coordinates manually.','La recherche OpenStreetMap est indisponible pour le moment (hors ligne ?). Saisissez le nom et les coordonnées manuellement.') + '</div>'; return; }
            if (!list.length) { sRes.innerHTML = '<div class="osm-msg">' + SB.LT('No places found in Douala for “','Aucun lieu trouvé à Douala pour « ') + esc(q) + SB.LT('”. Try a neighbourhood name such as Akwa or Bonapriso.',' ». Essayez un nom de quartier comme Akwa ou Bonapriso.') + '</div>'; return; }
            sRes.innerHTML = '<div class="osm-msg">' + list.length + SB.LT(' result',' résultat') + (list.length > 1 ? SB.LT('s','s') : '') + SB.LT(' from OpenStreetMap — click one to use it:',' sur OpenStreetMap — cliquez sur un résultat pour l’utiliser :') + '</div>' +
              list.map((x, i) => '<button type="button" class="osm-result" data-osm="' + i + '"><span class="osm-name">' + esc(x.name) + '</span><span class="osm-lbl">' + esc(x.label) + '</span></button>').join('');
            SB.bind(sRes, '[data-osm]', 'click', (e, b) => {
              const x = list[+b.dataset.osm]; if (!x) return;
              fillFromOsm(x);
              sRes.innerHTML = '<div class="osm-msg osm-ok">' + SB.icon('circle-check') + ' ' + esc(x.name) + ' — ' + (Number(x.lat) || 0).toFixed(5) + ', ' + (Number(x.lng) || 0).toFixed(5) + SB.LT(' (filled from OpenStreetMap). You can still adjust the fields below.',' (rempli depuis OpenStreetMap). Vous pouvez toujours ajuster les champs ci-dessous.') + '</div>';
              SB.toast(SB.LT('Location filled from OpenStreetMap','Lieu rempli depuis OpenStreetMap'), 'success');
            });
          });
        }
        m.querySelector('#s_find').addEventListener('click', runPlaceSearch);
        sIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runPlaceSearch(); } });
        sIn.addEventListener('input', () => {
          clearTimeout(sTimer);
          const q = sIn.value.trim();
          if (q.length >= 3) sTimer = setTimeout(runPlaceSearch, 700); else if (!q) { sSeq++; sRes.innerHTML = ''; }
        });
      };
      draw();
    }
  };

  /* ==========================================================================
     STUDENTS
     ========================================================================== */
  SB.views.students = function (root) {
    const d = Store.data; const canManage = SB.can('student.manage');
    root.innerHTML = '<div class="card"><div class="toolbar"><div class="search"><input type="search" id="stuSearch" placeholder="' + SB.LT('Search name, matricule no, programme…','Rechercher nom, n° de matricule, programme…') + '" aria-label="' + SB.LT('Search students','Rechercher des étudiants') + '"></div>' + (canManage ? '<button class="btn btn-primary btn-sm" id="addStu">' + SB.icon('plus') + ' ' + SB.LT('Add student','Ajouter un étudiant') + '</button>' : '') + '</div><div id="stuTable"></div></div>';
    const render = (q) => {
      q = (q || '').toLowerCase();
      const list = d.students.filter((s) => !q || (s.full_name + ' ' + s.admission_no + ' ' + (s.programme || '') + ' ' + (s.study_level || '')).toLowerCase().includes(q));
      $('#stuTable', root).innerHTML = list.length ? '<div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('Student','Étudiant') + '</th><th>' + SB.LT('Programme / Level','Programme / Niveau') + '</th><th>' + SB.LT('Route to IUG','Trajet vers l’IUG') + '</th><th>' + SB.LT('Consent','Consentement') + '</th>' + (canManage ? '<th style="text-align:right">' + SB.LT('Actions','Actions') + '</th>' : '') + '</tr></thead><tbody>' + list.map((s) => {
        const r = Store.route(s.route_id);
        return '<tr><td data-label="' + SB.LT('Student','Étudiant') + '"><div class="primary-cell">' + esc(s.full_name) + '</div><div class="secondary-cell">' + esc(s.admission_no) + '</div></td>' +
          '<td data-label="' + SB.LT('Programme / Level','Programme / Niveau') + '"><div class="primary-cell">' + esc(s.programme || (s.grade != null ? SB.LT('Grade ','Niveau ') + s.grade : '—')) + '</div>' + (s.study_level ? '<div class="secondary-cell">' + SB.LT('Level ','Niveau ') + esc(s.study_level) + '</div>' : '') + '</td><td data-label="' + SB.LT('Route to IUG','Trajet vers l’IUG') + '"><div class="primary-cell">' + esc(r ? r.name : '—') + '</div></td>' +
          '<td data-label="' + SB.LT('Consent','Consentement') + '"><span class="badge badge-' + (s.consent_granted ? 'success' : 'warning') + '">' + (s.consent_granted ? SB.LT('Granted','Accordé') : SB.LT('Pending','En attente')) + '</span></td>' +
          (canManage ? '<td data-label="' + SB.LT('Actions','Actions') + '" class="actions"><button class="btn btn-sm btn-outline" data-edit="' + s.id + '">' + SB.LT('Edit','Modifier') + '</button><button class="btn btn-sm btn-ghost" data-del="' + s.id + '" style="color:var(--danger)">' + SB.LT(SB.LT('Delete','Supprimer'),'Supprimer') + '</button></td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">' + SB.icon('graduation-cap') + '</div>' + SB.LT('No students match your search.','Aucun étudiant ne correspond à votre recherche.') + '</div>';
      const add = $('#addStu', root); if (add) add.addEventListener('click', () => openForm());
      SB.bind($('#stuTable', root), '[data-edit]', 'click', (e, b) => openForm(Store.student(b.dataset.edit)));
      SB.bind($('#stuTable', root), '[data-del]', 'click', async (e, b) => { const s = Store.student(b.dataset.del); if (await SB.confirmDialog(SB.LT('Remove student','Retirer l’étudiant'), SB.LT('Remove ','Retirer ') + s.full_name + SB.LT(' from the register? (This deletes the student record in the database.)',' du registre ? (Ceci supprime l’étudiant de la base de données.)'), SB.LT('Remove','Retirer'), true)) { const r = await Store.saveEntity('students.php', 'delete', { id: s.id }); if (r.ok === false) { SB.toast(r.error, 'warning'); return; } if (r.local) { d.students = d.students.filter((x) => x.id !== s.id); Store.log('STUDENT_DELETED', 'student', s.full_name); Store.save(); } else { await Store.refreshApiData(); } SB.toast(SB.LT('Student removed','Étudiant retiré'), 'success'); render($('#stuSearch', root).value); } });
    };
    const openForm = (stu) => {
      const fields = [
        { name: 'full_name', label: SB.LT('Full name','Nom complet'), required: true },
        { name: 'admission_no', label: SB.LT('Matricule number','Numéro de matricule'), required: true, placeholder: 'IUG-2026xxx' },
        { name: 'programme', label: SB.LT('Programme','Programme'), placeholder: SB.LT('e.g. BSc Computer Science','ex. BSc Informatique') },
        { name: 'study_level', label: SB.LT('Level / year','Niveau / année'), type: 'select', options: [{ value: '', label: SB.LT('— Select level —','— Choisir le niveau —') }, { value: 100, label: SB.LT('Level 100','Niveau 100') }, { value: 200, label: SB.LT('Level 200','Niveau 200') }, { value: 300, label: SB.LT('Level 300','Niveau 300') }, { value: 400, label: SB.LT('Level 400','Niveau 400') }, { value: 500, label: SB.LT('Level 500','Niveau 500') }, { value: 600, label: SB.LT('Level 600','Niveau 600') }] },
        { name: 'route_id', label: SB.LT('Route to IUG','Trajet vers l’IUG'), type: 'select', options: d.routes.filter((r) => r.direction === 'to_school').map((r) => ({ value: r.id, label: r.name })) },
        { name: 'consent_granted', label: SB.LT('Consent granted for tracking & notifications','Consentement accordé pour le suivi et les notifications'), type: 'checkbox' }
      ];
      const m = formModal(stu ? SB.LT('Edit student','Modifier l’étudiant') : SB.LT('Add student','Ajouter un étudiant'), fields, stu || { route_id: (d.routes.filter((r) => r.direction === 'to_school')[0] || d.routes[0] || {}).id, study_level: 100 }, async (v) => {
        if (!v.route_id) { SB.toast(SB.LT('Please choose a route to IUG','Veuillez choisir un trajet vers l’IUG'), 'warning'); return; }
        if (Store.apiOn()) {
          const stuPayload = { admission_no: v.admission_no, full_name: v.full_name, grade: stu && stu.grade != null ? stu.grade : null, programme: v.programme || null, study_level: v.study_level === '' || v.study_level == null ? null : Number(v.study_level), consent_granted: v.consent_granted ? 1 : 0, status: stu ? (stu.status || 'active') : 'active' };
          let res = await Store.saveEntity('students.php', stu ? 'update' : 'create', stu ? Object.assign({ id: stu.id }, stuPayload) : stuPayload);
          if (res.ok === false) { SB.toast(res.error, 'warning'); return; }
          if (res.local) { /* fall through to local handling below */ }
          else {
            const newId = stu ? stu.id : res.data.id;
            // Route only: the server derives the boarding stop (first stop) + an available bus, and mirrors a return assignment.
            const asg = await Store.saveEntity('students.php', 'assign', { student_id: newId, route_id: v.route_id, direction: 'to_school' });
            if (asg.ok === false && !/already has an active assignment/i.test(asg.error || '')) { SB.toast(SB.LT('Student saved, but assignment failed: ','Étudiant enregistré, mais l’affectation a échoué : ') + asg.error, 'warning'); await Store.refreshApiData(); SB.closeModal(); render($('#stuSearch', root).value); return; }
            await Store.refreshApiData(); SB.closeModal(); SB.toast(stu ? SB.LT('Student updated','Étudiant mis à jour') : SB.LT('Student added','Étudiant ajouté'), 'success'); render($('#stuSearch', root).value); return;
          }
        }
        if (stu) { Object.assign(stu, v); Store.log('STUDENT_UPDATED', 'student', v.full_name); }
        else { d.students.push(Object.assign({ id: SB.uid('stu'), status: 'active', direction: 'to_school' }, v)); Store.log('STUDENT_CREATED', 'student', v.full_name); }
        Store.save(); SB.closeModal(); SB.toast(stu ? SB.LT('Student updated','Étudiant mis à jour') : SB.LT('Student added','Étudiant ajouté'), 'success'); render($('#stuSearch', root).value);
      }, true);
    };
    render('');
    $('#stuSearch', root).addEventListener('input', (e) => render(e.target.value));
  };

  /* ==========================================================================
     SEAT BOOKINGS (Reserved · Occupied · Available)
     ========================================================================== */
  SB.views.bookings = function (root) {
    const canManage = SB.can('booking.manage');
    const openTrips = () => Store.todayTrips().filter((t) => t.status !== 'cancelled');
    let tripId = (openTrips().find((t) => Store.reservationsFor(t.id).some((r) => r.status === 'reserved')) || openTrips()[0] || {}).id || null;

    if (!tripId) { root.innerHTML = '<div class="card"><div class="empty"><div class="big">' + SB.icon('armchair') + '</div>' + SB.LT('No trips are scheduled today, so no seats can be booked.','Aucun trajet n’est prévu aujourd’hui, aucune place ne peut être réservée.') + '</div></div>'; return; }

    const tripLabel = (t) => { const r = Store.route(t.route_id), b = Store.bus(t.bus_id); return (r ? r.name : SB.LT('Route','Trajet')) + ' · ' + (b ? b.plate_no : SB.LT('Bus','Bus')) + ' · ' + SB.LT(t.direction === 'to_school' ? 'To IUG (Douala)' : 'From IUG (Douala)', t.direction === 'to_school' ? 'Vers l’IUG (Douala)' : 'Depuis l’IUG (Douala)') + ' (' + t.status + ')'; };
    const stopName = (r, id) => { const s = (r.stops || []).find((x) => x.id === id); return s ? s.name : '—'; };
    const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const graceNow = () => Number(Store.data.school.grace_period_minutes) || 3;

    root.innerHTML = '<div class="stack">' +
      '<div class="card"><div class="toolbar"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;flex:1"><label for="bkTrip" class="small muted" style="font-weight:600">' + SB.LT('Trip','Trajet') + '</label><select id="bkTrip" style="max-width:400px;flex:1"></select></div>' + (canManage ? '<button class="btn btn-primary btn-sm" id="addBooking">' + SB.icon('plus') + ' ' + SB.LT('Book seat','Réserver une place') + '</button>' : '<span class="muted small">' + SB.LT('View only','Lecture seule') + '</span>') + '</div></div>' +
      '<div class="grid grid-4" id="bkStats"></div>' +
      '<div class="grid grid-2-1" style="align-items:start">' +
      '<div class="card"><div class="card-head"><div><h2>' + SB.LT('Bus seat map','Plan des places du bus') + '</h2><div class="sub" id="bkSeatSub"></div></div><div class="chip-row"><span class="badge badge-info">' + SB.LT('Reserved','Réservée') + '</span><span class="badge badge-success">' + SB.LT('Occupied','Occupée') + '</span><span class="badge badge-soft">' + SB.LT('Available','Disponible') + '</span></div></div><div class="card-body"><div class="seat-grid" id="bkSeats"></div></div></div>' +
      '<div class="card"><div class="card-head"><h2>' + SB.LT('How seat booking works','Comment fonctionne la réservation de places') + '</h2></div><div class="card-body"><ul class="timeline">' +
      '<li class="done"><div class="tt">' + SB.LT('1 · Seat reserved','1 · Place réservée') + '</div><div class="td">' + SB.LT('Booked here by the admin at any time, or by the student in','Réservée ici par l’administrateur à tout moment, ou par l’étudiant dans') + ' <strong>' + SB.LT('My Bus','Mon bus') + '</strong> ' + SB.LT('inside the booking windows: morning run 06:00-07:40 and evening run 16:00-17:00, both to IUG on their assigned route. Students can also cancel their own reserved seat at any time before boarding. Status','dans les créneaux de réservation : trajet du matin 06h00-07h40 et trajet du soir 16h00-17h00, tous deux vers l’IUG sur leur trajet assigné. Les étudiants peuvent aussi annuler leur place réservée à tout moment avant l’embarquement. Statut') + ' <strong>' + SB.LT('Reserved','Réservée') + '</strong> ' + SB.LT('and protected from other students.','et protégée contre les autres étudiants.') + '</div></li>' +
      '<li><div class="tt">' + SB.LT('2 · Bus arrives at the stop','2 · Le bus arrive à l’arrêt') + '</div><div class="td">' + SB.LT('The driver records the arrival at the student’s stop.','Le chauffeur enregistre l’arrivée à l’arrêt de l’étudiant.') + '</div></li>' +
      '<li><div class="tt">' + SB.LT('3 · Grace period starts','3 · Le délai de grâce commence') + '</div><div class="td">' + SB.LT('The student has','L’étudiant a') + ' <strong id="bkGraceNote">' + esc(graceNow()) + ' min</strong> ' + SB.LT('to board (configurable in Settings).','pour embarquer (configurable dans les Paramètres).') + '</div></li>' +
      '<li><div class="tt">' + SB.LT('4 · Student boards','4 · L’étudiant embarque') + '</div><div class="td">' + SB.LT('Seat becomes','La place devient') + ' <strong>' + SB.LT('Occupied','Occupée') + '</strong>.</div></li>' +
      '<li><div class="tt">' + SB.LT('5 · Student does not arrive','5 · L’étudiant n’arrive pas') + '</div><div class="td">' + SB.LT('The reservation','La réservation') + ' <strong>' + SB.LT('expires','expire') + '</strong> ' + SB.LT('and the seat becomes','et la place devient') + ' <strong>' + SB.LT('Available','Disponible') + '</strong> ' + SB.LT('for another eligible student.','pour un autre étudiant éligible.') + '</div></li>' +
      '</ul><p class="small muted" style="margin-top:10px">' + SB.LT('A student without a reservation cannot take a reserved seat, even if they arrive earlier — only a Reserved seat inside its grace window can be boarded. Students may book only inside their session window (morning 06:00-07:40, evening 16:00-17:00) and cancel their own seat any time before boarding; admins can also book or release seats here at any time.','Un étudiant sans réservation ne peut pas prendre une place réservée, même s’il arrive plus tôt — seule une place réservée dans son délai de grâce peut être occupée. Les étudiants ne peuvent réserver que dans leur créneau (matin 06h00-07h40, soir 16h00-17h00) et annuler leur place à tout moment avant l’embarquement ; les administrateurs peuvent aussi réserver ou libérer des places ici à tout moment.') + '</p></div></div>' +
      '</div>' +
      '<div class="card"><div class="card-head"><div><h2>' + SB.LT('Reservations','Réservations') + '</h2><div class="sub">' + SB.LT('Reserved → Occupied (boarded) · Expired when the grace period elapses → seat Available again','Réservée → Occupée (à bord) · Expirée à la fin du délai de grâce → place à nouveau disponible') + '</div></div><span class="badge badge-soft" id="bkCount"></span></div><div class="card-body flush"><div id="bkTable"></div></div></div>' +
      '</div>';

    const tripSel = $('#bkTrip', root);
    tripSel.innerHTML = openTrips().map((t) => '<option value="' + t.id + '"' + (t.id === tripId ? ' selected' : '') + '>' + esc(tripLabel(t)) + '</option>').join('');
    tripSel.addEventListener('change', () => { tripId = tripSel.value; render(); });

    function render() {
      if (SB.state.view !== 'bookings') return;
      const trip = Store.trip(tripId);
      if (!trip) return;
      const route = Store.route(trip.route_id), bus = Store.bus(trip.bus_id);
      const st = Store.seatStats(trip);
      const res = Store.reservationsFor(trip.id);
      const now = Date.now(), grace = graceNow();
      const gn = $('#bkGraceNote', root); if (gn) gn.textContent = grace + ' min';

      $('#bkStats', root).innerHTML =
        SB.statCard(SB.LT('Bus capacity','Capacité du bus'), st.capacity + SB.LT(' seats',' sièges'), 'bus', '', bus.plate_no + ' · ' + route.name, '') +
        SB.statCard(SB.LT('Reserved','Réservées'), st.reserved, 'armchair', 'cyan', SB.LT('Held for students — not yet boarded','Détenues par des étudiants — pas encore à bord'), '') +
        SB.statCard(SB.LT('Occupied','Occupées'), st.occupied, 'circle-check', 'green', SB.LT('Boarded and seated','À bord et assis'), '') +
        SB.statCard(SB.LT('Available','Disponibles'), st.available, 'armchair', '', SB.LT('Open for booking or reassignment','Ouvertes à la réservation ou réassignation'), '');

      const activeSeat = {};
      res.forEach((r) => { if (r.status === 'reserved' || r.status === 'occupied') activeSeat[r.seat_no] = r; });
      let seats = '';
      for (let n = 1; n <= st.capacity; n++) {
        const r = activeSeat[n], stu = r ? Store.student(r.student_id) : null;
        const label = r ? SB.LT(r.status === 'reserved' ? 'Reserved' : 'Occupied', r.status === 'reserved' ? 'Réservée' : 'Occupée') : SB.LT('Available','Disponible');
        const tip = r ? SB.LT('Seat','Place') + ' ' + n + ' · ' + (stu ? stu.full_name : '') + ' · ' + label + ' · ' + stopName(route, r.stop_id) : SB.LT('Seat','Place') + ' ' + n + ' · ' + SB.LT('Available','Disponible');
        seats += '<div class="seat ' + (r ? r.status : 'available') + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"><span class="n">' + n + '</span><span class="st">' + (r ? (r.status === 'reserved' ? SB.LT('Rsvd','Rés.') : SB.LT('Occ','Occ.')) : SB.LT('Free','Libre')) + '</span></div>';
      }
      $('#bkSeats', root).innerHTML = seats;
      $('#bkSeatSub', root).textContent = bus.plate_no + ' · ' + route.name + ' · ' + route.direction.replace('_', ' ');

      const order = { reserved: 0, occupied: 1, expired: 2, cancelled: 3 };
      const rows = res.slice().sort((a, b) => (order[a.status] - order[b.status]) || (a.seat_no - b.seat_no));
      $('#bkCount', root).textContent = st.reserved + SB.LT(' reserved · ',' réservées · ') + st.occupied + SB.LT(' occupied · ',' occupées · ') + st.available + SB.LT(' available',' disponibles');
      $('#bkTable', root).innerHTML = rows.length ? '<div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('Student','Étudiant') + '</th><th>' + SB.LT('Seat','Place') + '</th><th>' + SB.LT('Stop','Arrêt') + '</th><th>' + SB.LT('Status','Statut') + '</th><th>' + SB.LT('Timing','Horaires') + '</th><th style="text-align:right">' + SB.LT('Actions','Actions') + '</th></tr></thead><tbody>' + rows.map((r) => {
        const stu = Store.student(r.student_id);
        let timing = '—';
        if (r.status === 'reserved') {
          if (r.grace_started_at && r.grace_expires_at && now < new Date(r.grace_expires_at).getTime()) timing = '<span class="badge badge-warning">' + SB.LT('Grace · ','Grâce · ') + fmtLeft(new Date(r.grace_expires_at).getTime() - now) + SB.LT(' left',' restants') + '</span>';
          else if (r.grace_started_at) timing = SB.LT('Grace period over — expiring…','Délai de grâce écoulé — expiration…');
          else {
            const arr = trip.stop_arrivals && trip.stop_arrivals[r.stop_id];
            timing = arr ? SB.LT('Awaiting arrival at ','En attente d’arrivée à ') + esc(stopName(route, r.stop_id)) : SB.LT('Waiting for bus to arrive at ','En attente du bus à ') + esc(stopName(route, r.stop_id));
          }
        } else if (r.status === 'occupied') timing = SB.LT('Boarded ','Embarqué à ') + SB.fmtTime(r.boarded_at) + (r.boarded_by ? ' · ' + esc(r.boarded_by) : '');
        else if (r.status === 'expired') timing = SB.LT('Expired ','Expirée à ') + SB.fmtTime(r.expired_at) + ' · ' + (r.expired_reason === 'trip_ended' ? SB.LT('trip ended','trajet terminé') : SB.LT('grace elapsed','délai écoulé')) + SB.LT(' · seat freed',' · place libérée');
        else if (r.status === 'cancelled') timing = SB.LT('Released ','Libérée à ') + SB.fmtTime(r.cancelled_at) + (r.cancelled_by ? ' · ' + esc(r.cancelled_by) : '') + ' · seat freed';
        const canRebook = canManage && (r.status === 'expired' || r.status === 'cancelled');
        return '<tr><td data-label="' + SB.LT('Student','Étudiant') + '"><div class="primary-cell">' + esc(stu ? stu.full_name : SB.LT('Removed student','Étudiant retiré')) + ' <span class="badge badge-soft" style="font-weight:600">' + (r.booked_via === 'student' ? SB.LT('self-booked','auto-réservée') : SB.LT('admin','admin')) + '</span></div><div class="secondary-cell">' + esc(stu ? stuLabel(stu) + SB.LT(' · booked ',' · réservée à ') + SB.fmtTime(r.booked_at) + SB.LT(' by ',' par ') + (r.booked_by || '—') : '') + '</div></td>' +
          '<td data-label="Seat"><span class="badge badge-' + SB.seatTone(r.status) + '">#' + r.seat_no + '</span></td>' +
          '<td data-label="Stop">' + esc(stopName(route, r.stop_id)) + '</td>' +
          '<td data-label="' + SB.LT('Status','Statut') + '">' + SB.statusBadge(r.status) + '</td>' +
          '<td data-label="' + SB.LT('Timing','Horaires') + '"><div class="small">' + timing + '</div></td>' +
          '<td data-label="' + SB.LT('Actions','Actions') + '" class="actions">' +
          (canManage && r.status === 'reserved' ? '<button class="btn btn-sm btn-ghost" data-release="' + r.id + '" style="color:var(--danger)">' + SB.LT('Release seat','Libérer la place') + '</button>' : '') +
          (canRebook ? '<button class="btn btn-sm btn-outline" data-rebook="' + r.student_id + '">' + SB.LT('Rebook','Réserver à nouveau') + '</button>' : '') +
          (!canManage && r.status !== 'reserved' ? '<span class="muted small">—</span>' : '') +
          '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">' + SB.icon('armchair') + '</div>' + SB.LT('No seats have been booked on this trip yet.','Aucune place n’a encore été réservée sur ce trajet.') + '<div class="small" style="margin-top:6px">' + SB.LT('Use “Book seat” to reserve a seat for an eligible student.','Utilisez « Réserver une place » pour réserver une place pour un étudiant éligible.') + '</div></div>';

      SB.bind($('#bkTable', root), '[data-release]', 'click', async (e, b) => {
        const r = Store.data.reservations.find((x) => x.id === b.dataset.release);
        const stu = r ? Store.student(r.student_id) : null;
        if (!r) return;
        if (await SB.confirmDialog(SB.LT('Release seat','Libérer la place'), SB.LT('Cancel ','Annuler ') + (stu ? stu.full_name + SB.LT('’s','') : SB.LT('this','cette')) + SB.LT(' reservation for seat #',' réservation pour la place n° ') + r.seat_no + SB.LT('? The seat becomes Available for another student.',' ? La place devient disponible pour un autre étudiant.'), SB.LT('Release seat','Libérer la place'), true)) {
          const out = await Store.cancelReservationViaApi(r.id);
          if (!out.ok) { SB.toast(out.error, 'warning'); return; }
          if (Store.apiOn()) await Store.refreshApiData();
          SB.toast(SB.LT('Seat #','Place n° ') + r.seat_no + SB.LT(' released — now available',' libérée — maintenant disponible'), 'success'); render();
        }
      });
      SB.bind($('#bkTable', root), '[data-rebook]', 'click', (e, b) => openBook(b.dataset.rebook));
    }

    function openBook(preselectStudentId) {
      const trips = Store.todayTrips().filter((t) => t.status === 'scheduled' || t.status === 'started' || t.status === 'paused');
      if (!trips.length) { SB.toast(SB.LT('No open trips today to book seats on','Aucun trajet ouvert aujourd’hui pour réserver des places'), 'warning'); return; }
      const firstTrip = trips.find((t) => t.id === tripId) || trips[0];
      const m = SB.modal(
        '<div class="modal-head"><div><h2>' + SB.icon('armchair') + ' ' + SB.LT('Book a seat','Réserver une place') + '</h2><div class="sub muted small">' + SB.LT('Reserve a seat for a student on a trip · grace period','Réserver une place pour un étudiant sur un trajet · délai de grâce') + ' ' + esc(graceNow()) + SB.LT(' min · students book in-session only (morning 06:00-07:40, evening 16:00-17:00); admins can book any time',' min · les étudiants réservent uniquement dans leur créneau (matin 06h00-07h40, soir 16h00-17h00) ; les admins à tout moment') + '</div></div><button class="icon-btn" data-close="1" aria-label="' + SB.LT('Close','Fermer') + '">' + SB.icon('x') + '</button></div>' +
        '<div class="modal-body"><div class="form-grid">' +
        '<div class="full"><label for="bkTripSel">' + SB.LT('Trip','Trajet') + '</label><select id="bkTripSel">' + trips.map((t) => '<option value="' + t.id + '"' + (t.id === firstTrip.id ? ' selected' : '') + '>' + esc(tripLabel(t)) + '</option>').join('') + '</select></div>' +
        '<div class="full"><label for="bkStudent">' + SB.LT('Student (eligible: active, no seat already held for this journey)','Étudiant (éligible : actif, aucune place déjà détenue pour ce trajet)') + '</label><select id="bkStudent"></select></div>' +
        '<div class="full"><div class="banner" id="bkAvail" style="border-color:transparent;background:var(--info-soft)"><span class="b-ico">' + SB.icon('armchair') + '</span><div class="grow" id="bkAvailText"></div></div></div>' +
        '</div></div>' +
        '<div class="modal-foot"><button class="btn btn-outline" data-close="1">' + SB.LT('Cancel','Annuler') + '</button><button class="btn btn-primary" id="bkSave">' + SB.LT('Reserve seat','Réserver la place') + '</button></div>', { wide: true });
      SB.bind(m, '[data-close]', 'click', () => SB.closeModal());
      const tSel = m.querySelector('#bkTripSel'), sSel = m.querySelector('#bkStudent');

      function refreshOptions(keepStudent) {
        const trip = Store.trip(tSel.value), route = Store.route(trip.route_id);
        const st = Store.seatStats(trip);
        const eligible = Store.eligibleStudents(trip);
        sSel.innerHTML = eligible.length ? eligible.map((s) => {
          // stop on this trip's route — from-school (evening) routes run in reverse, so match the student's home stop by name
          const hr = Store.route(s.route_id), hs = hr ? (hr.stops || []).find((x) => x.id === s.stop_id) : null;
          const stop = (route.stops || []).find((x) => x.id === s.stop_id) || (hs && (route.stops || []).find((x) => x.name === hs.name));
          return '<option value="' + s.id + '"' + (s.id === keepStudent ? ' selected' : '') + '>' + esc(s.full_name + ' · ' + stuLabel(s) + ' · ' + (stop ? stop.name : SB.LT('no stop','aucun arrêt'))) + '</option>';
        }).join('') : '<option value="">' + SB.LT('No eligible students for this trip','Aucun étudiant éligible pour ce trajet') + '</option>';
        m.querySelector('#bkAvailText').innerHTML = '<strong>' + esc(route.name) + ' · ' + esc((Store.bus(trip.bus_id) || {}).plate_no || '') + '</strong> — ' + st.available + SB.LT(' seat',' place') + (st.available === 1 ? '' : SB.LT('s','s')) + SB.LT(' available (',' disponible' + (st.available === 1 ? '' : 's') + ' (') + st.reserved + SB.LT(' reserved, ',' réservées, ') + st.occupied + SB.LT(' occupied, ',' occupées, ') + st.capacity + SB.LT(' total)',' au total)') + (st.available === 0 ? SB.LT('. The bus is full — release or wait for an expired reservation.',' Le bus est complet — libérez une place ou attendez qu’une réservation expire.') : '');
        const save = m.querySelector('#bkSave');
        save.disabled = !eligible.length || st.available === 0;
        save.style.opacity = save.disabled ? '.55' : '';
      }
      refreshOptions(preselectStudentId);
      tSel.addEventListener('change', () => refreshOptions(null));
      m.querySelector('#bkSave').addEventListener('click', async () => {
        if (!sSel.value) { SB.toast(SB.LT('Choose an eligible student','Choisissez un étudiant éligible'), 'warning'); return; }
        const targetTrip = tSel.value;
        const out = Store.apiOn() ? await Store.bookSeatViaApi(targetTrip, sSel.value) : Store.bookSeat(targetTrip, sSel.value);
        if (!out.ok) { SB.toast(out.error, 'warning'); refreshOptions(sSel.value); return; }
        const r = out.reservation, stu = r ? Store.student(r.student_id) : null;
        if (Store.apiOn()) await Store.refreshApiData();
        if (targetTrip !== tripId) { tripId = targetTrip; tripSel.value = tripId; }
        SB.closeModal(); SB.toast(SB.LT('Seat #','Place n° ') + (r ? r.seat_no : '') + SB.LT(' reserved for ',' réservée pour ') + (stu ? stu.full_name : SB.LT('student','l’étudiant')), 'success');
        render();
      });
    }

    const addBtn = $('#addBooking', root);
    if (addBtn) addBtn.addEventListener('click', () => openBook(null));
    render();

    SB.onTick = function () { if (SB.state.view === 'bookings') render(); };
  };

  /* ==========================================================================
     USERS & ROLES
     ========================================================================== */
  SB.views.users = function (root) {
    const d = Store.data; const canManage = SB.can('user.manage');
    root.innerHTML = '<div class="stack"><div class="card"><div class="card-head"><div><h2>' + SB.LT('User accounts','Comptes utilisateurs') + '</h2><div class="sub">' + SB.LT('Emails are unique per school tenant','Les e-mails sont uniques par établissement') + '</div></div>' + (canManage ? '<button class="btn btn-primary btn-sm" id="inviteUser">' + SB.icon('plus') + ' ' + SB.LT('Invite user','Inviter un utilisateur') + '</button>' : '') + '</div><div id="userTable"></div></div></div>';

    const render = () => {
      $('#userTable', root).innerHTML = '<div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('User','Utilisateur') + '</th><th>' + SB.LT('Role','Rôle') + '</th><th>' + SB.LT('Phone','Téléphone') + '</th><th>' + SB.LT('Last login','Dernière connexion') + '</th><th>' + SB.LT('Status','Statut') + '</th><th style="text-align:right">' + SB.LT('Actions','Actions') + '</th></tr></thead><tbody>' + d.users.map((u) => {
        const isSelf = SB.state.user && u.id === SB.state.user.id;
        return '<tr><td data-label="' + SB.LT('User','Utilisateur') + '"><div class="primary-cell">' + esc(u.full_name) + '</div><div class="secondary-cell">' + esc(u.email) + '</div></td>' +
          '<td data-label="' + SB.LT('Role','Rôle') + '"><span class="badge badge-soft">' + esc(codeOf(u.role_code)) + '</span> <span class="secondary-cell">' + esc((SB.ROLES[u.role_code] || {}).label || '') + '</span></td>' +
          '<td data-label="' + SB.LT('Phone','Téléphone') + '">' + esc(u.phone || '—') + '</td><td data-label="' + SB.LT('Last login','Dernière connexion') + '">' + (u.last_login ? SB.relTime(u.last_login)  : SB.LT('Never','Jamais')) + '</td>' + '<td data-label="' + SB.LT('Status','Statut') + '">' + SB.statusBadge(u.status) + '</td>' +
          '<td data-label="' + SB.LT('Actions','Actions') + '" class="actions">' + (canManage && !isSelf ? (u.status === 'active' ? '<button class="btn btn-sm btn-outline" data-suspend="' + u.id + '">' + SB.LT('Suspend','Suspendre')  + '</button>' : '<button class="btn btn-sm btn-success" data-activate="' + u.id + '">' + SB.LT('Activate','Activer') + '</button>') : '<span class="muted small">' + (isSelf ? SB.LT('You','Vous') : '—') + '</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      SB.bind($('#userTable', root), '[data-suspend]', 'click', async (e, b) => { const u = d.users.find((x) => x.id === b.dataset.suspend); if (await SB.confirmDialog(SB.LT('Suspend user','Suspendre l’utilisateur'), SB.LT('Suspend ','Suspendre ') + u.full_name + SB.LT('? All their sessions will be revoked.',' ? Toutes ses sessions seront révoquées.'), SB.LT('Suspend','Suspendre'), true)) { const r = await Store.saveEntity('users.php', 'suspend', { id: u.id }); if (r.ok === false) { SB.toast(r.error, 'warning'); return; } if (r.local) { u.status = 'suspended'; Store.log('USER_SUSPENDED', 'user', u.full_name); Store.save(); } else { await Store.refreshApiData(); } SB.toast(SB.LT('User suspended','Utilisateur suspendu'), 'success'); render(); } });
      SB.bind($('#userTable', root), '[data-activate]', 'click', async (e, b) => { const u = d.users.find((x) => x.id === b.dataset.activate); const r = await Store.saveEntity('users.php', 'activate', { id: u.id }); if (r.ok === false) { SB.toast(r.error, 'warning'); return; } if (r.local) { u.status = 'active'; Store.log('USER_ACTIVATED', 'user', u.full_name); Store.save(); } else { await Store.refreshApiData(); } SB.toast(u.full_name + SB.LT(' activated',' activé'), 'success'); render(); });
    };
    const codeOf = (c) => (SB.ROLES[c] || {}).short || c;
    const invite = $('#inviteUser', root);
    if (invite) invite.addEventListener('click', () => {
      formModal(SB.LT('Invite user','Inviter un utilisateur'), [
        { name: 'full_name', label: SB.LT('Full name','Nom complet'), required: true },
        { name: 'email', label: SB.LT('Email','E-mail'), type: 'email', required: true },
        { name: 'role_code', label: SB.LT('Role','Rôle'), type: 'select', options: Object.keys(SB.ROLES).map((c) => ({ value: c, label: SB.ROLES[c].label })) },
        { name: 'phone', label: SB.LT('Phone','Téléphone'), type: 'tel' }
      ], {}, async (v) => {
        if (d.users.some((x) => x.email.toLowerCase() === v.email.toLowerCase())) { SB.toast(SB.LT('A user with this email already exists','Un utilisateur avec cet e-mail existe déjà'), 'warning'); return; }
        const r = await Store.saveEntity('users.php', 'invite', { full_name: v.full_name, email: v.email, role_code: v.role_code });
        if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
        if (r.local) {
          d.users.push(Object.assign({ id: SB.uid('u'), status: 'invited', last_login: null }, v));
          Store.log('USER_INVITED', 'user', v.email + ' (' + v.role_code + ')'); Store.save(); SB.closeModal();
          SB.toast(SB.LT('Invitation created — activate the account from the list once accepted','Invitation créée — activez le compte depuis la liste une fois acceptée'), 'success'); render(); return;
        }
        await Store.refreshApiData(); SB.closeModal(); render();
        SB.toast(SB.LT('User created in the database. Temporary password (change on first login): ','Utilisateur créé dans la base de données. Mot de passe temporaire (à changer à la première connexion) : ') + (r.data.temp_password || SB.LT('(see server)','(voir le serveur)')), 'success', 15000);
      });
    });
    render();
  };

  /* ==========================================================================
     AUDIT LOG
     ========================================================================== */
  SB.views.audit = function (root) {
    const d = Store.data; let q = '';
    root.innerHTML = '<div class="card"><div class="toolbar"><div class="search"><input type="search" id="audSearch" placeholder="' + SB.LT('Search actor, action…','Rechercher acteur, action…') + '" aria-label="' + SB.LT('Search audit log','Rechercher le journal d’audit') + '"></div><button class="btn btn-sm btn-outline" id="audCsv">' + SB.icon('download') + ' ' + SB.LT('Export CSV','Exporter en CSV') + '</button></div><div id="audTable"></div></div>';
    const render = () => {
      const list = d.audit.filter((a) => !q || (a.actor + ' ' + a.action + ' ' + (a.role || '')).toLowerCase().includes(q));
      $('#audTable', root).innerHTML = list.length ? '<div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('When','Quand') + '</th><th>' + SB.LT('Actor','Acteur') + '</th><th>' + SB.LT('Action','Action') + '</th><th>' + SB.LT('Entity','Entité') + '</th></tr></thead><tbody>' + list.map((a) => '<tr><td data-label="' + SB.LT('When','Quand') + '" style="white-space:nowrap">' + SB.fmtShort(a.at) + ' ' + SB.fmtTime(a.at) + '</td><td data-label="' + SB.LT('Actor','Acteur') + '"><div class="primary-cell">' + esc(a.actor) + '</div><div class="secondary-cell">' + esc((SB.ROLES[a.role] || {}).short || a.role || '—') + '</div></td><td data-label="' + SB.LT('Action','Action') + '"><span class="badge badge-soft">' + esc(a.action) + '</span></td><td data-label="' + SB.LT('Entity','Entité') + '">' + esc(a.entity || '—') + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="empty"><div class="big">' + SB.icon('file-clock') + '</div>' + SB.LT('No audit entries match.','Aucune entrée d’audit ne correspond.') + '</div>';
    };
    $('#audSearch', root).addEventListener('input', (e) => { q = e.target.value.toLowerCase(); render(); });
    $('#audCsv', root).addEventListener('click', () => { exportCsv('audit-log.csv', ['When', 'Actor', 'Role', 'Action', 'Entity'], d.audit.map((a) => [a.at, a.actor, a.role, a.action, a.entity])); SB.toast(SB.LT('Audit log exported','Journal d’audit exporté'), 'success'); });
    render();
  };

  /* ==========================================================================
     REPORTS
     ========================================================================== */
  SB.views.reports = function (root) {
    const d = Store.data;
    const hist = d.history.slice().reverse();
    const avgOnTime = Math.round(hist.reduce((s, h) => s + h.onTimePct, 0) / hist.length);
    const totalTrips = hist.reduce((s, h) => s + h.trips, 0);
    const activeBuses = d.buses.filter((b) => b.status === 'active').length;
    const routeRows = d.routes.map((r) => {
      const students = SB.routeStudents(r.id).length;
      const trips = d.trips.filter((t) => t.route_id === r.id);
      const bus = d.buses.find((b) => trips.some((t) => t.bus_id === b.id));
      return { r, students, trips: trips.length, bus };
    });
    root.innerHTML = '<div class="stack">' +
      '<div class="grid grid-4">' + SB.statCard(SB.LT('Trips (12 days)','Trajets (12 jours)'), totalTrips, 'bus', '', SB.LT('Avg ','Moy. ') + Math.round(totalTrips / hist.length) + SB.LT(' / day',' / jour'), '') + SB.statCard(SB.LT('On-time performance','Ponctualité'), avgOnTime + '%', 'timer', 'cyan', SB.LT('Across all routes','Sur tous les trajets'), '') + SB.statCard(SB.LT('Students','Étudiants'), d.students.length, 'graduation-cap', 'green', d.routes.length + SB.LT(' routes in service',' trajets en service'), '') + SB.statCard(SB.LT('Fleet availability','Disponibilité de la flotte'), activeBuses + ' / ' + d.buses.length, 'bus', 'violet', d.buses.filter((b) => b.status === 'maintenance').length + SB.LT(' in maintenance',' en maintenance'), '') + '</div>' +
      '<div class="card"><div class="card-head"><div><h2>' + SB.LT('Daily trips','Trajets quotidiens') + '</h2><div class="sub">' + SB.LT('Last 12 school days','12 derniers jours de cours') + '</div></div><button class="btn btn-sm btn-outline" id="repCsv">' + SB.icon('download') + ' ' + SB.LT('Export CSV','Exporter en CSV') + '</button></div><div class="card-body"><div class="chart-box" id="repChart"></div></div></div>' +
      '<div class="card"><div class="card-head"><h2>' + SB.LT('Route utilisation','Utilisation des trajets') + '</h2></div><div class="card-body flush"><div class="table-wrap"><table class="table stack"><thead><tr><th>' + SB.LT('Route','Trajet') + '</th><th>' + SB.LT('Students','Étudiants') + '</th><th>' + SB.LT('Bus','Bus') + '</th><th>' + SB.LT('Utilisation','Utilisation') + '</th><th class="num">' + SB.LT('Trips','Trajets') + '</th></tr></thead><tbody>' + routeRows.map(({ r, students, trips, bus }) => {
        const pct = Math.min(100, Math.round((students / (bus ? bus.capacity : 40)) * 100));
        return '<tr><td data-label="' + SB.LT('Route','Trajet') + '"><div class="primary-cell"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + r.color + '"></span> ' + esc(r.name) + '</div><div class="secondary-cell">' + esc(r.direction === 'to_school' ? SB.LT('To IUG (Douala)','Vers IUG (Douala)') : SB.LT('From IUG (Douala)','De IUG (Douala)')) + '</div></td><td data-label="' + SB.LT('Students','Étudiants') + '">' + students + '</td><td data-label="' + SB.LT('Bus','Bus') + '">' + esc(bus ? bus.plate_no : '—') + '</td><td data-label="' + SB.LT('Utilisation','Utilisation') + '"><div class="progress" style="min-width:110px"><i style="width:' + pct + '%"></i></div><div class="secondary-cell">' + pct + '%</div></td><td data-label="' + SB.LT('Trips','Trajets') + '" class="num">' + trips + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div>' +
      '<p class="muted small">' + SB.LT('Reports are generated from the current (simulated) dataset. Once the reporting API is implemented, this screen will request','Les rapports sont générés à partir des données actuelles (simulées). Une fois l’API de rapports implémentée, cet écran demandera') + ' <code>api/reports.php</code>.</p></div>';
    $('#repChart').innerHTML = SB.charts.line(hist.map((h) => h.trips), hist.map((h) => SB.fmtShort(h.date)), 'var(--chart-1)');
    $('#repCsv').addEventListener('click', () => { exportCsv('report-trips.csv', ['Date', 'Trips', 'On-time %'], hist.map((h) => [h.date, h.trips, h.onTimePct])); SB.toast(SB.LT('Report exported','Rapport exporté'), 'success'); });
  };

  /* ==========================================================================
     SETTINGS
     ========================================================================== */
  SB.views.settings = function (root) {
    const d = Store.data, s = d.school, canCfg = SB.can('config.manage');
    root.innerHTML = '<div class="stack"><div class="card"><div class="card-head"><div><h2>' + SB.LT('School configuration','Configuration de l’établissement') + '</h2><div class="sub">' + esc(s.name) + SB.LT(' · code ',' · code ') + esc(s.code) + '</div></div><span class="badge badge-soft">' + esc(s.timezone) + '</span></div>' +
      '<div class="card-body"><div class="form-grid">' +
      fld('st_name', SB.LT('School name','Nom de l’établissement'), 'text', s.name, !canCfg) + fld('st_code', SB.LT('School code','Code de l’établissement'), 'text', s.code, !canCfg) +
      fld('st_tz', SB.LT('Timezone','Fuseau horaire'), 'text', s.timezone, !canCfg) + fld('st_geo', SB.LT('Geofence radius (m)','Rayon de géorepérage (m)'), 'number', s.geofence_radius_m, !canCfg) +
      fld('st_dwell', SB.LT('Dwell time (s)','Temps d’arrêt (s)'), 'number', s.dwell_seconds, !canCfg) + fld('st_stale', SB.LT('GPS stale threshold (s)','Seuil de données GPS obsolètes (s)'), 'number', s.stale_threshold_s, !canCfg) +
      fld('st_delay', SB.LT('Delay threshold (min)','Seuil de retard (min)'), 'number', s.delay_threshold_min, !canCfg) + fld('st_grace', SB.LT('Boarding grace period (min)','Délai de grâce d’embarquement (min)'), 'number', s.grace_period_minutes ?? 3, !canCfg, SB.LT('Time a student has to board after the driver records arrival at their stop. When it elapses the reservation expires and the seat becomes available.','Temps dont dispose un étudiant pour embarquer après l’enregistrement de l’arrivée par le chauffeur. À son expiration, la réservation expire et la place devient disponible.')) +
      fld('st_bk_ms', SB.LT('Morning booking opens','Ouverture réservation du matin'), 'time', (s.morning_booking_start || '06:00').slice(0, 5), !canCfg) + fld('st_bk_me', SB.LT('Morning booking closes','Fermeture réservation du matin'), 'time', (s.morning_booking_end || '07:40').slice(0, 5), !canCfg) +
      fld('st_bk_es', SB.LT('Evening booking opens','Ouverture réservation du soir'), 'time', (s.evening_booking_start || '16:00').slice(0, 5), !canCfg, SB.LT('Students book only inside these windows (both runs go TO IUG; the bus reaches their route when booking opens). Admins can book any time.','Les étudiants ne réservent que dans ces créneaux (les deux trajets vont VERS l’IUG ; le bus arrive sur leur trajet à l’ouverture). Les admins peuvent réserver à tout moment.')) + fld('st_bk_ee', SB.LT('Evening booking closes','Fermeture réservation du soir'), 'time', (s.evening_booking_end || '17:00').slice(0, 5), !canCfg) +
      fld('st_quiet', SB.LT('Quiet hours','Heures de silence'), 'text', (s.quiet_hours_start || '') + ' – ' + (s.quiet_hours_end || ''), true, SB.LT('Read-only summary','Résumé en lecture seule')) +
      '</div>' + (canCfg ? '<div style="display:flex;justify-content:flex-end;margin-top:16px"><button class="btn btn-primary" id="saveCfg">' + SB.LT('Save configuration','Enregistrer la configuration') + '</button></div>' : '<p class="small muted" style="margin-top:12px">' + SB.LT('Your role can view this configuration but not change it (requires','Votre rôle peut consulter cette configuration mais pas la modifier (requiert') + ' <code>config.manage</code>).</p>') + '</div></div>' +
      '<div class="card"><div class="card-head"><div><h2>' + SB.LT('Appearance','Apparence') + '</h2><div class="sub">' + SB.LT('Theme preference is stored on this device','Le thème est enregistré sur cet appareil') + '</div></div></div><div class="card-body"><div class="chip-row"><button class="chip ' + (SB.state.theme === 'light' ? 'active' : '') + '" id="setLight">' + SB.icon('sun') + ' ' + SB.LT('Light','Clair') + '</button><button class="chip ' + (SB.state.theme === 'dark' ? 'active' : '') + '" id="setDark">' + SB.icon('moon') + ' ' + SB.LT('Dark','Sombre') + '</button></div></div></div>' +
      '<div class="card"><div class="card-head"><div><h2>' + (SB.state.apiMode ? SB.LT('Database connection','Connexion à la base de données') : SB.LT('Sample data','Données d’exemple')) + '</h2><div class="sub">' + (SB.state.apiMode ? SB.LT('This app is connected directly to the MySQL database — changes above are saved on the server','Cette application est connectée directement à la base de données MySQL — les modifications ci-dessus sont enregistrées sur le serveur') : SB.LT('The frontend currently runs on a simulated dataset stored in this browser','L’interface utilise actuellement un jeu de données simulées enregistré dans ce navigateur')) + '</div></div></div><div class="card-body"><div class="banner"><span class="b-ico">' + SB.icon('database-zap') + '</span><div class="grow">' + (SB.state.apiMode ? '<strong>' + SB.LT('Connected to the database.','Connecté à la base de données.') + '</strong> ' + SB.LT('Buses, drivers, routes, students, trips and bookings you change here are written to MySQL via the API.','Les bus, chauffeurs, trajets, étudiants, trajets et réservations modifiés ici sont écrits dans MySQL via l’API.') : '<strong>' + SB.LT('Simulated data.','Données simulées.') + '</strong> ' + SB.LT('Live positions, telemetry and alerts are simulated on this device. Reset to restore the original sample data (buses, routes, students, trips, alerts).','Les positions en direct, la télémétrie et les alertes sont simulées sur cet appareil. Réinitialisez pour restaurer les données d’exemple d’origine (bus, trajets, étudiants, trajets, alertes).') + '</div><button class="btn btn-sm btn-danger" id="resetSample">' + SB.LT('Reset sample data','Réinitialiser les données d’exemple') + '</button>') + '</div></div></div>' +
      '</div>';
    function fld(id, label, type, val, disabled, hint) { return '<div><label for="' + id + '">' + esc(label) + '</label><input id="' + id + '" type="' + type + '" value="' + esc(val ?? '') + '"' + (disabled ? ' disabled' : '') + '>' + (hint ? '<div class="small muted" style="margin-top:3px">' + esc(hint) + '</div>' : '') + '</div>'; }
    const save = $('#saveCfg', root);
    if (save) save.addEventListener('click', async () => {
      const vals = {
        name: $('#st_name', root).value.trim() || s.name, code: $('#st_code', root).value.trim() || s.code, timezone: $('#st_tz', root).value.trim() || 'UTC',
        geofence_radius_m: Number($('#st_geo', root).value) || 80, dwell_seconds: Number($('#st_dwell', root).value) || 20, stale_threshold_s: Number($('#st_stale', root).value) || 60, delay_threshold_min: Number($('#st_delay', root).value) || 10,
        grace_period_minutes: Math.max(0.1, Number($('#st_grace', root).value) || 3),
        morning_booking_start: ($('#st_bk_ms', root) || {}).value || '06:00', morning_booking_end: ($('#st_bk_me', root) || {}).value || '07:40',
        evening_booking_start: ($('#st_bk_es', root) || {}).value || '16:00', evening_booking_end: ($('#st_bk_ee', root) || {}).value || '17:00'
      };
      if (Store.apiOn()) {
        const r = await Store.saveEntity('schools.php', 'update_config', Object.assign({ school_id: s.id || (SB.state.user && SB.state.user.school_id) }, vals));
        if (r.ok === false) { SB.toast(r.error, 'warning'); return; }
        if (!r.local) { await Store.refreshApiData(); const sn = $('#schoolName'); if (sn) { sn.textContent = Store.data.school.short_name || Store.data.school.name; sn.title = Store.data.school.name; } SB.toast(SB.LT('Configuration saved to the database','Configuration enregistrée dans la base de données'), 'success'); return; }
      }
      Object.assign(s, vals);
      s.morning_booking_start = vals.morning_booking_start; s.morning_booking_end = vals.morning_booking_end;
      s.evening_booking_start = vals.evening_booking_start; s.evening_booking_end = vals.evening_booking_end;
      s.booking_windows = { morning: { start: vals.morning_booking_start, end: vals.morning_booking_end }, evening: { start: vals.evening_booking_start, end: vals.evening_booking_end } };
      Store.log('CONFIG_UPDATED', 'school', 'geofence=' + s.geofence_radius_m + 'm, delay=' + s.delay_threshold_min + 'min, grace=' + s.grace_period_minutes + 'min, booking morning=' + vals.morning_booking_start + '-' + vals.morning_booking_end + ', evening=' + vals.evening_booking_start + '-' + vals.evening_booking_end); Store.save();
      $('#schoolName').textContent = s.short_name || s.name; $('#schoolName').title = s.name; SB.toast(SB.LT('Configuration saved','Configuration enregistrée'), 'success');
    });
    $('#setLight', root).addEventListener('click', () => { SB.applyTheme('light'); SB.render(); });
    $('#setDark', root).addEventListener('click', () => { SB.applyTheme('dark'); SB.render(); });
    const resetBtn = $('#resetSample', root); if (resetBtn) resetBtn.addEventListener('click', async () => { if (await SB.confirmDialog(SB.LT('Reset sample data','Réinitialiser les données d’exemple'), SB.LT('Restore the original sample dataset? All changes you made on this device will be lost.','Restaurer le jeu de données d’exemple d’origine ? Toutes les modifications faites sur cet appareil seront perdues.'), SB.LT('Reset','Réinitialiser'), true)) { Store.reset(); SB.toast(SB.LT('Sample data restored','Données d’exemple restaurées'), 'success'); setTimeout(() => location.reload(), 500); } });
  };
})();

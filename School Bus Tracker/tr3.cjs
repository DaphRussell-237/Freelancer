const fs=require('fs');
let s=fs.readFileSync('assets/js/dispatcher.js','utf8');
let misses=[];
function rep(a,b){ const n=s.split(a).length-1; if(!n){misses.push(a.slice(0,110)); return;} s=s.split(a).join(b); }
// fix double quote artefacts: + ' + SB.LT  -> + SB.LT  (only where it creates stray string; but generic pattern is exactly the bug)
rep(`+ ' + SB.LT(`, `+ SB.LT(`);
rep(`SB.icon('plus') + ' New trip`, `SB.icon('plus') + SB.LT(' New trip',' Nouveau trajet') + '`);
rep(`>Scheduled ' + esc(s.scheduled_time)`, `>' + SB.LT('Scheduled ','Programmé à ') + esc(s.scheduled_time) + '`);
rep(`['Direction', SB.LT(`, `[SB.LT('Direction','Sens'), SB.LT(`);
// Alerts
rep(`list.length + ' alert' + (list.length === 1 ? '' : 's')`, `list.length + SB.LT(' alert',' alerte') + (list.length === 1 ? '' : SB.LT('s','s'))`);
rep `<th>Severity</th><th>Alert</th><th>Route / Trip</th><th>When</th><th>Status</th>`;
// use explicit replacements below (above line intentionally fails pattern, ignored)
misses.pop();
rep('<th>Severity</th><th>Alert</th><th>Route / Trip</th><th>When</th><th>Status</th><th style="text-align:right">Action</th>', `<th>' + SB.LT('Severity','Gravité') + '</th><th>' + SB.LT('Alert','Alerte') + '</th><th>' + SB.LT('Route / Trip','Trajet') + '</th><th>' + SB.LT('When','Quand') + '</th><th>' + SB.LT('Status','Statut') + '</th><th style="text-align:right">' + SB.LT('Action','Action') + '</th>`);
rep('data-label="Severity"', `data-label="' + SB.LT('Severity','Gravité') + '"`);
rep('data-label="Alert"', `data-label="' + SB.LT('Alert','Alerte') + '"`);
rep('data-label="Route / Trip"', `data-label="' + SB.LT('Route / Trip','Trajet') + '"`);
rep('data-label="When"', `data-label="' + SB.LT('When','Quand') + '"`);
rep('data-label="Action"', `data-label="' + SB.LT('Action','Action') + '"`);
rep('>Acknowledge</button>', `>' + SB.LT('Acknowledge','Confirmer') + '</button>`);
rep('>Create incident</button>', `>' + SB.LT('Create incident','Créer un incident') + '</button>`);
rep('>No alerts in this view.</div>', `>' + SB.LT('No alerts in this view.','Aucune alerte dans cette vue.') + '</div>`);
rep("'Alert acknowledged'", "SB.LT('Alert acknowledged','Alerte confirmée')");
rep("'Incident created from alert'", "SB.LT('Incident created from alert','Incident créé à partir de l’alerte')");
// Incidents
rep('>Incidents reported by drivers, dispatchers or generated from alerts.</p>', `>' + SB.LT('Incidents reported by drivers, dispatchers or generated from alerts.','Incidents signalés par les conducteurs, l’équipe de répartition ou générés à partir d’alertes.') + '</p>`);
rep("SB.icon('plus') + ' Report incident'", "SB.icon('plus') + SB.LT(' Report incident',' Signaler un incident')");
rep("cap(f.replace('_', ' '))", "trCap(f)");
rep('<th>Type</th><th>Severity</th><th>Trip / Route</th><th>Reported</th><th>Status</th><th style="text-align:right">Action</th>', `<th>' + SB.LT('Type','Type') + '</th><th>' + SB.LT('Severity','Gravité') + '</th><th>' + SB.LT('Trip / Route','Trajet') + '</th><th>' + SB.LT('Reported','Signalé le') + '</th><th>' + SB.LT('Status','Statut') + '</th><th style="text-align:right">' + SB.LT('Action','Action') + '</th>`);
rep('data-label="Type"', `data-label="' + SB.LT('Type','Type') + '"`);
rep('data-label="Trip / Route"', `data-label="' + SB.LT('Trip / Route','Trajet') + '"`);
rep('data-label="Reported"', `data-label="' + SB.LT('Reported','Signalé le') + '"`);
rep('>Open</button>', `>' + SB.LT('Open','Ouvrir') + '</button>`);
rep('>No incidents in this view.</div>', `>' + SB.LT('No incidents in this view.','Aucun incident dans cette vue.') + '</div>`);
rep("open: ['acknowledged', 'Acknowledge']", "open: ['acknowledged', SB.LT('Acknowledge','Confirmer')]");
rep("acknowledged: ['in_review', 'Move to review']", "acknowledged: ['in_review', SB.LT('Move to review','Passer en examen')]");
rep("in_review: ['closed', 'Close incident']", "in_review: ['closed', SB.LT('Close incident','Clore l’incident')]");
rep("'Reported ' + SB.relTime(inc.created_at)", "SB.LT('Reported ','Signalé ') + SB.relTime(inc.created_at) + '");
rep("'No description provided.'", "SB.LT('No description provided.','Aucune description fournie.')");
rep("'Incident updated'", "SB.LT('Incident updated','Incident mis à jour')");
// new incident form - careful: patterns inside single-quoted JS string: '<...>' + SB.LT(...) + '</...>'
rep('<h2>Report incident</h2>', `<h2>' + SB.LT('Report incident','Signaler un incident') + '</h2>`);
rep('<label for="incType">Type</label>', `<label for="incType">' + SB.LT('Type','Type') + '</label>`);
rep('<option>Traffic delay</option>', `<option value="Traffic delay">' + SB.LT('Traffic delay','Retard dû au trafic') + '</option>`);
rep('<option>Vehicle issue</option>', `<option value="Vehicle issue">' + SB.LT('Vehicle issue','Problème de véhicule') + '</option>`);
rep('<option>Route deviation</option>', `<option value="Route deviation">' + SB.LT('Route deviation','Écart d’itinéraire') + '</option>`);
rep('<option>Discipline</option>', `<option value="Discipline">' + SB.LT('Discipline','Discipline') + '</option>`);
rep('<option>Medical</option>', `<option value="Medical">' + SB.LT('Medical','Médical') + '</option>`);
rep('<option>Other</option>', `<option value="Other">' + SB.LT('Other','Autre') + '</option>`);
rep('<label for="incSev">Severity</label>', `<label for="incSev">' + SB.LT('Severity','Gravité') + '</label>`);
rep('<option>low</option><option selected>medium</option><option>high</option><option>critical</option>', `<option value="low">' + SB.LT('low','faible') + '</option><option value="medium" selected>' + SB.LT('medium','moyenne') + '</option><option value="high">' + SB.LT('high','élevée') + '</option><option value="critical">' + SB.LT('critical','critique') + '</option>`);
rep('<label for="incTrip">Trip</label>', `<label for="incTrip">' + SB.LT('Trip','Trajet') + '</label>`);
rep('<label for="incDesc">Description</label>', `<label for="incDesc">' + SB.LT('Description','Description') + '</label>`);
rep('placeholder="What happened?"', `placeholder="' + SB.LT('What happened?','Que s’est-il passé ?') + '"`);
rep('data-close="1">Cancel</button>', `data-close="1">' + SB.LT('Cancel','Annuler') + '</button>`);
rep('id="incSave">Report incident</button>', `id="incSave">' + SB.LT('Report incident','Signaler un incident') + '</button>`);
rep("'Please add a short description'", "SB.LT('Please add a short description','Veuillez ajouter une courte description')");
rep("'Incident reported'", "SB.LT('Incident reported','Incident signalé')");
fs.writeFileSync('assets/js/dispatcher.js', s);
console.log(JSON.stringify(misses));
/* ==========================================================================
   School Bus Tracker — EN <-> FR language switch (assets/js/lang.js)
   Loaded before app.js. SB.lang.t(key) translates UI strings; views re-render
   on toggle. English is the source language; French entries override it.
   The choice is remembered per browser (localStorage sbt_lang).
   ========================================================================== */
(function () {
  'use strict';
  const SB = (window.SB = window.SB || {});
  const KEY = 'sbt_lang';
  let current = 'en';
  try { const v = localStorage.getItem(KEY); if (v === 'fr' || v === 'en') current = v; } catch (e) { /* ignore */ }

  const FR = {
    // chrome / shell
    signin: 'Se connecter', signingin: 'Connexion…', signout: 'Se déconnecter', switchaccount: 'Changer de compte',
    overview: 'Aperçu', live: 'Carte en direct', trips: 'Trajets', bookings: 'Réservations de places', alerts: 'Alertes',
    incidents: 'Incidents', buses: 'Bus', drivers: 'Chauffeurs', routes: 'Itinéraires et arrêts', students: 'Étudiants',
    reports: 'Rapports', audit: 'Journal d’audit', users: 'Utilisateurs et rôles', settings: 'Paramètres',
    mytrip: 'Mon trajet', mybus: 'Mon bus', notifications: 'Notifications', myworkspace: 'Mon espace',
    loading: 'Chargement…', loadingworkspace: 'Chargement de votre espace…', dashboard: 'Tableau de bord',
    skip: 'Aller au contenu', openmenu: 'Ouvrir le menu', closemenu: 'Fermer le menu', lighttheme: 'Thème clair', darktheme: 'Thème sombre',
    livepill: 'En direct', pausedpill: 'En pause', running: 'en cours', alllogged: 'Toutes les actions sont journalisées',
    new: 'Nouveau', close: 'Fermer', cancel: 'Annuler', confirm: 'Confirmer', save: 'Enregistrer', delete: 'Supprimer',
    edit: 'Modifier', add: 'Ajouter', search: 'Rechercher', actions: 'Actions', status: 'Statut', active: 'Actif',
    review: 'Examiner', markallread: 'Tout marquer comme lu', nonprofit: 'Aucune notification pour le moment.',
    screenUnavailable: 'Cet écran n’est pas disponible pour votre rôle.', renderError: 'Une erreur est survenue lors de l’affichage de cet écran.',
    footer: 'Suivi de bus scolaire · Institut Universitaire du Golfe de Guinée (IUG)',
    // login page
    email: 'Adresse e-mail', password: 'Mot de passe', yourpassword: 'Votre mot de passe', remember: 'Se souvenir de moi',
    forgot: 'Mot de passe oublié ?', show: 'Afficher', hide: 'Masquer', showpassword: 'Afficher le mot de passe', hidepassword: 'Masquer le mot de passe',
    hintAuth: 'Protégé par des permissions basées sur les rôles et la journalisation d’audit.<br>Connectez-vous avec le compte fourni par votre administrateur.',
    brandSub: 'Institut Universitaire du Golfe de Guinée (IUG) — suivi de bus en direct à Douala, au Cameroun.',
    sideTitle: 'Chaque trajet,<br>visible en temps réel.', featLive: 'Carte en direct', featFleet: 'Flotte et itinéraires',
    featAlerts: 'Alertes instantanées', featSeats: 'Réservation de places', featStudent: 'Vue étudiant',
    statTables: 'tables de données', statRoles: 'rôles', statPerms: 'permissions',
    // page titles (TITLES)
    t_overview_sub: 'État du réseau en un coup d’œil', t_live: 'Positions des bus en temps réel et état des zones',
    t_trips: 'Trajets', t_trips_sub: 'Programme du jour et historique', t_bookings_sub: 'Réservez des places pour les étudiants et suivez les embarquements',
    t_alerts_sub: 'Alertes opérationnelles à traiter', t_incidents_sub: 'Incidents signalés dans la flotte',
    t_buses_sub: 'Registre de la flotte et conformité', t_drivers_sub: 'Équipe de chauffeurs et validité des permis',
    t_routes_sub: 'Plans d’itinéraires, arrêts et horaires', t_students_sub: 'Registre des étudiants et affectations de transport',
    t_reports_sub: 'Aperçus opérationnels et exports', t_audit_sub: 'Journal d’activité immuable',
    t_users_sub: 'Comptes, rôles et accès', t_settings_sub: 'Configuration de l’école et données d’exemple',
    t_mytrip_sub: 'Trajet du jour et navigation en direct', t_mybus_sub: 'État en direct de votre bus', t_notif_sub: 'Actualités de votre bus',
    // status badges
    st_active: 'Actif', st_started: 'Démarré', st_completed: 'Terminé', st_scheduled: 'Programmé', st_paused: 'En pause',
    st_maintenance: 'Maintenance', st_suspended: 'Suspendu', st_inactive: 'Inactif', st_open: 'Ouvert', st_acknowledged: 'Pris en charge',
    st_in_review: 'En examen', st_closed: 'Fermé', st_retired: 'Retiré', st_invited: 'Invité', st_cancelled: 'Annulé',
    st_reserved: 'Réservé', st_occupied: 'Occupé', st_expired: 'Expiré', st_available: 'Disponible',
    sev_low: 'Faible', sev_medium: 'Moyen', sev_high: 'Élevé', sev_critical: 'Critique',
    role_adm: 'Administrateur', role_drv: 'Chauffeur', role_stu: 'Étudiant',
    // common form / table words
    programme: 'Filière', level: 'Niveau', matricule: 'N° matricule', routeto: 'Itinéraire vers l’IUG',
    route: 'Itinéraire', stop: 'Arrêt', bus: 'Bus', driver: 'Chauffeur', student: 'Étudiant', name: 'Nom',
    to_iug: 'Vers l’IUG (Douala)', from_iug: 'Depuis l’IUG (Douala)', morning: 'Matin', evening: 'Soir',
    justnow: 'à l’instant', minago: 'min', ago: 'il y a', seats: 'places', seat: 'place', free: 'Libre',
    // toasts / auth messages
    invalidCreds: 'E-mail ou mot de passe invalide.', enterCreds: 'Veuillez saisir votre e-mail et votre mot de passe.',
    serverUnreach: 'Impossible de joindre le serveur. Vérifiez que le backend (PHP 8+) fonctionne.',
    signinFailed: 'Échec de la connexion. Veuillez réessayer.',
    resetSent: 'Si ce compte existe, un lien de réinitialisation a été envoyé à votre e-mail.',
    enterEmailReset: 'Saisissez votre e-mail ci-dessus, puis cliquez sur « Mot de passe oublié ? ».',
    endSession: 'Terminer votre session sur cet appareil ?', signedout: 'Vous êtes déconnecté.',
    t_live_sub: 'Positions des bus en temps réel et état des zones',
    openacct: 'Ouvrir', nowbadge: 'Actuel', newbadge: 'Nouveau',
    langName: 'Français'
  };

  function t(key) {
    if (current === 'fr' && Object.prototype.hasOwnProperty.call(FR, key)) return FR[key];
    return key;
  }
  function get() { return current; }
  function set(lang) {
    current = lang === 'fr' ? 'fr' : 'en';
    try { localStorage.setItem(KEY, current); } catch (e) { /* ignore */ }
    try { document.cookie = KEY + '=' + current + '; path=/; max-age=31536000; SameSite=Lax'; } catch (e) { /* ignore */ }
    try { document.documentElement.lang = current; } catch (e) { /* ignore */ }
    return current;
  }
  function toggle() { return set(current === 'fr' ? 'en' : 'fr'); }

  SB.lang = { t, get, set, toggle, FR, isFr: () => current === 'fr' };
  set(current); // normalize html lang + storage
})();

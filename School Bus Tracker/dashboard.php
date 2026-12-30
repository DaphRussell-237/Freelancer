<?php
// School Bus Tracker — authenticated dashboard shell.
// All views are rendered client-side by assets/js/app.js (+ role modules).
// Access control is also enforced by the APIs (api/*.php); this page only hosts the UI.
?>
<!doctype html>
<html lang="<?php echo htmlspecialchars(isset($_COOKIE['sbt_lang']) && $_COOKIE['sbt_lang']==='fr' ? 'fr' : 'en'); ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dashboard · School Bus Tracker</title>
<meta name="description" content="Live school bus tracking dashboard for administrators, drivers and students.">
<link rel="stylesheet" href="assets/vendor/leaflet/leaflet.css">
<link rel="stylesheet" href="assets/css/style.css?v=<?php echo filemtime('assets/css/style.css'); ?>">
<link rel="icon" type="image/webp" href="assets/img/iug-logo.webp">
<meta name="theme-color" content="#15803d">
</head>
<body class="app-body">
<a class="skip-link" href="#main">Skip to content</a>

<div class="app-shell">
  <!-- Sidebar -->
  <aside class="sidebar" id="sidebar" aria-label="Primary">
    <div class="sidebar-brand">
      <span class="brand-logo" aria-hidden="true"><img src="assets/img/iug-logo.webp" alt=""></span>
      <div><strong>Bus Tracker</strong><small id="schoolName">Institut Universitaire du Golfe de Guinée</small></div>
      <button class="icon-btn sidebar-close" id="sidebarClose" aria-label="Close menu"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg></button>
    </div>
    <nav id="mainNav" class="nav"></nav>
    <div class="sidebar-foot">
      <div class="user-chip">
        <span class="avatar" id="userAvatar">?</span>
        <div class="user-meta"><strong id="userName">—</strong><small id="userRole">—</small></div>
      </div>
      <button class="btn btn-ghost btn-block hidden" id="switchBtn" type="button"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m17 2 4 4-4 4" /><path d="M3 11v-1a4 4 0 0 1 4-4h14" /><path d="m7 22-4-4 4-4" /><path d="M21 13v1a4 4 0 0 1-4 4H3" /></svg><span>Switch account</span></button>
      <button class="btn btn-ghost btn-block" id="logoutBtn" type="button"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" x2="9" y1="12" y2="12" /></svg><span>Sign out</span></button>
    </div>
  </aside>
  <div class="scrim" id="scrim" hidden></div>

  <!-- Main -->
  <div class="main-col">
    <header class="topbar">
      <button class="icon-btn menu-btn" id="menuBtn" aria-label="Open menu" aria-controls="sidebar"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></svg></button>
      <div class="topbar-title">
        <h1 id="pageTitle">Dashboard</h1>
        <p id="pageSub" class="muted">Overview</p>
      </div>
      <div class="topbar-actions">
        <button type="button" class="btn btn-outline btn-sm" id="langToggle" aria-label="Changer de langue / Switch language">FR</button>
        <span class="live-pill" id="livePill"><span class="dot"></span> Live</span>
        <button class="icon-btn" id="notifBtn" aria-label="Notifications"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10.268 21a2 2 0 0 0 3.464 0" /><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" /></svg><span class="badge-dot hidden" id="notifDot"></span></button>
        <div class="theme-toggle" role="group" aria-label="Theme">
          <button type="button" id="themeLight" aria-label="Light theme"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></svg></button>
          <button type="button" id="themeDark" aria-label="Dark theme"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" /></svg></button>
        </div>
      </div>
    </header>
    <main id="main" class="content" tabindex="-1">
      <div id="viewRoot"><div class="loading">Loading your workspace…</div></div>
    </main>
    <footer class="app-foot" id="appFoot">School Bus Tracker · Institut Universitaire du Golfe de Guinée (IUG) · All actions are audit-logged</footer>
  </div>
</div>

<!-- Notification drawer -->
<div id="drawerRoot"></div>
<!-- Modal root -->
<div id="modalRoot"></div>
<!-- Toasts -->
<div id="toastRoot" class="toast-root" aria-live="polite"></div>

<!-- Leaflet (BSD-2-Clause) + OpenStreetMap tiles, Nominatim place search & OSRM road routing — no API key required. The map falls back to a built-in SVG map if Leaflet is absent. -->
<script src="assets/vendor/leaflet/leaflet.js?v=<?php echo filemtime('assets/vendor/leaflet/leaflet.js'); ?>"></script>
<script src="assets/js/lang.js?v=<?php echo filemtime('assets/js/lang.js'); ?>"></script>
<script src="assets/js/icons.js?v=<?php echo filemtime('assets/js/icons.js'); ?>"></script>
<script src="assets/js/api.js?v=<?php echo filemtime('assets/js/api.js'); ?>"></script>
<script src="assets/js/app.js?v=<?php echo filemtime('assets/js/app.js'); ?>"></script>
<script src="assets/js/osm.js?v=<?php echo filemtime('assets/js/osm.js'); ?>"></script>
<script src="assets/js/admin.js?v=<?php echo filemtime('assets/js/admin.js'); ?>"></script>
<script src="assets/js/dispatcher.js?v=<?php echo filemtime('assets/js/dispatcher.js'); ?>"></script>
<script src="assets/js/driver.js?v=<?php echo filemtime('assets/js/driver.js'); ?>"></script>
<script src="assets/js/student.js?v=<?php echo filemtime('assets/js/student.js'); ?>"></script>
</body>
</html>

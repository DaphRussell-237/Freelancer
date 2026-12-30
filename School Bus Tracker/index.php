<?php
// School Bus Tracker — public entry / login page.
// The SPA session (if any) is detected in assets/js/app.js and redirected to the dashboard.
?>
<!doctype html>
<html lang="<?php echo htmlspecialchars(isset($_COOKIE['sbt_lang']) && $_COOKIE['sbt_lang']==='fr' ? 'fr' : 'en'); ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · School Bus Tracker</title>
<meta name="description" content="Track school buses live in Douala, Cameroon — manage routes, drivers, students and alerts for schools, drivers and students.">
<link rel="stylesheet" href="assets/css/style.css?v=<?php echo filemtime('assets/css/style.css'); ?>">
<link rel="icon" type="image/webp" href="assets/img/iug-logo.webp">
<meta name="theme-color" content="#15803d">
</head>
<body class="auth-body">
<main class="auth-wrap">
  <section class="auth-card" aria-labelledby="authTitle">
    <div style="display:flex;justify-content:flex-end;margin-bottom:6px"><button type="button" class="btn btn-outline btn-sm" id="langToggle" aria-label="Changer de langue / Switch language">FR</button></div>
    <div class="brand auth-brand">
      <span class="brand-logo lg" aria-hidden="true"><img src="assets/img/iug-logo.webp" alt=""></span>
      <div>
        <h1 id="authTitle">School Bus Tracker</h1>
        <p>Institut Universitaire du Golfe de Guinée (IUG) — live school bus tracking in Douala, Cameroon.</p>
      </div>
    </div>

    <form id="loginForm" novalidate>
      <div class="field">
        <label for="email">Email address</label>
        <input id="email" name="email" type="email" autocomplete="username" required placeholder="you@iug.cm" inputmode="email">
      </div>
      <div class="field">
        <label for="password">Password</label>
        <div class="input-row">
          <input id="password" name="password" type="password" autocomplete="current-password" required placeholder="Your password">
          <button type="button" id="togglePw" class="btn btn-ghost btn-sm" aria-label="Show password"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></svg><span>Show</span></button>
        </div>
      </div>
      <div class="form-row-between">
        <label class="check"><input type="checkbox" id="remember" checked> Remember me</label>
        <button type="button" class="link-btn" id="forgotBtn">Forgot password?</button>
      </div>
      <div id="authError" class="alert alert-danger hidden" role="alert"></div>
      <div id="authOk" class="alert alert-success hidden" role="status"></div>
      <button class="btn btn-primary btn-block" type="submit" id="loginBtn">Sign in to dashboard</button>
      <p class="hint">Protected by role-based permissions and audit logging.<br>Sign in with the account provided by your school administrator.</p>
    </form>
  </section>

  <aside class="auth-side" aria-hidden="true">
    <div class="auth-side-inner">
      <h2>Every journey,<br>visible in real time.</h2>
      <ul class="feature-list">
        <li><strong>Live map</strong> — buses, stops &amp; geofence arrivals</li>
        <li><strong>Fleet &amp; routes</strong> — buses, drivers, stops and timetables</li>
        <li><strong>Instant alerts</strong> — delays, route deviations and incidents</li>
        <li><strong>Seat booking</strong> — admin-managed seats, student self-booking windows &amp; boarding grace period</li>
        <li><strong>Student view</strong> — seat status and “board now” window</li>
      </ul>
      <div class="auth-stats">
        <div><strong>24</strong><span>data tables</span></div>
        <div><strong>3</strong><span>roles</span></div>
        <div><strong>26</strong><span>permissions</span></div>
      </div>
    </div>
  </aside>
</main>
<script src="assets/js/lang.js?v=<?php echo filemtime('assets/js/lang.js'); ?>"></script>
<script src="assets/js/icons.js?v=<?php echo filemtime('assets/js/icons.js'); ?>"></script>
<script src="assets/js/api.js?v=<?php echo filemtime('assets/js/api.js'); ?>"></script>
<script src="assets/js/app.js?v=<?php echo filemtime('assets/js/app.js'); ?>"></script>
</body>
</html>

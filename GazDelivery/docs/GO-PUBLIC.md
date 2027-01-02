# GazDelivery — make the APK work on ANY phone (no PC needed)

Status of the code (done): backend routing works under any host subpath,
the app's server address is configurable, HTTP is blocked except local dev,
demo passwords are off the login screen, and a signed release APK was rebuilt.

The ONE thing code cannot do: create your public hosting account.
Follow these steps, then send back ONLY your backend URL (no passwords).

## Step 1 — Create the free hosting account (your email)
1. Go to https://x10hosting.com/signup — create the free "x10 Basic" account.
2. Verify by email, sign in, add x10 Basic, choose a free subdomain
   e.g. gazdelivery.x10.mx  (500 MB, 2 MySQL DBs, $0 forever, no card).
3. REMEMBER: log in at least every 30 days or the free account can be removed.

## Step 2 — Create the MySQL database (DirectAdmin panel)
1. "MySQL Management" -> create a database. Note the FULL db name, user, password
   (keep them in the panel only — never paste them in chat).
2. phpMyAdmin -> Import -> choose backend/database/schema.sql -> Go.
   Then Import -> backend/database/seed.sql -> Go.

## Step 3 — Upload the backend
1. File Manager -> domains/<your-subdomain>/public_html/
2. Upload share/GazDelivery-backend.zip and extract it there, OR upload the
   backend/ folder contents (index.php, .htaccess, lib/, database/) as-is.
   Final path should be: public_html/backend/index.php
   Do NOT upload your local config.php.

## Step 4 — Create config.php ON THE SERVER
1. In backend/, copy config.example.php -> config.php
2. Edit it: db_host, db_name, db_user, db_pass from Step 2, and set
   'jwt_secret' to a LONG random string (32+ chars).
3. Leave MTN / Orange / FCM fields empty for now (simulation / no-op modes).
4. Enable HTTPS/SSL for the subdomain in DirectAdmin if offered free.

## Step 5 — Verify in your browser (no app needed)
- https://<your-subdomain>/backend/health
  -> expect {"success":true,"data":{...}} with station/order counts
- https://<your-subdomain>/backend/services/status
  -> shows mtn/orange simulated, fcm disabled — that's correct for now.

## Step 6 — Send the URL back here (URL only, never passwords)
e.g. https://gazdelivery.x10.mx/backend
The APK will be rebuilt with YOUR URL baked in, signature-verified, and
copied to share/GazDelivery.apk. That build works on any phone anywhere —
your PC does not need to be on, and no home Wi-Fi is needed.

## After first real users
- Change or delete the seeded demo accounts (password password123).
- Keep release-keystore.jks backed up privately — losing it means you can
  never update the app under the same identity.

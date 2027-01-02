# GazDelivery on x10Hosting (free) — deployment steps

Provider: x10Hosting free "x10 Basic" — https://x10hosting.com/signup
Plan facts: $0 forever, no credit card, 500 MB space, 2 MySQL databases,
DirectAdmin panel, free subdomain (.x10.mx / .x10.bz / .elementfx.com / .x10.network).
Rule to remember: log in to the x10 account portal at least every 30 days
(or the account can be suspended/removed). Files >10 MB are auto-removed
(our backend zip is ~19 KB, fine).

## 1. Create the account
1. Open https://x10hosting.com/signup and create the free account (email + username/password; no card).
2. Verify via the email activation link.
3. Sign in → add x10 Basic → choose a free subdomain, e.g. `gazdelivery.x10.mx`
   (or your own domain if you have one).

## 2. Create the MySQL database (DirectAdmin)
1. In DirectAdmin: **MySQL Management** → create a database (note the full
   database name, user, password — keep them in the panel/file manager only;
   never paste passwords in chat).
2. Click **phpMyAdmin** for that database → **Import** →
   `backend/database/schema.sql` → Go. Then import `backend/database/seed.sql` the same way.

## 3. Upload the backend files (DirectAdmin File Manager or FTP)
1. Open **File Manager**, go to `domains/<your-subdomain>/public_html/`.
2. Create a folder `backend/` and upload these files into it (the zip in
   `share/GazDelivery-backend.zip` contains exactly this set):
   - `backend/index.php`
   - `backend/.htaccess`            (routing + blocks web access to config/SQL)
   - `backend/lib/db.php`, `backend/lib/payments.php`, `backend/lib/response.php`
   - `backend/database/schema.sql`, `backend/database/seed.sql`
   - `backend/config.example.php`  (template only)
   Do NOT upload a `config.php` from your PC; create it on the server (step 4).
3. Resulting URL pattern: `https://<your-subdomain>/backend/index.php`

## 4. Create config.php on the server
1. In the File Manager, copy `config.example.php` → `config.php` inside `backend/`.
2. Edit it: set `db_host`, `db_name`, `db_user`, `db_pass` from step 2, and a long
   random `jwt_secret`. Leave MTN/Orange/FCM fields empty for now (simulation /
   safe no-op modes) unless you are configuring live providers.
3. Our `.htaccess` already denies web access to `config.php` — keep both files together.

## 5. HTTPS / SSL
1. In DirectAdmin look for **SSL Certificates** / account-level SSL for your subdomain.
2. If x10 offers a free certificate for the subdomain, enable it. If the free
   plan does not include SSL for subdomains, tell Muse — the APK can still be
   pointed at the host, but a public HTTPS URL is strongly recommended
   (Android cleartext HTTP, credential safety).

## 6. Verify
- `https://<your-subdomain>/backend/health` → `{"ok":true,...}`
- `https://<your-subdomain>/backend/services/status` → service modes (booleans only)

## 7. Hand back to Muse
Send ONLY the backend URL (e.g. `https://gazdelivery.x10.mx/backend`) — no passwords.
Muse will bake it into the app's `API_BASE`, rebuild the signed release APK,
verify signature/install, and refresh `share/GazDelivery.apk` for the external phone.

## Reminders
- Log in to the x10 portal at least every 30 days to keep the free account active.
- Change/remove the seeded demo accounts (`0700000000` etc., password `password123`)
  before real customers use the public server.
- Keep `release-keystore.jks` backed up privately.
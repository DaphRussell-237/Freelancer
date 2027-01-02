# GazDelivery

Gas cylinder delivery platform connecting **customers, gas stations, riders and administrators**.

- **Mobile app:** Android (Java) — one app whose screens adapt to your role
- **Backend:** PHP REST API + MySQL (XAMPP/WAMP on Windows 11)
- **Maps:** Google Maps · **GPS:** Android Location Services · **Push:** Firebase Cloud Messaging
- **Payments:** MTN Mobile Money / Orange Money (sandbox stubs included)

## Project layout

```
backend/
  index.php            REST API entry point (all routes)
  config.php           your copy of config.example.php (DB + secrets) — create it, don't commit it
  lib/                 db, JWT/response helpers, payment providers, FCM sender
  database/
    schema.sql         tables: users/roles, stations, cylinders, orders,
                       rider_locations, reviews, complaints, payments
    seed.sql           demo accounts + stations + cylinders
android/
  app/src/main/java/com/example/gazdelivery/
    MainActivity.java  all role screens (customer / station / rider / admin)
    Api.java           tiny JSON HTTP client (no libraries)
    GazMessagingService.java  FCM push receiver + token registration
```

## 1. Database (XAMPP)

1. Start **Apache** and **MySQL** in XAMPP Control Panel.
2. Import the schema and seed:

```
C:\xampp\mysql\bin\mysql.exe -u root -p < backend\database\schema.sql
C:\xampp\mysql\bin\mysql.exe -u root -p gazdelivery < backend\database\seed.sql
```

(or use phpMyAdmin: create DB `gazdelivery`, import both files.)

## 2. Backend

1. Copy `backend/config.example.php` → `backend/config.php` and edit DB credentials + `jwt_secret`.
2. Put the `backend` folder under Apache's htdocs (e.g. `C:\xampp\htdocs\gazdelivery\backend`)
   or run the built-in server:

```
cd backend
C:\xampp\php\php.exe -S localhost:8000 index.php
```

3. Health check: `GET http://localhost:8000/health`

### API routes (summary)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/fcm`, `GET /auth/me` |
| Stations | `GET /stations?lat=&lng=&q=`, `GET /stations/:id`, `POST /stations` |
| Cylinders | `GET /cylinders?station_id=`, `POST /cylinders`, `PUT /cylinders/:id` |
| Orders | `POST /orders`, `GET /orders?as=customer\|station\|rider&status=`, `PATCH /orders/:id/status`, `POST /orders/:id/assign`, `GET /orders/:id/track` |
| Rider | `POST /rider/online`, `POST /rider/location`, `GET /riders/available` |
| Reviews/complaints | `POST /reviews`, `POST /complaints` |
| Payments | `POST /payments/initiate`, `GET /payments/:id/status` |
| Admin | `GET /admin/stats|users|stations|orders|complaints`, `PATCH /admin/stations/:id`, `PATCH /admin/users/:id`, `PATCH /admin/complaints/:id` |

Auth: `Authorization: Bearer <JWT>` returned by login/register.

## 3. Android app

1. Open the `android/` folder in **Android Studio**, let Gradle sync (JDK 17, SDK 34).
2. Set your backend URL in `android/app/build.gradle` → `API_BASE`
   (emulator default `http://10.0.2.2/gazdelivery/backend`; real phone on LAN: `http://<your-PC-IP>/gazdelivery/backend`).
3. Add your **Google Maps API key**: `MAPS_API_KEY` in the same file (and enable Maps SDK for your package).
4. For push notifications: create a Firebase project, add `google-services.json` to `android/app/`,
   apply the google-services plugin, and set `FCM_SERVER_KEY` in `backend/config.php`.
5. Run on a device/emulator (Android 8+). Grant location + notification permissions when asked.

> Payments and FCM run in **sandbox/no-op mode** until real MTN MoMo / Orange Money
> credentials and Firebase keys are configured — the full order flow works end-to-end regardless.

## 4. Demo accounts (from seed.sql, password `password123`)

| Role | Phone |
|---|---|
| Administrator | 0700000000 |
| Gas station | 0700000001 |
| Customer | 0700000002 |
| Rider | 0700000003 |

**Typical flow:** customer orders from a station → station accepts → station assigns an online rider →
rider picks up, delivers (GPS tracked live on the customer's map) → customer rates the service →
admin approves stations and monitors everything.

## Order statuses

`pending → accepted → assigned → picked_up → on_the_way → delivered`
(plus `rejected` / `cancelled`, which restore stock and refund paid orders).
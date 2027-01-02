# GazDelivery - Services Setup Guide

All external services are already integrated in code. They run in a safe offline/simulation mode until you add real credentials locally. Never commit credential files (backend/config.php, android/app/google-services.json) and never paste secrets into chat - edit the local files only.

Check what is live at any time: GET /services/status (booleans only, no secrets).
Currently: mtn_momo.mode = simulated, orange_money.mode = simulated, fcm.mode = disabled_noop.

---

## 1. MTN MoMo (Collection) - backend/lib/payments.php
Live flow already implemented: OAuth token, then requesttopay (X-Reference-Id UUID, X-Target-Environment, Ocp-Apim-Subscription-Key), then polling / callback settles the order.

1. Create a sandbox account at https://momodeveloper.mtn.com
2. Create a Collection product; note its subscription key.
3. Create an API user for that product; use its API user id and API key.
4. Put the values in backend/config.php (or env vars MTN_API_USER, MTN_API_KEY, MTN_SUBSCRIPTION_KEY):
   - target_environment: sandbox (sandbox) - production: mtncameroon
   - base: https://sandbox.momodeveloper.mtn.com - production: https://proxy.momoapi.mtn.com
   - callback_url: public HTTPS URL ending in /payments/webhook (required in prod; localhost callbacks will not be reachable by MTN).
5. Copy the updated config to your server/XAMPP backend/config.php, restart Apache, then open /services/status - mtn_momo.mode should read live.

No MTN credentials yet? Nothing breaks: payments use the realistic simulation (pending, then customer approves/rejects in the app prompt).

## 2. Orange Money (Cameroon) - backend/lib/payments.php
Live flow already implemented: OAuth2 client-credentials, then create payment, then status polling.

1. Get Orange developer credentials (client id, client secret, merchant key).
2. Sandbox base: https://api-sandbox.orange.com (production base per Orange docs).
3. Set OM_CLIENT_ID, OM_CLIENT_SECRET, OM_MERCHANT_KEY in backend/config.php.
4. Set callback_url to your public HTTPS notification URL.
5. Verify with /services/status - orange_money.mode = live.

Without credentials it uses the same simulated prompt flow as MTN.

## 3. Firebase Cloud Messaging (push notifications)
Backend sender uses FCM HTTP v1 (backend/lib/response.php): service-account OAuth token, then POST fcm.googleapis.com/v1/projects/{id}/messages:send. Legacy server key is kept only as a deprecated fallback.

Backend (one-time):
1. https://console.firebase.google.com - create project (note the project id).
2. Project settings, Service accounts, Generate new private key (JSON).
3. Store the JSON outside web root if possible; set in backend/config.php:
   - fcm_project_id = project id
   - fcm_service_account = path to the JSON (or env var FCM_SERVICE_ACCOUNT_JSON)
4. GET /services/status - fcm.mode = http_v1.

Android (required for the app to receive tokens):
1. Firebase console, Add app (Android), package com.example.gazdelivery.
2. Download google-services.json and place at android/app/google-services.json (already git-ignored).
3. Rebuild. The com.google.gms.google-services plugin is applied automatically when that file is present; GazMessagingService registers the device token via POST /auth/fcm after you log in.
4. Test on a device/emulator with Google Play services: trigger an order and confirm a push arrives.

Current AVD lacks working Play services, so map/push screens cannot be fully exercised there - test FCM on a real phone or a Play-services emulator image.

## 4. Google Maps (Android)
- Key source: Gradle property MAPS_API_KEY (see android/app/build.gradle) or local.properties. Empty key = map screens show blank/error but the rest of the app works.
- Create a key at https://console.cloud.google.com, APIs and Services, Credentials, Maps SDK for Android; restrict it to your app package + SHA-1.
- Build with: gradlew assembleDebug -PMAPS_API_KEY=YOUR_KEY
- Tracking/map-picker screens need a Play-services emulator or a real phone.

## 5. Verify everything
GET {API_BASE}/services/status
GET {API_BASE}/health

Then run a payment: place an order with MTN/Orange - live mode shows a real provider prompt (pending until the provider confirms); simulation mode lets the customer approve/reject in-app.
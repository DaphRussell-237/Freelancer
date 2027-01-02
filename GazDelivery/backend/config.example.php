<?php
// Copy to config.php and edit credentials. Loads env vars when available.
function envv($k, $d = null) { $v = getenv($k); return $v === false || $v === '' ? $d : $v; }
return [
  'db_host' => envv('GAZ_DB_HOST', '127.0.0.1'),
  'db_port' => envv('GAZ_DB_PORT', '3306'),
  'db_name' => envv('GAZ_DB_NAME', 'gazdelivery'),
  'db_user' => envv('GAZ_DB_USER', 'root'),
  'db_pass' => envv('GAZ_DB_PASS', ''),
  'jwt_secret' => envv('GAZ_JWT_SECRET', 'CHANGE-ME-in-production-32chars-long-secret'),
  'jwt_ttl' => 7 * 24 * 3600,
  'delivery_fee' => 3.00,
  'callback_url' => envv('GAZ_CALLBACK_URL',''), // public HTTPS URL MTN/Orange call back (no localhost in prod)
  // MTN MoMo Collection (sandbox: create user+key at momodeveloper.mtn.com;
  // production: target_environment='mtncameroon', base='https://proxy.momoapi.mtn.com')
  'mtn' => ['api_user' => envv('MTN_API_USER',''), 'api_key' => envv('MTN_API_KEY',''),
            'subscription_key' => envv('MTN_SUBSCRIPTION_KEY',''),
            'target_environment' => envv('MTN_TARGET_ENV','sandbox'),
            'currency' => envv('MTN_CURRENCY','XAF'),
            'base' => envv('MTN_BASE','https://sandbox.momodeveloper.mtn.com')],
  // Orange Money Cameroon (WebPay/M-Payment)
  'orange' => ['client_id' => envv('OM_CLIENT_ID',''), 'client_secret' => envv('OM_CLIENT_SECRET',''),
               'merchant_key' => envv('OM_MERCHANT_KEY',''),
               'currency' => envv('OM_CURRENCY','XAF'),
               'base' => envv('OM_BASE','https://api-sandbox.orange.com')],
  // Firebase Cloud Messaging — HTTP v1: path to service-account JSON (keep OUTSIDE
  // htdocs in prod) + project id. fcm_server_key is the deprecated legacy fallback.
  'fcm_project_id' => envv('FCM_PROJECT_ID',''),
  'fcm_service_account' => envv('FCM_SERVICE_ACCOUNT_JSON',''),
  'fcm_server_key' => envv('FCM_SERVER_KEY',''),
];

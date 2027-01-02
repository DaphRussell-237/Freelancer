package com.example.gazdelivery;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.net.Uri;
import android.os.*;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import com.google.android.gms.location.*;
import com.google.firebase.messaging.FirebaseMessaging;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import org.json.*;
import java.util.*;
import java.nio.charset.StandardCharsets;

/**
 * GazDelivery — one Android app, four roles: customer, gas station, rider, admin.
 * UI is built programmatically so the project runs without layout XML.
 * Backend: PHP REST API in /backend (see README).
 */
public class MainActivity extends Activity {

    // palette
    private static final int BLUE = Color.rgb(16,55,92);
    private static final int BLUE_SOFT = Color.rgb(232,240,248);
    private static final int FLAME = Color.rgb(232,93,4);
    private static final int INK = Color.rgb(28,32,38);
    private static final int MUTED = Color.rgb(105,114,128);
    private static final int GREEN = Color.rgb(19,115,51);
    private static final int RED = Color.rgb(179,38,30);

    private SharedPreferences prefs;
    private Api api;
    private String role = "", userName = "";
    private long userId = -1;
    private boolean riderOnline = false;
    private double myLat = Double.NaN, myLng = Double.NaN;
    private final Handler ui = new Handler(Looper.getMainLooper());

    // location
    private FusedLocationProviderClient locationClient;
    private LocationCallback locationCallback;

    // map (customer tracking / station picker) - osmdroid/OpenStreetMap, no key needed
    private OsmHelper osmMap;
    private double pickLat = Double.NaN, pickLng = Double.NaN;

    // ----- small UI helpers -----
    private LinearLayout shell() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18), dp(14), dp(18), dp(18));
        root.setBackgroundColor(Color.rgb(238, 242, 247));
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        sv.addView(root);
        setContentView(sv);
        return root;
    }
    private int dp(double v) { return (int) (v * getResources().getDisplayMetrics().density + 0.5); }
    private TextView text(ViewGroup parent, String t, int size, int color, boolean bold) {
        TextView tv = new TextView(this);
        tv.setText(t); tv.setTextSize(size); tv.setTextColor(color);
        tv.setLetterSpacing(0.01f);
        if (bold) tv.setTypeface(tv.getTypeface(), android.graphics.Typeface.BOLD);
        parent.addView(tv);
        return tv;
    }
    private TextView label(ViewGroup p, String t) {
        TextView tv = text(p, t.toUpperCase(Locale.UK), 11, BLUE, true);
        tv.setPadding(0, dp(12), 0, dp(4));
        return tv;
    }
    private android.graphics.drawable.GradientDrawable rounded(int fill, int stroke, int radiusDp) {
        android.graphics.drawable.GradientDrawable d = new android.graphics.drawable.GradientDrawable();
        d.setColor(fill); d.setCornerRadius(dp(radiusDp));
        if (stroke != 0) d.setStroke(dp(1), stroke);
        return d;
    }
    private EditText input(ViewGroup p, String hint, int type) {
        com.google.android.material.textfield.TextInputLayout til = new com.google.android.material.textfield.TextInputLayout(this);
        til.setHint(hint);
        til.setBoxBackgroundMode(com.google.android.material.textfield.TextInputLayout.BOX_BACKGROUND_OUTLINE);
        til.setPadding(0, dp(2), 0, dp(4));
        EditText e = new EditText(this);
        e.setHint(hint); e.setInputType(type); e.setTextSize(15);
        e.setPadding(dp(12), dp(10), dp(12), dp(10));
        e.setBackgroundColor(Color.TRANSPARENT);
        til.addView(e);
        p.addView(til);
        return e;
    }
    private String value(EditText e) { return e.getText() == null ? "" : e.getText().toString().trim(); }
    private Button button(ViewGroup p, String t, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(t); b.setAllCaps(false);
        b.setTextSize(15); b.setTypeface(b.getTypeface(), android.graphics.Typeface.BOLD);
        b.setTextColor(Color.WHITE); b.setBackground(rounded(FLAME, 0, 14));
        b.setPadding(dp(16), dp(12), dp(16), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, dp(10), 0, dp(6));
        b.setLayoutParams(lp);
        b.setOnClickListener(l);
        p.addView(b);
        return b;
    }
    private Button outlineButton(ViewGroup p, String t, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(t); b.setAllCaps(false);
        b.setTextSize(14); b.setTypeface(b.getTypeface(), android.graphics.Typeface.BOLD);
        b.setTextColor(BLUE); b.setBackground(rounded(BLUE_SOFT, Color.rgb(176, 199, 224), 12));
        b.setPadding(dp(14), dp(11), dp(14), dp(11));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, dp(4), 0, dp(4));
        b.setLayoutParams(lp);
        b.setOnClickListener(l);
        p.addView(b);
        return b;
    }
    private LinearLayout card(ViewGroup p) {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(14));
        c.setBackground(rounded(Color.WHITE, Color.rgb(214, 224, 238), 16));
        c.setElevation(dp(2));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, dp(6), 0, dp(6));
        c.setLayoutParams(lp);
        p.addView(c);
        return c;
    }
    private LinearLayout hero(ViewGroup p, String kicker, String title, String sub) {
        LinearLayout h = new LinearLayout(this);
        h.setOrientation(LinearLayout.VERTICAL);
        h.setPadding(dp(20), dp(22), dp(20), dp(22));
        h.setBackground(rounded(BLUE, 0, 20));
        h.setElevation(dp(4));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, 0, 0, dp(14));
        h.setLayoutParams(lp);
        View accent = new View(this);
        accent.setBackground(rounded(FLAME, 0, 3));
        LinearLayout.LayoutParams alp = new LinearLayout.LayoutParams(dp(44), dp(4));
        alp.setMargins(0, 0, 0, dp(10));
        accent.setLayoutParams(alp);
        h.addView(accent);
        if (kicker != null && !kicker.isEmpty()) { TextView k = new TextView(this); k.setText(kicker.toUpperCase(Locale.UK)); k.setTextSize(11); k.setTextColor(Color.rgb(255, 183, 135)); k.setTypeface(k.getTypeface(), android.graphics.Typeface.BOLD); h.addView(k); }
        TextView t = new TextView(this); t.setText(title); t.setTextSize(24); t.setTextColor(Color.WHITE); t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD); t.setPadding(0, dp(4), 0, dp(4)); h.addView(t);
        if (sub != null && !sub.isEmpty()) { TextView s = new TextView(this); s.setText(sub); s.setTextSize(14); s.setTextColor(Color.rgb(199, 216, 238)); h.addView(s); }
        p.addView(h);
        return h;
    }
    private void chip(ViewGroup p, String t, int bg, int fg) {
        TextView tv = new TextView(this); tv.setText(t); tv.setTextSize(12);
        tv.setTypeface(tv.getTypeface(), android.graphics.Typeface.BOLD);
        tv.setTextColor(fg); tv.setBackground(rounded(bg, 0, 20));
        tv.setPadding(dp(10), dp(4), dp(10), dp(4));
        p.addView(tv);
    }
    private void spaced(ViewGroup p, int h) {
        View v = new View(this);
        v.setLayoutParams(new LinearLayout.LayoutParams(-1, dp(h)));
        p.addView(v);
    }
    private void toast(String m) { Toast.makeText(this, m, Toast.LENGTH_LONG).show(); }
    private void go(Activity p) { p.getClass(); /* placeholder kept for readability */ }

    private void onUi(Runnable r) { ui.post(r); }

    // ----- lifecycle -----
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("gaz_session", MODE_PRIVATE);
        api = new Api(BuildConfig.API_BASE, prefs.getString("token", ""));
        role = prefs.getString("role", "");
        userName = prefs.getString("name", "");
        userId = prefs.getLong("uid", -1);
        riderOnline = prefs.getBoolean("rider_online", false);
        locationClient = LocationServices.getFusedLocationProviderClient(this);
        requestLocationPermission();
        if (userId > 0 && !role.isEmpty()) refreshSessionThenGoHome(); else showLogin();
        registerFcmTokenIfLoggedIn();
    }

    private String serverBase() { return BuildConfig.API_BASE; }
    private void applySession(JSONObject d) {
        try {
            String tok = d.optString("token");
            JSONObject u = d.optJSONObject("user");
            if (tok.isEmpty() || u == null) { toast("Login failed: incomplete server response"); return; }
            api = new Api(serverBase(), tok); // use the fresh token for the call below
            userId = u.optLong("id");
            role = u.optString("role").trim().toLowerCase(Locale.UK);
            userName = u.optString("name");
            riderOnline = u.optBoolean("is_online");
            if (userId <= 0 || role.isEmpty()) { toast("Login failed: invalid user role"); return; }
            prefs.edit()
                .putString("token", tok)
                .putString("role", role)
                .putString("name", userName)
                .putLong("uid", userId)
                .apply();
        } catch (Exception ignored) { toast("Login failed: " + ignored.getMessage()); }
    }
    // Re-read identity from the server with the current token. Guards against a
    // stale cached role (e.g. station) being shown on the wrong home screen.
    private void refreshSessionThenGoHome() {
        api.get("/auth/me", (data, e) -> onUi(() -> {
            if (e == null && data != null && data.optLong("id") > 0) {
                userId = data.optLong("id");
                role = data.optString("role").trim().toLowerCase(Locale.UK);
                userName = data.optString("name");
                riderOnline = data.optBoolean("is_online");
                prefs.edit().putLong("uid", userId).putString("role", role)
                     .putString("name", userName).apply();
            } else if (e != null && e.contains("401")) {
                logout(); return;
            }
            goHome();
        }));
    }
    private void logout() {
        prefs.edit().clear().apply();
        userId = -1; role = ""; userName = "";
        api = new Api(serverBase(), "");
        fcmRegistered.set(false);
        stopRiderLocationUpdates();
        showLogin();
    }
    // ---- FCM push registration ------------------------------------------
    // The token is fetched once Firebase is configured (google-services.json
    // present). Until then FirebaseMessaging.getInstance() has no app bound to
    // it and the callbacks below simply never fire - the app keeps working.
    private final AtomicReference<String> fcmToken = new AtomicReference<>("");
    private final AtomicBoolean fcmRegistered = new AtomicBoolean(false);
    private void registerFcmTokenIfLoggedIn() {
        if (userId <= 0) return;
        String t = fcmToken.get();
        if (!t.isEmpty() && fcmRegistered.compareAndSet(false, true)) {
            api.post("/auth/fcm", Api.body("token", t), (data, e) -> { if (e != null) fcmRegistered.set(false); });
            return;
        }
        try {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
                if (task.isSuccessful() && task.getResult() != null) {
                    String tok = task.getResult();
                    fcmToken.set(tok);
                    if (userId > 0 && fcmRegistered.compareAndSet(false, true)) {
                        api.post("/auth/fcm", Api.body("token", tok), (data, e) -> { if (e != null) fcmRegistered.set(false); });
                    }
                }
            });
        } catch (Throwable ignored) { /* Firebase not configured yet */ }
    }
    private void goHome() {
        if ("station".equals(role)) showStationHome();
        else if ("rider".equals(role)) showRiderHome();
        else if ("admin".equals(role)) showAdminHome();
        else showCustomerHome();
    }

    // ================= LOGIN / REGISTER =================
    private void showLogin() {
        setTitle("GazDelivery");
        LinearLayout root = shell();
        hero(root, "GazDelivery", "Gas at your door", "Order gas from nearby stations, pay with MTN MoMo or Orange Money, and track your rider live.");
        text(root, "Welcome back", 20, BLUE, true);
        text(root, "Log in or create an account to continue.", 14, MUTED, false);
        spaced(root, 10);
        LinearLayout c = card(root);
        Spinner roleSp = new Spinner(this);
        roleSp.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item,
                new String[]{"Customer", "Gas station", "Rider"}));
        label(c, "I am a");
        c.addView(roleSp);
        label(c, "Full name (new accounts)");
        EditText name = input(c, "e.g. Alex Morgan", InputType.TYPE_CLASS_TEXT);
        label(c, "Phone number");
        EditText phone = input(c, "07...", InputType.TYPE_CLASS_PHONE);
        label(c, "Email (optional for customers)");
        EditText email = input(c, "you@example.com", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        label(c, "Password (6+ characters)");
        EditText pass = input(c, "••••••••", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        TextView err = text(c, "", 14, RED, true);
        err.setVisibility(View.GONE);
        button(c, "Create account", v -> {
            String r = new String[]{"customer","station","rider"}[roleSp.getSelectedItemPosition()];
            String nm = value(name), ph = value(phone), em = value(email), pw = value(pass);
            if (nm.isEmpty() || ph.length() < 7 || pw.length() < 6) { err.setText("Name, valid phone and 6+ char password required."); err.setVisibility(View.VISIBLE); return; }
            err.setVisibility(View.GONE); v.setEnabled(false);
            api.post("/auth/register", Api.body("role", r, "name", nm, "phone", ph, "email", em, "password", pw),
                (data, e) -> onUi(() -> { v.setEnabled(true);
                    if (e != null) { err.setText("Register failed: " + e); err.setVisibility(View.VISIBLE); return; }
                    applySession(data); toast("Welcome, " + userName); registerFcmTokenIfLoggedIn(); refreshSessionThenGoHome();
                }));
        });
        outlineButton(c, "Log in", v -> {
            String idf = value(phone), em = value(email), pw = value(pass);
            Object[] kv = !em.isEmpty()
                ? new Object[]{"email", em, "password", pw}
                : new Object[]{"phone", idf, "password", pw};
            if ((!em.isEmpty() ? em : idf).length() < 3 || pw.length() < 6) { err.setText("Enter phone/email and password."); err.setVisibility(View.VISIBLE); return; }
            err.setVisibility(View.GONE); v.setEnabled(false);
            api.post("/auth/login", Api.body(kv),
                (data, e) -> onUi(() -> { v.setEnabled(true);
                    if (e != null) { err.setText("Login failed: " + e); err.setVisibility(View.VISIBLE); return; }
                    applySession(data); toast("Welcome back, " + userName); registerFcmTokenIfLoggedIn(); refreshSessionThenGoHome();
                }));
        });
        text(root, "New here? Create an account for your role (customer, station or rider) — stations are approved by an administrator.", 13, MUTED, false);
    }

    private void topBar(LinearLayout root) {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setPadding(dp(14), dp(10), dp(14), dp(10));
        bar.setBackground(rounded(Color.WHITE, Color.rgb(214, 224, 238), 16));
        bar.setElevation(dp(1));
        TextView who = text(bar, (userName.isEmpty() ? role : userName) + "  ·  " + role, 14, BLUE, true);
        who.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1)); // text() already added who to bar — do not addView again
        TextView lo = text(bar, "Log out", 14, RED, true);
        lo.setBackground(rounded(Color.rgb(252, 232, 230), 0, 16));
        lo.setPadding(dp(10), dp(4), dp(10), dp(4));
        lo.setOnClickListener(v -> logout());
        root.addView(bar);
        spaced(root, 10);
    }

    // ================= CUSTOMER =================
    private void showCustomerHome() {
        setTitle("GazDelivery — Order gas");
        LinearLayout root = shell();
        topBar(root);
        hero(root, "Order gas", "Nearby stations", "Approved stations near you — tap one to see cylinders, prices and stock.");
        text(root, "Nearby gas stations", 20, BLUE, true);
        text(root, "Tap a station to see cylinder sizes, prices and stock.", 14, MUTED, false);
        EditText search = input(root, "Search stations...", InputType.TYPE_CLASS_TEXT);
        outlineButton(root, "Search", v -> loadStations(root, value(search)));
        button(root, "My orders & tracking", v -> showMyOrders());
        button(root, "File a complaint", v -> showComplaintForm());
        spaced(root, 8);
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        root.addView(list);
        loadStations(list, "");
        getMyLocation((lat, lng) -> loadStations(list, value(search)));
    }
    private void loadStations(ViewGroup container, String q) {
        // container may be the list area (home passes list; rebuild its children)
        if (container instanceof LinearLayout && container.getParent() != null) {
            ((LinearLayout) container).removeAllViews();
        }
        String path = "/stations?q=" + Api.enc(q);
        if (!Double.isNaN(myLat) && !Double.isNaN(myLng)) path += "&lat=" + myLat + "&lng=" + myLng;
        api.get(path, (data, e) -> onUi(() -> {
            if (e != null) { text((ViewGroup) container, "Could not load stations: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                if (arr.length() == 0) text((ViewGroup) container, "No approved stations yet.", 15, MUTED, false);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject s = arr.getJSONObject(i);
                    LinearLayout c = card((ViewGroup) container);
                    text(c, s.optString("name"), 17, INK, true);
                    String dist = s.optString("distance_km");
                    text(c, s.optString("address") + (s.has("distance_km") && !s.isNull("distance_km") ? " · " + dist + " km away" : ""), 14, MUTED, false);
                    text(c, "Rating: " + s.optDouble("rating_avg", 0), 13, FLAME, true);
                    outlineButton(c, "View cylinders & order", v -> showStationDetail(s.optLong("id"), s.optString("name")));
                }
            } catch (Exception ex) { text((ViewGroup) container, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }
    private void showStationDetail(long stationId, String stationName) {
        setTitle(stationName);
        LinearLayout root = shell();
        text(root, stationName, 22, BLUE, true);
        outlineButton(root, "← Back to stations", v -> showCustomerHome());
        text(root, "Choose cylinders:", 16, INK, true);
        LinearLayout list = card(root);
        final List<JSONObject> cyls = new ArrayList<>();
        final int[] cart = {0}; // replaced after load; use map instead
        final Map<Long, Integer> qty = new HashMap<>();
        final TextView totalTv = text(list, "", 16, BLUE, true);
        api.get("/stations/" + stationId, (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = data.optJSONArray("cylinders");
                if (arr == null) arr = new JSONArray();
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject cy = arr.getJSONObject(i);
                    cyls.add(cy);
                    long id = cy.optLong("id"); qty.put(id, 0);
                    LinearLayout row = new LinearLayout(this);
                    row.setOrientation(LinearLayout.HORIZONTAL);
                    LinearLayout info = new LinearLayout(this); info.setOrientation(LinearLayout.VERTICAL);
                    text(info, cy.optString("name") + " — " + money(cy.optDouble("price")), 16, INK, true);
                    text(info, cy.optBoolean("is_available", true) ? ("Stock: " + cy.optInt("stock")) : "Out of stock", 13, MUTED, false);
                    info.setLayoutParams(new LinearLayout.LayoutParams(0, -2, 1));
                    row.addView(info);
                    if (cy.optBoolean("is_available", true) && cy.optInt("stock") > 0) {
                        TextView qv = text(row, "0", 16, BLUE, true);
                        Button minus = smallBtn(row, "−");
                        Button plus = smallBtn(row, "+");
                        minus.setOnClickListener(v -> { int q2 = Math.max(0, qty.get(id) - 1); qty.put(id, q2); qv.setText(String.valueOf(q2)); refreshTotal(totalTv, cyls, qty); });
                        plus.setOnClickListener(v -> { int q2 = Math.min(9, qty.get(id) + 1); qty.put(id, q2); qv.setText(String.valueOf(q2)); refreshTotal(totalTv, cyls, qty); });
                    }
                    list.addView(row);
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
        spaced(root, 8);
        // delivery location picker + address
        text(root, "Delivery location", 16, INK, true);
        EditText addr = input(root, "House, street, town", InputType.TYPE_CLASS_TEXT);
        outlineButton(root, "Pick on map / search nearby", v -> showMapPicker(stationId, stationName, addr, () -> {}));
        outlineButton(root, "Use my current location", v -> getMyLocation((lat, lng) -> {
            pickLat = lat; pickLng = lng; toast("Location set: " + lat + ", " + lng);
        }));
        Spinner paySp = new Spinner(this);
        paySp.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item,
                new String[]{"MTN Mobile Money", "Orange Money", "Cash on delivery"}));
        label(root, "Payment method");
        root.addView(paySp);
        EditText payPhone = input(root, "Payment phone (MoMo / Orange)", InputType.TYPE_CLASS_PHONE);
        button(root, "Place order", v -> {
            JSONArray items = new JSONArray();
            for (Map.Entry<Long, Integer> en : qty.entrySet()) {
                if (en.getValue() > 0) {
                    JSONObject it = new JSONObject();
                    try { it.put("cylinder_id", en.getKey()); it.put("qty", en.getValue()); } catch (Exception ignored) {}
                    items.put(it);
                }
            }
            if (items.length() == 0) { toast("Add at least one cylinder"); return; }
            String pm = new String[]{"mtn_momo", "orange_money", "cash"}[paySp.getSelectedItemPosition()];
            String addrTxt = value(addr);
            if (addrTxt.isEmpty()) addrTxt = "Delivery at my location";
            double la = pickLat, lo = pickLng;
            if (Double.isNaN(la)) { la = myLat; lo = myLng; }
            JSONObject b = new JSONObject();
            try {
                b.put("station_id", stationId); b.put("items", items);
                b.put("pay_method", pm); b.put("pay_phone", value(payPhone));
                b.put("address", addrTxt); b.put("client_key", UUID.randomUUID().toString());
                if (!Double.isNaN(la)) { b.put("lat", la); b.put("lng", lo); }
            } catch (Exception ignored) {}
            v.setEnabled(false);
            api.post("/orders", b.toString(), (data, e) -> onUi(() -> { v.setEnabled(true);
                if (e != null) { toast("Order failed: " + e); return; }
                String ps = data.optString("pay_status");
                JSONObject pay = data.optJSONObject("payment");
                if (pay != null && pay.optBoolean("simulated", false) && "pending".equals(pay.optString("status"))) {
                    showSimulatedPrompt(pay, data.optLong("id"), data.optDouble("total"));
                } else if (pay != null && "pending".equals(pay.optString("status"))) {
                    toast("Order #" + data.optLong("id") + " placed — waiting for " +
                        ("mtn_momo".equals(pm) ? "MTN MoMo" : "Orange Money") + " approval on your phone…");
                    showMyOrders();
                } else {
                    toast("Order #" + data.optLong("id") + " placed! Total " + money(data.optDouble("total"))
                        + ("paid".equals(ps) ? " (paid)" : ""));
                    showMyOrders();
                }
            }));
        });
    }
    private Button smallBtn(ViewGroup p, String t) {
        Button b = new Button(this); b.setText(t); b.setAllCaps(false);
        b.setTextColor(BLUE); b.setBackgroundColor(BLUE_SOFT);
        p.addView(b); return b;
    }
    private void refreshTotal(TextView tv, List<JSONObject> cyls, Map<Long, Integer> qty) {
        double sub = 0;
        for (JSONObject cy : cyls) {
            int q = qty.getOrDefault(cy.optLong("id"), 0);
            sub += q * cy.optDouble("price");
        }
        tv.setText("Subtotal " + money(sub) + " + delivery " + money(3.00) + " = " + money(sub + 3.00));
    }
    private String money(double v) { return String.format(Locale.UK, "%.2f", v); }

    // Simulated MTN MoMo / Orange Money USSD-style prompt (sandbox only).
    // Real flow: provider sends the prompt to the phone; here the app fakes it
    // so the whole pending -> approve/reject -> paid/failed cycle is testable.
    private void showSimulatedPrompt(JSONObject pay, long orderId, double total) {
        setTitle("Payment prompt");
        LinearLayout root = shell();
        long pid = pay.optLong("payment_id");
        String provider = pay.optString("provider_label", "Mobile Money");
        String ref = pay.optString("provider_ref", "");
        text(root, "SIMULATED PAYMENT", 13, FLAME, true);
        text(root, provider + " — approve payment", 22, BLUE, true);
        LinearLayout c = card(root);
        text(c, "Pay " + money(total) + " to GazDelivery?", 17, INK, true);
        text(c, (provider.startsWith("MTN") ? "MTN MoMo" : "Orange Money") + " prompt sent to the payment phone.\nReference: " + ref, 14, MUTED, false);
        spaced(root, 6);
        final TextView statusTv = text(root, "", 15, BLUE, true);
        button(root, "✓ Approve (enter PIN)", v -> simulateDecision(pid, "approve", statusTv));
        outlineButton(root, "✕ Reject / cancel", v -> simulateDecision(pid, "reject", statusTv));
        outlineButton(root, "Check status", v -> checkPayment(pid, statusTv));
        outlineButton(root, "← My orders", v -> showMyOrders());
        text(root, "This is a simulation — no real money moves. Approve to mark the order paid, reject to fail it.", 12, MUTED, false);
    }
    private void simulateDecision(long pid, String action, TextView statusTv) {
        statusTv.setText("Contacting provider…");
        JSONObject b = new JSONObject();
        try { b.put("action", action); } catch (Exception ignored) {}
        api.post("/payments/" + pid + "/simulate", b.toString(), (d, e) -> onUi(() -> {
            if (e != null) { statusTv.setText("Failed: " + e); statusTv.setTextColor(RED); return; }
            String st = d.optString("status");
            if ("paid".equals(st)) { statusTv.setText("✓ Payment approved — order paid!"); statusTv.setTextColor(GREEN); toast("Payment successful (simulated)"); }
            else if ("failed".equals(st)) { statusTv.setText("✕ Payment rejected/failed."); statusTv.setTextColor(RED); toast("Payment failed (simulated)"); }
            else { statusTv.setText("Status: " + st); }
        }));
    }
    private void checkPayment(long pid, TextView statusTv) {
        api.get("/payments/" + pid + "/status", (d, e) -> onUi(() -> {
            if (e != null) { statusTv.setText("Failed: " + e); return; }
            statusTv.setText("Payment status: " + d.optString("status") + " · " + d.optString("provider") + " · " + money(d.optDouble("amount")));
        }));
    }
    private void showMyOrders() {
        setTitle("My orders");
        LinearLayout root = shell();
        text(root, "My orders", 22, BLUE, true);
        outlineButton(root, "← Shop", v -> showCustomerHome());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/orders", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                if (arr.length() == 0) text(list, "No orders yet.", 15, MUTED, false);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.getJSONObject(i);
                    LinearLayout c = card(list);
                    text(c, "Order #" + o.optLong("id") + " · " + o.optString("status"), 16, INK, true);
                    text(c, money(o.optDouble("total")) + " · " + o.optString("pay_method") + " · " + o.optString("pay_status"), 14, MUTED, false);
                    text(c, o.optString("created_at"), 12, MUTED, false);
                    long oid = o.optLong("id");
                    outlineButton(c, "Track (live map)", v -> showTracking(oid));
                    if ("pending".equals(o.optString("status")) || "accepted".equals(o.optString("status"))) {
                        outlineButton(c, "Cancel order", v -> patchStatus(oid, "cancelled", () -> showMyOrders()));
                    }
                    outlineButton(c, "Rate service", v -> showReviewForm(oid, o.optLong("station_id"), o.optLong("rider_id", 0)));
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }
    private void showTracking(long orderId) { showTracking(orderId, null); }
    private void showTracking(long orderId, Runnable back) {
        setTitle("Tracking — order #" + orderId);
        LinearLayout root = shell();
        text(root, "Live tracking", 22, BLUE, true);
        final Runnable backTo = back != null ? back : () -> {
            if ("admin".equals(role)) showAdminOrders();
            else if ("station".equals(role)) showStationOrders();
            else if ("rider".equals(role)) showRiderOrders();
            else showMyOrders();
        };
        String backLabel = back != null ? "← Back"
            : "admin".equals(role) ? "← All orders"
            : "station".equals(role) ? "← Station orders"
            : "rider".equals(role) ? "← My deliveries" : "← My orders";
        outlineButton(root, backLabel, v -> backTo.run());
        final TextView statusTv = text(root, "Loading...", 16, BLUE, true);
        final TextView detailTv = text(root, "", 14, MUTED, false);
        spaced(root, 4);
        // OpenStreetMap (osmdroid) - no Google key / Play Services needed.
        osmMap = new OsmHelper(this, 340);
        root.addView(osmMap.view());
        osmMap.centerOn(Double.isNaN(myLat) ? OsmHelper.DEFAULT_LAT : myLat,
                        Double.isNaN(myLng) ? OsmHelper.DEFAULT_LNG : myLng, 14);
        outlineButton(root, "⟳ Refresh now", v -> refreshTracking(orderId, statusTv, detailTv));
        text(root, "Map: OpenStreetMap · updates every 10s", 12, MUTED, false);
        refreshTracking(orderId, statusTv, detailTv);
        Handler h = new Handler(Looper.getMainLooper());
        final Runnable[] tick = new Runnable[1];
        tick[0] = () -> { refreshTracking(orderId, statusTv, detailTv); h.postDelayed(tick[0], 10000); };
        h.postDelayed(tick[0], 10000);
        if (osmMap != null) osmMap.onResume();
    }
    private void refreshTracking(long orderId, TextView statusTv, TextView detailTv) {
        api.get("/orders/" + orderId + "/track", (data, e) -> onUi(() -> {
            if (e != null) { statusTv.setText("Tracking failed: " + e); statusTv.setTextColor(RED); return; }
            JSONObject o = data.optJSONObject("order");
            JSONObject loc = data.optJSONObject("rider_location");
            if (o != null) {
                String st = o.optString("status");
                statusTv.setText("Status: " + st + (loc == null ? " (rider not moving yet)" : " — rider moving"));
                statusTv.setTextColor(loc == null ? BLUE : GREEN);
                String bits = "";
                if (!o.optString("customer_name").isEmpty()) bits += "Customer: " + o.optString("customer_name");
                if (!o.optString("station_name").isEmpty()) bits += (bits.isEmpty() ? "" : " · ") + "Station: " + o.optString("station_name");
                if (!o.optString("rider_name").isEmpty()) bits += (bits.isEmpty() ? "" : " · ") + "Rider: " + o.optString("rider_name");
                if (!o.optString("address").isEmpty()) bits += (bits.isEmpty() ? "" : " · ") + o.optString("address");
                detailTv.setText(bits);
            }
            if (osmMap == null) return;
            osmMap.clearMarkers();
            boolean centered = false;
            if (loc != null) {
                double rlat = loc.optDouble("lat"), rlng = loc.optDouble("lng");
                osmMap.addMarker(rlat, rlng, "Rider");
                osmMap.centerOn(rlat, rlng, 14);
                centered = true;
            }
            if (o != null && !o.isNull("customer_lat") && !o.isNull("customer_lng")) {
                double clat = o.optDouble("customer_lat"), clng = o.optDouble("customer_lng");
                osmMap.addMarker(clat, clng, "Delivery");
                if (!centered) { osmMap.centerOn(clat, clng, 14); centered = true; }
            }
            if (!centered && !Double.isNaN(myLat)) osmMap.centerOn(myLat, myLng, 14);
        }));
    }

    private void showMapPicker(long stationId, String stationName, EditText addrOut, Runnable done) {
        // OpenStreetMap picker (osmdroid): tap to drop a pin, search a place,
        // or use GPS. No Google API key / Play Services required.
        // stationId == 0 means the STATION form is choosing its own location.
        boolean forStationForm = stationId == 0;
        setTitle(forStationForm ? "Pick station location" : "Pick delivery point");
        LinearLayout root = shell();
        text(root, forStationForm ? "Tap the map to set station location" : "Tap the map to set delivery point", 18, INK, true);
        text(root, "Pinch to zoom, drag to move. Tap once to drop the pin.", 14, MUTED, false);
        outlineButton(root, "← Back", v -> { if (forStationForm) showStationForm(); else showStationDetail(stationId, stationName); });
        spaced(root, 6);
        // place search (OpenStreetMap Nominatim - free, no key)
        label(root, "SEARCH A PLACE");
        EditText searchIn = input(root, "e.g. Bamenda, Commercial Avenue", InputType.TYPE_CLASS_TEXT);
        osmMap = new OsmHelper(this, 360);
        root.addView(osmMap.view());
        final TextView coordTv = text(root, "No point chosen yet — tap the map.", 14, BLUE, true);
        outlineButton(root, "Search places", v -> osmSearch(value(searchIn), coordTv, addrOut));
        outlineButton(root, "⌖ Use my GPS location", v -> getMyLocation((lat, lng) -> {
            pickLat = lat; pickLng = lng;
            osmMap.setSingleMarker(lat, lng, forStationForm ? "Station here" : "Delivery here");
            osmMap.centerOn(lat, lng, 15);
            coordTv.setText("GPS: " + fmtCoord(lat, lng));
            if (addrOut != null) addrOut.setText(fmtCoord(lat, lng));
            toast("GPS point set");
        }));
        button(root, "Use this point", v -> {
            if (Double.isNaN(pickLat)) { toast("Tap the map (or use GPS) first"); return; }
            if (done != null) done.run();
            if (forStationForm) showStationForm(); else showStationDetail(stationId, stationName);
        });
        double la = !Double.isNaN(pickLat) ? pickLat : (Double.isNaN(myLat) ? OsmHelper.DEFAULT_LAT : myLat);
        double lo = !Double.isNaN(pickLng) ? pickLng : (Double.isNaN(myLng) ? OsmHelper.DEFAULT_LNG : myLng);
        osmMap.centerOn(la, lo, 14);
        if (!Double.isNaN(pickLat)) {
            osmMap.setSingleMarker(pickLat, pickLng, forStationForm ? "Station here" : "Delivery here");
            coordTv.setText(fmtCoord(pickLat, pickLng));
        }
        osmMap.onTap(new org.osmdroid.events.MapEventsReceiver() {
            @Override public boolean singleTapConfirmedHelper(org.osmdroid.util.GeoPoint pt) {
                pickLat = pt.getLatitude(); pickLng = pt.getLongitude();
                osmMap.setSingleMarker(pickLat, pickLng, forStationForm ? "Station here" : "Delivery here");
                coordTv.setText(fmtCoord(pickLat, pickLng));
                if (addrOut != null) addrOut.setText(fmtCoord(pickLat, pickLng));
                toast("Point set: " + fmtCoord(pickLat, pickLng));
                return true;
            }
            @Override public boolean longPressHelper(org.osmdroid.util.GeoPoint pt) { return false; }
        });
        if (osmMap != null) osmMap.onResume();
    }
    private String fmtCoord(double lat, double lng) {
        return "Lat " + String.format(Locale.UK, "%.5f", lat) + ", Lng " + String.format(Locale.UK, "%.5f", lng);
    }
    // Free OpenStreetMap (Nominatim) place search - no API key.
    private void osmSearch(String q, TextView coordTv, EditText addrOut) {
        if (q == null || q.trim().isEmpty()) { toast("Type a place to search"); return; }
        coordTv.setText("Searching…");
        new Thread(() -> {
            String err = null; double lat = Double.NaN, lng = Double.NaN; String name = null;
            try {
                String url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + Api.enc(q);
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                c.setRequestProperty("User-Agent", "GazDelivery/1.0 (Android)");
                c.setConnectTimeout(10000); c.setReadTimeout(10000);
                String txt = new String(c.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
                c.disconnect();
                org.json.JSONArray arr = new org.json.JSONArray(txt);
                if (arr.length() == 0) err = "Place not found";
                else {
                    JSONObject hit = arr.getJSONObject(0);
                    lat = hit.optDouble("lat"); lng = hit.optDouble("lon");
                    name = hit.optString("display_name");
                }
            } catch (Exception ex) { err = "Search failed: " + ex.getMessage(); }
            final double flat = lat, flng = lng; final String fname = name, ferr = err;
            onUi(() -> {
                if (ferr != null || Double.isNaN(flat)) { coordTv.setText(ferr == null ? "Place not found" : ferr); return; }
                pickLat = flat; pickLng = flng;
                if (osmMap != null) { osmMap.setSingleMarker(flat, flng, "Found"); osmMap.centerOn(flat, flng, 15); }
                coordTv.setText(fmtCoord(flat, flng) + (fname == null ? "" : "\n" + fname));
                if (addrOut != null && fname != null) addrOut.setText(fname);
                toast("Place found");
            });
        }).start();
    }

    private void showReviewForm(long orderId, long stationId, long riderId) {
        setTitle("Rate service");
        LinearLayout root = shell();
        text(root, "Rate this order", 20, BLUE, true);
        RatingBar rb = new RatingBar(this);
        rb.setNumStars(5); rb.setStepSize(1);
        root.addView(rb);
        EditText comment = input(root, "Comment (optional)", InputType.TYPE_CLASS_TEXT);
        button(root, "Submit review", v -> {
            int rating = (int) rb.getRating(); if (rating < 1) rating = 1;
            JSONObject b = new JSONObject();
            try { b.put("station_id", stationId); b.put("order_id", orderId); if (riderId > 0) b.put("rider_id", riderId); b.put("rating", rating); b.put("comment", value(comment)); } catch (Exception ignored) {}
            api.post("/reviews", b.toString(), (data, e) -> onUi(() -> {
                if (e != null) toast("Review failed: " + e); else { toast("Thanks for the review!"); showMyOrders(); }
            }));
        });
        outlineButton(root, "Cancel", v -> showMyOrders());
    }
    private void showComplaintForm() {
        setTitle("Complaint");
        LinearLayout root = shell();
        text(root, "Report a problem", 20, BLUE, true);
        EditText subj = input(root, "Subject", InputType.TYPE_CLASS_TEXT);
        EditText msg = input(root, "Describe the problem...", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        button(root, "Send complaint", v -> {
            if (value(subj).isEmpty() || value(msg).isEmpty()) { toast("Subject and message required"); return; }
            api.post("/complaints", Api.body("subject", value(subj), "message", value(msg)),
                (data, e) -> onUi(() -> { if (e != null) toast("Failed: " + e); else { toast("Complaint sent"); showCustomerHome(); } }));
        });
        outlineButton(root, "Back", v -> showCustomerHome());
    }
    private void patchStatus(long orderId, String status, Runnable after) {
        api.patch("/orders/" + orderId + "/status", Api.body("status", status), (data, e) -> onUi(() -> {
            if (e != null) toast("Update failed: " + e); else toast("Order #" + orderId + " → " + status);
            if (after != null) after.run();
        }));
    }

    // ================= STATION =================
    private void showStationHome() {
        setTitle("Station dashboard");
        LinearLayout root = shell();
        topBar(root);
        hero(root, "Station", "Station dashboard", "Manage your station, cylinders, prices and incoming orders.");
        text(root, "Station dashboard", 20, BLUE, true);
        button(root, "Register / edit my station", v -> showStationForm());
        button(root, "My cylinders & prices", v -> showStationCylinders());
        button(root, "Incoming orders", v -> showStationOrders());
        button(root, "Sales overview", v -> showStationOrders()); // incoming orders list includes the sales total header
        spaced(root, 8);
        text(root, "Tip: register your station, wait for admin approval, then add cylinders with stock and prices.", 14, MUTED, false);
    }
    private void showStationForm() {
        setTitle("My station");
        LinearLayout root = shell();
        text(root, "Station information", 20, BLUE, true);
        EditText name = input(root, "Station name", InputType.TYPE_CLASS_TEXT); label(root, "Address");
        EditText addr = input(root, "Address", InputType.TYPE_CLASS_TEXT); label(root, "Phone");
        EditText phone = input(root, "Phone", InputType.TYPE_CLASS_PHONE);
        final double[] picked = {Double.NaN, Double.NaN};
        outlineButton(root, "Set location on map", v -> showMapPicker(0, "Station location", addr, () -> { picked[0] = pickLat; picked[1] = pickLng; }));
        outlineButton(root, "Use my current location", v -> getMyLocation((lat, lng) -> { picked[0] = lat; picked[1] = lng; toast("Station location set"); }));
        button(root, "Save station (needs admin approval)", v -> {
            double la = Double.isNaN(picked[0]) ? myLat : picked[0];
            double lo = Double.isNaN(picked[1]) ? myLng : picked[1];
            if (value(name).isEmpty() || Double.isNaN(la)) { toast("Name and a map location are required"); return; }
            JSONObject b = new JSONObject();
            try { b.put("name", value(name)); b.put("address", value(addr)); b.put("phone", value(phone)); b.put("lat", la); b.put("lng", lo); } catch (Exception ignored) {}
            api.post("/stations", b.toString(), (data, e) -> onUi(() -> {
                if (e != null) toast("Save failed: " + e); else { toast("Station saved — awaiting admin approval"); showStationHome(); }
            }));
        });
        outlineButton(root, "Back", v -> showStationHome());
        spaced(root, 8);
        // If this account already owns a station, prefill so "edit" really edits it.
        text(root, "Your current station (if any):", 14, BLUE, true);
        api.get("/stations/mine", (data, e) -> onUi(() -> {
            if (e != null || data == null) {
                if (e != null && e.contains("404")) text(root, "None yet — fill the form above to register.", 14, MUTED, false);
                return;
            }
            listStationSummary(root, data);
            name.setText(data.optString("name")); addr.setText(data.optString("address")); phone.setText(data.optString("phone"));
        }));
    }
    private void listStationSummary(ViewGroup parent, JSONObject st) {
        LinearLayout c = card(parent);
        text(c, st.optString("name"), 16, INK, true);
        text(c, st.optString("address") + (st.optBoolean("is_approved", false) ? " · Approved" : " · Awaiting admin approval"), 14, MUTED, false);
        text(c, st.optInt("cylindersCount", st.optJSONArray("cylinders") == null ? 0 : st.optJSONArray("cylinders").length()) + " cylinder(s)", 13, MUTED, false);
    }
    private void showStationCylinders() {
        setTitle("My cylinders");
        LinearLayout root = shell();
        text(root, "Cylinders, prices & stock", 20, BLUE, true);
        outlineButton(root, "← Dashboard", v -> showStationHome());
        EditText name = input(root, "e.g. Butane 13 kg", InputType.TYPE_CLASS_TEXT);
        EditText size = input(root, "Size kg (13)", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText price = input(root, "Price", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText stock = input(root, "Stock quantity", InputType.TYPE_CLASS_NUMBER);
        button(root, "Add cylinder", v -> {
            if (value(name).isEmpty() || value(price).isEmpty()) { toast("Name and price required"); return; }
            JSONObject b = new JSONObject();
            try { b.put("name", value(name)); b.put("size_kg", Double.parseDouble(value(size).isEmpty() ? "0" : value(size)));
                  b.put("price", Double.parseDouble(value(price))); b.put("stock", Integer.parseInt(value(stock).isEmpty() ? "0" : value(stock))); } catch (Exception ignored) {}
            api.post("/cylinders", b.toString(), (data, e) -> onUi(() -> {
                if (e != null) toast("Add failed: " + e); else { toast("Cylinder added"); showStationCylinders(); }
            }));
        });
        spaced(root, 8);
        text(root, "Existing cylinders (edit price/stock below):", 16, INK, true);
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        loadStationCylinders(list);
    }
    private void loadStationCylinders(LinearLayout list) {
        // Ask the server for MY station (by account) — not every station on the platform.
        api.get("/stations/mine", (data, e) -> onUi(() -> {
            if (e != null) {
                if (e.contains("404")) {
                    text(list, "You have not registered a station yet.", 16, INK, true);
                    text(list, "Register your station first, then come back to add cylinders with prices and stock.", 14, MUTED, false);
                    outlineButton(list, "Register my station", v -> showStationForm());
                } else {
                    text(list, "Failed: " + e, 14, RED, false);
                }
                return;
            }
            try {
                JSONArray arr = data.optJSONArray("cylinders"); if (arr == null) arr = new JSONArray();
                if (arr.length() == 0) text(list, "No cylinders yet — add one above.", 15, MUTED, false);
                for (int j = 0; j < arr.length(); j++) {
                    JSONObject cy = arr.getJSONObject(j);
                    LinearLayout c = card(list);
                    text(c, cy.optString("name") + " · stock " + cy.optInt("stock") + " · " + money(cy.optDouble("price")), 15, INK, true);
                    EditText p = input(c, "Price " + cy.optDouble("price"), InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
                    EditText st = input(c, "Stock " + cy.optInt("stock"), InputType.TYPE_CLASS_NUMBER);
                    outlineButton(c, "Save price/stock", v -> {
                        JSONObject b = new JSONObject();
                        try { if (!value(p).isEmpty()) b.put("price", Double.parseDouble(value(p)));
                              if (!value(st).isEmpty()) b.put("stock", Integer.parseInt(value(st))); } catch (Exception ignored) {}
                        api.put("/cylinders/" + cy.optLong("id"), b.toString(), (d3, e3) -> onUi(() -> {
                            if (e3 != null) toast("Update failed: " + e3); else { toast("Cylinder updated"); showStationCylinders(); }
                        }));
                    });
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }
    private void showStationOrders() {
        setTitle("Station orders");
        LinearLayout root = shell();
        text(root, "Incoming orders", 22, BLUE, true);
        outlineButton(root, "← Dashboard", v -> showStationHome());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/orders?as=station", (data, e) -> onUi(() -> {
            if (e != null) {
                if (e.contains("404")) {
                    text(list, "No station registered for this account yet.", 16, INK, true);
                    outlineButton(list, "Register my station", v -> showStationForm());
                } else {
                    text(list, "Failed: " + e, 14, RED, false);
                }
                return;
            }
            try {
                JSONArray arr = Api.arrOf(data);
                if (arr.length() == 0) text(list, "No orders yet.", 15, MUTED, false);
                double revenue = 0;
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.getJSONObject(i);
                    if (!"cancelled".equals(o.optString("status")) && !"rejected".equals(o.optString("status"))) revenue += o.optDouble("total");
                    LinearLayout c = card(list);
                    text(c, "Order #" + o.optLong("id") + " · " + o.optString("status"), 16, INK, true);
                    text(c, o.optString("customer_name") + " · " + money(o.optDouble("total")), 14, MUTED, false);
                    long oid = o.optLong("id");
                    String st = o.optString("status");
                    if ("pending".equals(st)) {
                        outlineButton(c, "Accept order", v -> patchStatus(oid, "accepted", () -> showStationOrders()));
                        outlineButton(c, "Reject order", v -> patchStatus(oid, "rejected", () -> showStationOrders()));
                    }
                    if ("accepted".equals(st) || "assigned".equals(st)) {
                        outlineButton(c, "Assign rider", v -> showAssignRider(oid));
                    }
                    outlineButton(c, "Track delivery", v -> showTracking(oid));
                }
                text(list, "Sales (non-cancelled): " + money(revenue), 16, BLUE, true);
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }
    private void showAssignRider(long orderId) {
        setTitle("Assign rider");
        LinearLayout root = shell();
        text(root, "Available riders (online)", 20, BLUE, true);
        outlineButton(root, "← Orders", v -> showStationOrders());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/riders/available", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                if (arr.length() == 0) text(list, "No riders online right now.", 15, MUTED, false);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject r = arr.getJSONObject(i);
                    LinearLayout c = card(list);
                    text(c, r.optString("name") + " · " + r.optString("phone"), 16, INK, true);
                    long rid = r.optLong("id");
                    outlineButton(c, "Assign this rider", v -> {
                        JSONObject b = new JSONObject();
                        try { b.put("rider_id", rid); } catch (Exception ignored) {}
                        api.post("/orders/" + orderId + "/assign", b.toString(), (data2, e2) -> onUi(() -> {
                            if (e2 != null) toast("Assign failed: " + e2); else { toast("Rider assigned"); showStationOrders(); }
                        }));
                    });
                    outlineButton(c, "Call rider", v -> open("tel:" + r.optString("phone")));
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }

    // ================= RIDER =================
    private void showRiderHome() {
        setTitle("Rider");
        LinearLayout root = shell();
        topBar(root);
        hero(root, "Rider", "Rider deliveries", "Go online to receive deliveries and share your live location.");
        text(root, "Rider deliveries", 20, BLUE, true);
        // online toggle
        final TextView onlineTv = text(root, riderOnline ? "You are ONLINE — sharing GPS" : "You are OFFLINE", 16, riderOnline ? GREEN : RED, true);
        button(root, riderOnline ? "Go offline" : "Go online", v -> {
            riderOnline = !riderOnline;
            prefs.edit().putBoolean("rider_online", riderOnline).apply();
            api.post("/rider/online", Api.body("online", riderOnline), (data, e) -> onUi(() -> {
                if (e != null) { toast("Status update failed: " + e); return; }
                if (riderOnline) startRiderLocationUpdates(); else stopRiderLocationUpdates();
                showRiderHome();
            }));
        });
        outlineButton(root, "My assigned deliveries", v -> showRiderOrders());
        outlineButton(root, "Available delivery requests", v -> showRiderAvailable());
        outlineButton(root, "Share my location now", v -> sendRiderLocation(null));
        if (riderOnline) startRiderLocationUpdates();
    }
    private void showRiderOrders() {
        setTitle("My deliveries");
        LinearLayout root = shell();
        text(root, "My deliveries", 22, BLUE, true);
        outlineButton(root, "← Rider home", v -> showRiderHome());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/orders?as=rider", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                if (arr.length() == 0) text(list, "No deliveries assigned yet.", 15, MUTED, false);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.getJSONObject(i);
                    LinearLayout c = card(list);
                    text(c, "Order #" + o.optLong("id") + " · " + o.optString("status"), 16, INK, true);
                    text(c, o.optString("address"), 14, MUTED, false);
                    long oid = o.optLong("id");
                    String st = o.optString("status");
                    if ("assigned".equals(st)) outlineButton(c, "Pick up from station", v -> patchStatus(oid, "picked_up", () -> showRiderOrders()));
                    else if ("picked_up".equals(st)) outlineButton(c, "Start delivery (on the way)", v -> patchStatus(oid, "on_the_way", () -> showRiderOrders()));
                    else if ("on_the_way".equals(st)) outlineButton(c, "Confirm delivered", v -> patchStatus(oid, "delivered", () -> { toast("Delivered!"); showRiderOrders(); }));
                    outlineButton(c, "Navigate to customer", v -> open("geo:0,0?q=" + Uri.encode(o.optString("address"))));
                    outlineButton(c, "Navigate to station", v -> open("geo:0,0?q=gas+station"));
                    outlineButton(c, "Track on map", v -> showTracking(oid));
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }
    private void showRiderAvailable() {
        setTitle("Delivery requests");
        LinearLayout root = shell();
        text(root, "Open delivery requests", 20, BLUE, true);
        outlineButton(root, "← Rider home", v -> showRiderHome());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/orders?as=rider&status=available", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                if (arr.length() == 0) text(list, "No open requests. Stations assign riders directly.", 15, MUTED, false);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.getJSONObject(i);
                    LinearLayout c = card(list);
                    text(c, "Order #" + o.optLong("id") + " · " + money(o.optDouble("total")), 16, INK, true);
                    text(c, o.optString("address"), 14, MUTED, false);
                    long oid = o.optLong("id");
                    outlineButton(c, "View / track", v -> showTracking(oid));
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }

    // ================= ADMIN =================
    private void showAdminHome() {
        setTitle("Admin");
        LinearLayout root = shell();
        topBar(root);
        hero(root, "Admin", "Administrator", "Monitor the platform: stats, approvals, users, orders and complaints.");
        text(root, "Administrator", 20, BLUE, true);
        button(root, "Statistics & reports", v -> showAdminStats());
        button(root, "Approve stations", v -> showAdminStations());
        button(root, "Manage users", v -> showAdminUsers());
        button(root, "All orders", v -> showAdminOrders());
        button(root, "Complaints", v -> showAdminComplaints());
    }
    private void showAdminStats() {
        setTitle("Admin stats");
        LinearLayout root = shell();
        text(root, "Reports & statistics", 20, BLUE, true);
        outlineButton(root, "← Admin", v -> showAdminHome());
        LinearLayout list = card(root);
        api.get("/admin/stats", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            text(list, "Users: " + data.optInt("users") + " (customers " + data.optInt("customers") + ")", 16, INK, false);
            text(list, "Stations: " + data.optInt("stations") + " · pending approval: " + data.optInt("stations_pending"), 16, INK, false);
            text(list, "Riders online: " + data.optInt("riders_online"), 16, INK, false);
            text(list, "Orders: " + data.optInt("orders") + " · today: " + data.optInt("orders_today"), 16, INK, false);
            text(list, "Revenue (paid): " + money(data.optDouble("revenue_paid")), 16, BLUE, true);
            text(list, "Open complaints: " + data.optInt("complaints_open"), 16, RED, true);
        }));
    }
    private void showAdminStations() {
        setTitle("Stations (admin)");
        LinearLayout root = shell();
        text(root, "Approve gas stations", 20, BLUE, true);
        outlineButton(root, "← Admin", v -> showAdminHome());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/admin/stations", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject s = arr.getJSONObject(i);
                    LinearLayout c = card(list);
                    text(c, s.optString("name") + (s.optInt("is_approved") == 1 ? "  ✓ approved" : "  ⏳ pending"), 16, INK, true);
                    text(c, s.optString("address") + " · " + s.optString("phone"), 14, MUTED, false);
                    long sid = s.optLong("id");
                    boolean approved = s.optInt("is_approved") == 1;
                    outlineButton(c, approved ? "Unapprove" : "Approve station", v -> {
                        api.patch("/admin/stations/" + sid, Api.body("is_approved", !approved ? 1 : 0), (d, e2) -> onUi(() -> {
                            if (e2 != null) toast("Failed: " + e2); else { toast("Station updated"); showAdminStations(); }
                        }));
                    });
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }
    private void showAdminUsers() {
        setTitle("Users (admin)");
        LinearLayout root = shell();
        text(root, "Manage customers, stations & riders", 20, BLUE, true);
        outlineButton(root, "← Admin", v -> showAdminHome());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/admin/users", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject u = arr.getJSONObject(i);
                    LinearLayout c = card(list);
                    text(c, u.optString("name") + " (" + u.optString("role") + ")", 16, INK, true);
                    text(c, u.optString("phone") + (u.optInt("is_active") == 1 ? "" : " · DISABLED"), 14, MUTED, false);
                    long uid = u.optLong("id");
                    boolean active = u.optInt("is_active") == 1;
                    outlineButton(c, active ? "Disable user" : "Enable user", v -> {
                        api.patch("/admin/users/" + uid, Api.body("is_active", !active ? 1 : 0), (d, e2) -> onUi(() -> {
                            if (e2 != null) toast("Failed: " + e2); else { toast("User updated"); showAdminUsers(); }
                        }));
                    });
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }
    private void showAdminOrders() {
        setTitle("All orders (admin)");
        LinearLayout root = shell();
        text(root, "All orders & deliveries", 20, BLUE, true);
        outlineButton(root, "← Admin", v -> showAdminHome());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/admin/orders", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.getJSONObject(i);
                    LinearLayout c = card(list);
                    text(c, "#" + o.optLong("id") + " · " + o.optString("status") + " · " + money(o.optDouble("total")) + " (" + o.optString("pay_status") + ")", 15, INK, true);
                    text(c, "Customer: " + o.optString("customer") + " · station #" + o.optLong("station_id") + (o.isNull("rider_id") ? "" : " · rider #" + o.optLong("rider_id")), 13, MUTED, false);
                    long oid = o.optLong("id");
                    outlineButton(c, "Track", v -> showTracking(oid, () -> showAdminOrders()));
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }
    private void showAdminComplaints() {
        setTitle("Complaints (admin)");
        LinearLayout root = shell();
        text(root, "Customer complaints", 20, BLUE, true);
        outlineButton(root, "← Admin", v -> showAdminHome());
        LinearLayout list = new LinearLayout(this); list.setOrientation(LinearLayout.VERTICAL); root.addView(list);
        api.get("/admin/complaints", (data, e) -> onUi(() -> {
            if (e != null) { text(list, "Failed: " + e, 14, RED, false); return; }
            try {
                JSONArray arr = Api.arrOf(data);
                if (arr.length() == 0) text(list, "No complaints.", 15, MUTED, false);
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject cp = arr.getJSONObject(i);
                    LinearLayout c = card(list);
                    text(c, cp.optString("subject") + " · " + cp.optString("status"), 16, INK, true);
                    text(c, cp.optString("message") + "\n— " + cp.optString("user_name"), 14, MUTED, false);
                    long cid = cp.optLong("id");
                    outlineButton(c, "Mark resolved", v -> {
                        api.patch("/admin/complaints/" + cid, Api.body("status", "resolved"), (d, e2) -> onUi(() -> {
                            if (e2 != null) toast("Failed: " + e2); else { toast("Resolved"); showAdminComplaints(); }
                        }));
                    });
                }
            } catch (Exception ex) { text(list, "Parse error: " + ex.getMessage(), 14, RED, false); }
        }));
    }

    // ================= LOCATION / GPS =================
    private void requestLocationPermission() {
        java.util.List<String> need = new java.util.ArrayList<>();
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            need.add(Manifest.permission.ACCESS_FINE_LOCATION);
            need.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            need.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), 42);
    }
    private interface LocCb { void onLoc(double lat, double lng); }
    private void getMyLocation(LocCb cb) {
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestLocationPermission();
            if (!Double.isNaN(myLat)) cb.onLoc(myLat, myLng);
            return;
        }
        locationClient.getLastLocation().addOnSuccessListener(loc -> {
            if (loc != null) { myLat = loc.getLatitude(); myLng = loc.getLongitude(); cb.onLoc(myLat, myLng); }
            else if (!Double.isNaN(myLat)) cb.onLoc(myLat, myLng);
        });
    }
    private void startRiderLocationUpdates() {
        if (locationCallback != null) return;
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) { requestLocationPermission(); return; }
        LocationRequest req = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 10000).setMinUpdateIntervalMillis(5000).build();
        locationCallback = new LocationCallback() {
            @Override public void onLocationResult(LocationResult res) {
                Location loc = res.getLastLocation();
                if (loc == null) return;
                myLat = loc.getLatitude(); myLng = loc.getLongitude();
                sendRiderLocation(null);
            }
        };
        locationClient.requestLocationUpdates(req, locationCallback, Looper.getMainLooper());
    }
    private void stopRiderLocationUpdates() {
        if (locationCallback != null && locationClient != null) {
            locationClient.removeLocationUpdates(locationCallback);
            locationCallback = null;
        }
    }
    private void sendRiderLocation(Long orderId) {
        getMyLocation((lat, lng) -> {
            JSONObject b = new JSONObject();
            try { b.put("lat", lat); b.put("lng", lng); if (orderId != null) b.put("order_id", orderId); } catch (Exception ignored) {}
            api.post("/rider/location", b.toString(), (data, e) -> onUi(() -> {
                if (e != null) toast("Location share failed: " + e); else toast("Location sent: " + lat + ", " + lng);
            }));
        });
    }
    private void open(String uri) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(uri))); }
        catch (Exception e) { toast("No app can open this: " + uri); }
    }

    // MapView lifecycle
    @Override protected void onResume() { super.onResume(); if (osmMap != null) osmMap.onResume(); }
    @Override protected void onPause() { super.onPause(); if (osmMap != null) osmMap.onPause(); }
    @Override protected void onDestroy() {
        super.onDestroy();
        if (osmMap != null) osmMap.onDestroy();
        stopRiderLocationUpdates();
    }
    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] grants) {
        super.onRequestPermissionsResult(code, perms, grants);
        if (code == 42) getMyLocation((lat, lng) -> {});
    }
}

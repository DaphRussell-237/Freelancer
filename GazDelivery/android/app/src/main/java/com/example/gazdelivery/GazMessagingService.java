package com.example.gazdelivery;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import org.json.JSONObject;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Receives order-status / assignment pushes and registers the device token with the PHP API. */
public class GazMessagingService extends FirebaseMessagingService {

    @Override public void onNewToken(String token) {
        super.onNewToken(token);
        SharedPreferences prefs = getSharedPreferences("gaz_session", MODE_PRIVATE);
        String jwt = prefs.getString("token", "");
        String base = BuildConfig.API_BASE;
        if (jwt.isEmpty() || base.isEmpty()) return;
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(base + "/auth/fcm").openConnection();
                c.setRequestMethod("POST");
                c.setRequestProperty("Authorization", "Bearer " + jwt);
                c.setRequestProperty("Content-Type", "application/json");
                c.setDoOutput(true);
                JSONObject b = new JSONObject().put("token", token);
                try (OutputStream os = c.getOutputStream()) { os.write(b.toString().getBytes(StandardCharsets.UTF_8)); }
                c.getResponseCode();
                c.disconnect();
            } catch (Exception ignored) { }
        }).start();
    }

    @Override public void onMessageReceived(RemoteMessage msg) {
        super.onMessageReceived(msg);
        String title = msg.getNotification() != null ? msg.getNotification().getTitle() : msg.getData().get("title");
        String body = msg.getNotification() != null ? msg.getNotification().getBody() : msg.getData().get("body");
        if (title == null) title = "GazDelivery";
        if (body == null) body = "";
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel("gaz", "GazDelivery orders", NotificationManager.IMPORTANCE_HIGH));
        }
        Intent tap = new Intent(this, MainActivity.class);
        tap.setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        String oid = msg.getData().get("order_id");
        if (oid != null && !oid.isEmpty()) tap.putExtra("open_order_id", oid);
        PendingIntent pi = PendingIntent.getActivity(this, 0, tap,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        androidx.core.app.NotificationCompat.Builder nb = new NotificationCompat.Builder(this, "gaz")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(pi)
            .setAutoCancel(true);
        nm.notify((int) System.currentTimeMillis(), nb.build());
    }
}
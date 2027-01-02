package com.example.gazdelivery;

import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** Tiny JSON HTTP client for the GazDelivery PHP API. No external libraries. */
public class Api {
    public interface Cb<T> { void onResult(T value, String error); }
    private final String base;
    private final String token;
    public Api(String base, String token) {
        this.base = base == null ? "" : base.replaceAll("/+$", "");
        this.token = token == null ? "" : token;
    }
    public String base() { return base; }
    public boolean configured() { return !base.isEmpty(); }

    private void req(String method, String path, String body, Cb<JSONObject> cb) {
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(base + path).openConnection();
                c.setRequestMethod(method);
                c.setConnectTimeout(10000); c.setReadTimeout(10000);
                if (!token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
                if (body != null) {
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type", "application/json");
                    try (OutputStream os = c.getOutputStream()) { os.write(body.getBytes(StandardCharsets.UTF_8)); }
                }
                int code = c.getResponseCode();
                InputStream is = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
                String text = is == null ? "" : new String(is.readAllBytes(), StandardCharsets.UTF_8);
                if (code < 200 || code >= 300) throw new IOException("HTTP " + code + " " + text);
                JSONObject root = new JSONObject(text);
                Object d = root.opt("data");
                JSONObject data;
                if (d instanceof JSONArray) data = new JSONObject().put("_arr", (JSONArray) d);
                else if (d instanceof JSONObject) data = (JSONObject) d;
                else data = root;
                cb.onResult(data, null);
            } catch (Exception e) {
                cb.onResult(null, e.getMessage() == null ? e.toString() : e.getMessage());
            } finally { if (c != null) c.disconnect(); }
        }).start();
    }
    public static JSONArray arrOf(JSONObject d) throws Exception {
        if (d != null && d.has("_arr")) return d.getJSONArray("_arr");
        return new JSONArray();
    }
    public void get(String p, Cb<JSONObject> cb) { req("GET", p, null, cb); }
    public void post(String p, String b, Cb<JSONObject> cb) { req("POST", p, b, cb); }
    public void patch(String p, String b, Cb<JSONObject> cb) { req("PATCH", p, b, cb); }
    public void put(String p, String b, Cb<JSONObject> cb) { req("PUT", p, b, cb); }
    public static String body(Object... kv) {
        JSONObject o = new JSONObject();
        try { for (int i = 0; i < kv.length; i += 2) o.put(String.valueOf(kv[i]), kv[i + 1]); }
        catch (Exception ignored) { }
        return o.toString();
    }
    public static String enc(String s) {
        try { return URLEncoder.encode(s == null ? "" : s, "UTF-8"); } catch (Exception e) { return ""; }
    }
}
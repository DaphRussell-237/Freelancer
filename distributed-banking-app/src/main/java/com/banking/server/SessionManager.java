package com.banking.server;

import com.banking.shared.model.Session;
import com.banking.shared.model.User;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

public class SessionManager {
    public static final long TIMEOUT_MS = 15L * 60L * 1000L;

    private static final SecureRandom RANDOM = new SecureRandom();
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();

    public Session create(User user, String host) {
        cleanupExpired();
        String token = Long.toHexString(RANDOM.nextLong()) + Long.toHexString(RANDOM.nextLong());
        Session s = new Session();
        s.setToken(token);
        s.setUserId(user.getId());
        s.setUsername(user.getUsername());
        s.setRole(user.getRole());
        s.setHost(host);
        s.setCreatedAt(System.currentTimeMillis());
        s.setLastActivity(System.currentTimeMillis());
        sessions.put(token, s);
        return s;
    }

    public Session get(String token) {
        if (token == null) return null;
        cleanupExpired();
        Session s = sessions.get(token);
        if (s != null) s.setLastActivity(System.currentTimeMillis());
        return s;
    }

    public void remove(String token) {
        if (token != null) sessions.remove(token);
    }

    public List<Session> active() {
        cleanupExpired();
        return new ArrayList<>(sessions.values());
    }

    public void cleanupExpired() {
        long cutoff = System.currentTimeMillis() - TIMEOUT_MS;
        sessions.entrySet().removeIf(e -> e.getValue().getLastActivity() < cutoff);
    }
}
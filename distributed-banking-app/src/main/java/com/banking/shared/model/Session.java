package com.banking.shared.model;

import java.io.Serializable;

public class Session implements Serializable {
    private static final long serialVersionUID = 1L;

    private String token;
    private int userId;
    private String username;
    private UserRole role;
    private String host;
    private long createdAt;
    private long lastActivity;

    public Session() {}

    public String getToken() { return token; }
    public void setToken(String token) { this.token = token; }
    public int getUserId() { return userId; }
    public void setUserId(int userId) { this.userId = userId; }
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public UserRole getRole() { return role; }
    public void setRole(UserRole role) { this.role = role; }
    public String getHost() { return host; }
    public void setHost(String host) { this.host = host; }
    public long getCreatedAt() { return createdAt; }
    public void setCreatedAt(long createdAt) { this.createdAt = createdAt; }
    public long getLastActivity() { return lastActivity; }
    public void setLastActivity(long lastActivity) { this.lastActivity = lastActivity; }
}
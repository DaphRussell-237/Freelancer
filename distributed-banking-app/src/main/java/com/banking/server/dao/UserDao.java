package com.banking.server.dao;

import com.banking.shared.model.User;
import com.banking.shared.model.UserRole;

import java.sql.*;
import java.util.ArrayList;
import java.util.List;

public class UserDao {

    public User findByUsername(Connection c, String username) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT * FROM customers WHERE username=?")) {
            ps.setString(1, username);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? map(rs) : null;
            }
        }
    }

    public User findById(Connection c, int id) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT * FROM customers WHERE id=?")) {
            ps.setInt(1, id);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? map(rs) : null;
            }
        }
    }

    public int insert(Connection c, String username, String hash, String salt,
                      String fullName, String email, String phone, UserRole role)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "INSERT INTO customers " +
                "(username,password_hash,salt,full_name,email,phone,user_role,created_at) " +
                "VALUES (?,?,?,?,?,?,?,?)", Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, username);
            ps.setString(2, hash);
            ps.setString(3, salt);
            ps.setString(4, fullName);
            ps.setString(5, email);
            ps.setString(6, phone);
            ps.setString(7, role.name());
            ps.setLong(8, System.currentTimeMillis());
            ps.executeUpdate();
            try (ResultSet k = ps.getGeneratedKeys()) { k.next(); return k.getInt(1); }
        }
    }

    public void updateProfile(Connection c, int id, String fullName, String email, String phone)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "UPDATE customers SET full_name=?,email=?,phone=? WHERE id=?")) {
            ps.setString(1, fullName);
            ps.setString(2, email);
            ps.setString(3, phone);
            ps.setInt(4, id);
            ps.executeUpdate();
        }
    }

    public void updatePassword(Connection c, int id, String hash, String salt)
            throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "UPDATE customers SET password_hash=?, salt=? WHERE id=?")) {
            ps.setString(1, hash);
            ps.setString(2, salt);
            ps.setInt(3, id);
            ps.executeUpdate();
        }
    }

    public void incrementFailedAttempts(Connection c, int id) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "UPDATE customers SET failed_attempts = failed_attempts + 1 WHERE id=?")) {
            ps.setInt(1, id);
            ps.executeUpdate();
        }
    }

    public void resetFailedAttempts(Connection c, int id) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "UPDATE customers SET failed_attempts = 0 WHERE id=?")) {
            ps.setInt(1, id);
            ps.executeUpdate();
        }
    }

    public void lockUntil(Connection c, int id, long until) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "UPDATE customers SET locked_until=? WHERE id=?")) {
            ps.setLong(1, until);
            ps.setInt(2, id);
            ps.executeUpdate();
        }
    }

    public List<User> findAll(Connection c) throws SQLException {
        List<User> out = new ArrayList<>();
        try (Statement st = c.createStatement();
             ResultSet rs = st.executeQuery("SELECT * FROM customers ORDER BY username")) {
            while (rs.next()) out.add(map(rs));
        }
        return out;
    }

    private static User map(ResultSet rs) throws SQLException {
        User u = new User();
        u.setId(rs.getInt("id"));
        u.setUsername(rs.getString("username"));
        u.setPasswordHash(rs.getString("password_hash"));
        u.setSalt(rs.getString("salt"));
        u.setFullName(rs.getString("full_name"));
        u.setEmail(rs.getString("email"));
        u.setPhone(rs.getString("phone"));
        u.setRole(UserRole.valueOf(rs.getString("user_role")));
        u.setFailedAttempts(rs.getInt("failed_attempts"));
        u.setLockedUntil(rs.getLong("locked_until"));
        u.setCreatedAt(rs.getLong("created_at"));
        return u;
    }
}
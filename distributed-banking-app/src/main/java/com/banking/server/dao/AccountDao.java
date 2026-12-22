package com.banking.server.dao;

import com.banking.shared.model.Account;
import com.banking.shared.model.AccountStatus;
import com.banking.shared.model.AccountType;

import java.math.BigDecimal;
import java.sql.*;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class AccountDao {

    public Account findById(Connection c, int id) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement("SELECT * FROM accounts WHERE id=?")) {
            ps.setInt(1, id);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? map(rs) : null;
            }
        }
    }

    public Account findByNumber(Connection c, String number) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT * FROM accounts WHERE account_number=?")) {
            ps.setString(1, number);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? map(rs) : null;
            }
        }
    }

    public List<Account> findPage(Connection c, int offset, int limit) throws SQLException {
        List<Account> out = new ArrayList<>();
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT * FROM accounts ORDER BY created_at, id LIMIT ? OFFSET ?")) {
            ps.setInt(1, limit);
            ps.setInt(2, offset);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) out.add(map(rs));
            }
        }
        return out;
    }

    public List<Account> findByCustomer(Connection c, int customerId) throws SQLException {
        List<Account> out = new ArrayList<>();
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT * FROM accounts WHERE customer_id=? ORDER BY created_at, id")) {
            ps.setInt(1, customerId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) out.add(map(rs));
            }
        }
        return out;
    }

    public int countAll(Connection c) throws SQLException {
        try (Statement st = c.createStatement();
             ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM accounts")) {
            return rs.next() ? rs.getInt(1) : 0;
        }
    }

    public List<Account> findAll(Connection c) throws SQLException {
        List<Account> out = new ArrayList<>();
        try (Statement st = c.createStatement();
             ResultSet rs = st.executeQuery("SELECT * FROM accounts ORDER BY created_at, id")) {
            while (rs.next()) out.add(map(rs));
        }
        return out;
    }

    public int insert(Connection c, Account a) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "INSERT INTO accounts " +
                "(account_number,customer_id,account_type,balance,account_status,created_by,created_at) " +
                "VALUES (?,?,?,?,?,?,?)", Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, a.getAccountNumber());
            ps.setInt(2, a.getCustomerId());
            ps.setString(3, a.getType().name());
            ps.setBigDecimal(4, a.getBalance());
            ps.setString(5, a.getStatus().name());
            if (a.getCreatedBy() == null) ps.setNull(6, Types.INTEGER);
            else ps.setInt(6, a.getCreatedBy());
            ps.setLong(7, System.currentTimeMillis());
            ps.executeUpdate();
            try (ResultSet k = ps.getGeneratedKeys()) { k.next(); return k.getInt(1); }
        }
    }

    public void updateStatus(Connection c, String number, AccountStatus status) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "UPDATE accounts SET account_status=? WHERE account_number=?")) {
            ps.setString(1, status.name());
            ps.setString(2, number);
            ps.executeUpdate();
        }
    }

    public void updateBalance(Connection c, int id, BigDecimal balance) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "UPDATE accounts SET balance=? WHERE id=?")) {
            ps.setBigDecimal(1, balance);
            ps.setInt(2, id);
            ps.executeUpdate();
        }
    }

    public void deleteByNumber(Connection c, String number) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "DELETE FROM accounts WHERE account_number=?")) {
            ps.setString(1, number);
            ps.executeUpdate();
        }
    }

    public boolean numberExists(Connection c, String number) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT 1 FROM accounts WHERE account_number=?")) {
            ps.setString(1, number);
            try (ResultSet rs = ps.executeQuery()) { return rs.next(); }
        }
    }

    public String generateUniqueNumber(Connection c) throws SQLException {
        for (int i = 0; i < 20; i++) {
            String candidate = "ACC" + String.format("%010d",
                    Math.abs(UUID.randomUUID().getMostSignificantBits()) % 10_000_000_000L);
            if (!numberExists(c, candidate)) return candidate;
        }
        throw new IllegalStateException("Could not allocate unique account number");
    }

    private static Account map(ResultSet rs) throws SQLException {
        Account a = new Account();
        a.setId(rs.getInt("id"));
        a.setAccountNumber(rs.getString("account_number"));
        a.setCustomerId(rs.getInt("customer_id"));
        a.setType(AccountType.valueOf(rs.getString("account_type")));
        a.setBalance(rs.getBigDecimal("balance"));
        a.setStatus(AccountStatus.valueOf(rs.getString("account_status")));
        int cb = rs.getInt("created_by");
        a.setCreatedBy(rs.wasNull() ? null : cb);
        a.setCreatedAt(rs.getLong("created_at"));
        return a;
    }
}
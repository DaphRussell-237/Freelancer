package com.banking.server.dao;

import com.banking.shared.model.Transaction;
import com.banking.shared.model.TransactionType;

import java.math.BigDecimal;
import java.sql.*;
import java.util.ArrayList;
import java.util.List;

public class TransactionDao {

    public void insert(Connection c, Transaction t) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "INSERT INTO transactions " +
                "(account_id,transaction_type,amount,balance_after,description,related_account,created_at) " +
                "VALUES (?,?,?,?,?,?,?)")) {
            ps.setInt(1, t.getAccountId());
            ps.setString(2, t.getType().name());
            ps.setBigDecimal(3, t.getAmount());
            ps.setBigDecimal(4, t.getBalanceAfter());
            ps.setString(5, t.getDescription());
            ps.setString(6, t.getRelatedAccount());
            ps.setLong(7, System.currentTimeMillis());
            ps.executeUpdate();
        }
    }

    public List<Transaction> findPage(Connection c, int accountId, int offset, int limit)
            throws SQLException {
        List<Transaction> out = new ArrayList<>();
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT * FROM transactions WHERE account_id=? " +
                "ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?")) {
            ps.setInt(1, accountId);
            ps.setInt(2, limit);
            ps.setInt(3, offset);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) out.add(map(rs));
            }
        }
        return out;
    }
    
    public List<Transaction> findByAccount(Connection c, int accountId) throws SQLException {
        List<Transaction> out = new ArrayList<>();
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT * FROM transactions WHERE account_id=? " +
                "ORDER BY created_at DESC, id DESC")) {
            ps.setInt(1, accountId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) out.add(map(rs));
            }
        }
        return out;
    }

    public int countByAccount(Connection c, int accountId) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT COUNT(*) FROM transactions WHERE account_id=?")) {
            ps.setInt(1, accountId);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() ? rs.getInt(1) : 0;
            }
        }
    }

    public BigDecimal sumDebitsSince(Connection c, int accountId, long since) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "SELECT COALESCE(SUM(amount),0) FROM transactions " +
                "WHERE account_id=? AND created_at>=? " +
                "AND transaction_type IN ('WITHDRAWAL','TRANSFER_OUT')")) {
            ps.setInt(1, accountId);
            ps.setLong(2, since);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    BigDecimal v = rs.getBigDecimal(1);
                    return v == null ? BigDecimal.ZERO : v;
                }
                return BigDecimal.ZERO;
            }
        }
    }

    public void deleteByAccountId(Connection c, int accountId) throws SQLException {
        try (PreparedStatement ps = c.prepareStatement(
                "DELETE FROM transactions WHERE account_id=?")) {
            ps.setInt(1, accountId);
            ps.executeUpdate();
        }
    }

    private static Transaction map(ResultSet rs) throws SQLException {
        Transaction t = new Transaction();
        t.setId(rs.getInt("id"));
        t.setAccountId(rs.getInt("account_id"));
        t.setType(TransactionType.valueOf(rs.getString("transaction_type")));
        t.setAmount(rs.getBigDecimal("amount"));
        t.setBalanceAfter(rs.getBigDecimal("balance_after"));
        t.setDescription(rs.getString("description"));
        t.setRelatedAccount(rs.getString("related_account"));
        t.setCreatedAt(rs.getLong("created_at"));
        return t;
    }
}
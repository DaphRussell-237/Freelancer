package com.banking.server;

import java.io.InputStream;
import java.sql.*;
import java.util.Properties;

public class DatabaseManager {
    private final String url;
    private final String user;
    private final String password;

    public DatabaseManager() {
        Properties p = new Properties();
        try (InputStream in = DatabaseManager.class.getClassLoader()
                .getResourceAsStream("db.properties")) {
            if (in != null) p.load(in);
        } catch (Exception ignored) { }

        String u = p.getProperty("db.url", "").trim();
        if (u.isEmpty()) {
            this.url = "jdbc:h2:mem:banking;DB_CLOSE_DELAY=-1;MODE=MySQL;DATABASE_TO_LOWER=TRUE";
            this.user = "sa";
            this.password = "";
        } else {
            this.url = u;
            this.user = p.getProperty("db.user", "");
            this.password = p.getProperty("db.password", "");
        }
    }

    public DatabaseManager(String jdbcUrl) {
        this(jdbcUrl, "sa", "");
    }

    public DatabaseManager(String jdbcUrl, String user, String password) {
        this.url = jdbcUrl;
        this.user = user;
        this.password = password;
    }

    public Connection getConnection() throws SQLException {
        return DriverManager.getConnection(url, user, password);
    }

    public void initSchema() {
        String[] ddl = {
            "CREATE TABLE IF NOT EXISTS customers (" +
                "id INT AUTO_INCREMENT PRIMARY KEY," +
                "username VARCHAR(50) UNIQUE NOT NULL," +
                "password_hash VARCHAR(255) NOT NULL," +
                "salt VARCHAR(255) NOT NULL," +
                "full_name VARCHAR(100) NOT NULL," +
                "email VARCHAR(100)," +
                "phone VARCHAR(30)," +
                "user_role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER'," +
                "failed_attempts INT NOT NULL DEFAULT 0," +
                "locked_until BIGINT NOT NULL DEFAULT 0," +
                "created_at BIGINT NOT NULL)",
            "CREATE TABLE IF NOT EXISTS accounts (" +
                "id INT AUTO_INCREMENT PRIMARY KEY," +
                "account_number VARCHAR(20) UNIQUE NOT NULL," +
                "customer_id INT NOT NULL," +
                "account_type VARCHAR(20) NOT NULL," +
                "balance DECIMAL(15,2) NOT NULL DEFAULT 0," +
                "account_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'," +
                "created_by INT," +
                "created_at BIGINT NOT NULL)",
            "CREATE TABLE IF NOT EXISTS transactions (" +
                "id INT AUTO_INCREMENT PRIMARY KEY," +
                "account_id INT NOT NULL," +
                "transaction_type VARCHAR(20) NOT NULL," +
                "amount DECIMAL(15,2) NOT NULL," +
                "balance_after DECIMAL(15,2) NOT NULL," +
                "description VARCHAR(255)," +
                "related_account VARCHAR(20)," +
                "created_at BIGINT NOT NULL)"
        };
        try (Connection c = getConnection(); Statement st = c.createStatement()) {
            for (String sql : ddl) st.execute(sql);
        } catch (SQLException e) {
            throw new RuntimeException("Schema init failed", e);
        }
    }
}
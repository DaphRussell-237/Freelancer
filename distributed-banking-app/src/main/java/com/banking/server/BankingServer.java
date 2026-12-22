package com.banking.server;

import com.banking.server.dao.AccountDao;
import com.banking.server.dao.TransactionDao;
import com.banking.server.dao.UserDao;
import com.banking.shared.BankingService;
import com.banking.shared.model.UserRole;

import java.rmi.registry.LocateRegistry;
import java.rmi.registry.Registry;
import java.rmi.server.UnicastRemoteObject;
import java.sql.Connection;

public class BankingServer {
    public static final int DEFAULT_PORT = 1099;
    public static final String SERVICE_NAME = "BankingService";

    public static void main(String[] args) throws Exception {
        int port = DEFAULT_PORT;
        if (args.length > 0) port = Integer.parseInt(args[0]);

        DatabaseManager db = new DatabaseManager();
        UserDao userDao = new UserDao();
        AccountDao accountDao = new AccountDao();
        TransactionDao txDao = new TransactionDao();

        // Construct impl FIRST — its constructor calls db.initSchema()
        BankingServiceImpl impl =
                new BankingServiceImpl(db, userDao, accountDao, txDao);

        try (Connection c = db.getConnection()) {
            if (userDao.findByUsername(c, "admin") == null) {
                String salt = PasswordUtil.generateSalt();
                String hash = PasswordUtil.hash("Admin@123", salt);
                userDao.insert(c, "admin", hash, salt, "System Administrator",
                        "admin@bank.local", "0000000000", UserRole.ADMIN);
                System.out.println("Seeded administrator: admin / Admin@123");
            }
        }

        BankingService stub = (BankingService)
                UnicastRemoteObject.exportObject(impl, 0);

        Registry registry;
        try {
            registry = LocateRegistry.createRegistry(port);
        } catch (Exception e) {
            registry = LocateRegistry.getRegistry(port);
        }
        registry.rebind(SERVICE_NAME, stub);
        System.out.println("Banking server ready on port " + port + " as '" + SERVICE_NAME + "'.");
    }
}
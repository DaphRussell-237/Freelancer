package com.banking;

import com.banking.server.BankingServiceImpl;
import com.banking.server.DatabaseManager;
import com.banking.server.dao.AccountDao;
import com.banking.server.dao.TransactionDao;
import com.banking.server.dao.UserDao;
import com.banking.shared.BankingService;
import com.banking.shared.model.Account;
import com.banking.shared.model.AccountType;
import com.banking.shared.model.Session;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.ServerSocket;
import java.rmi.registry.LocateRegistry;
import java.rmi.registry.Registry;
import java.rmi.server.UnicastRemoteObject;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

public class BankingRmiIntegrationTest {

    private Registry registry;
    private BankingService stub;
    private BankingServiceImpl impl;
    private int port;
    private String serviceName;

    @Before
    public void startServer() throws Exception {
        port = findFreePort();
        serviceName = "BankingService_" + System.nanoTime();

        String dbName = "banking-rmi-" + UUID.randomUUID();
        DatabaseManager db = new DatabaseManager(
                "jdbc:h2:mem:" + dbName + ";DB_CLOSE_DELAY=-1;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
                "sa", "");

        impl = new BankingServiceImpl(db, new UserDao(), new AccountDao(), new TransactionDao());
        stub = (BankingService) UnicastRemoteObject.exportObject(impl, 0);
        registry = LocateRegistry.createRegistry(port);
        registry.rebind(serviceName, stub);
    }

    @After
    public void stopServer() throws Exception {
        try { registry.unbind(serviceName); } catch (Exception ignored) { }
        try { UnicastRemoteObject.unexportObject(impl, true); } catch (Exception ignored) { }
        try { UnicastRemoteObject.unexportObject(registry, true); } catch (Exception ignored) { }
    }

    @Test
    public void clientRoundTripsThroughRmi() throws Exception {
        Registry remote = LocateRegistry.getRegistry("localhost", port);
        BankingService remoteService = (BankingService) remote.lookup(serviceName);

        remoteService.register("jdoe", "Password1", "John Doe", "j@x.com", "0102030405");
        Session s = remoteService.login("jdoe", "Password1", "test-host");
        assertThat(s).isNotNull();
        assertThat(s.getUsername()).isEqualTo("jdoe");

        Account a = remoteService.createAccount(s.getToken(), AccountType.CHECKING);
        assertThat(a.getAccountNumber()).startsWith("ACC");

        remoteService.deposit(s.getToken(), a.getAccountNumber(), new BigDecimal("250"));
        assertThat(remoteService.getAccounts(s.getToken()).get(0).getBalance())
                .isEqualByComparingTo("250");

        Account a2 = remoteService.createAccount(s.getToken(), AccountType.CHECKING);
        remoteService.transfer(s.getToken(), a.getAccountNumber(), a2.getAccountNumber(),
                new BigDecimal("50"));

        assertThat(remoteService.countTransactions(s.getToken(), a.getAccountNumber()))
                .isEqualTo(2);
    }

    private static int findFreePort() throws IOException {
        try (ServerSocket s = new ServerSocket(0)) { return s.getLocalPort(); }
    }
}
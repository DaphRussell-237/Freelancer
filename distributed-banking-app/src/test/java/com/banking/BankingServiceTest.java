package com.banking;

import com.banking.server.BankingServiceImpl;
import com.banking.server.DatabaseManager;
import com.banking.server.dao.AccountDao;
import com.banking.server.dao.TransactionDao;
import com.banking.server.dao.UserDao;
import com.banking.shared.BankingException;
import com.banking.shared.model.*;
import org.junit.Before;
import org.junit.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;

public class BankingServiceTest {

    private BankingServiceImpl service;

    @Before
    public void setup() {
        String dbName = "banking-test-" + UUID.randomUUID();
        DatabaseManager db = new DatabaseManager(
                "jdbc:h2:mem:" + dbName + ";DB_CLOSE_DELAY=-1;MODE=MySQL;DATABASE_TO_LOWER=TRUE",
                "sa", "");
        service = new BankingServiceImpl(db, new UserDao(), new AccountDao(), new TransactionDao());
    }

    @Test
    public void registerAndLoginSucceeds() throws Exception {
        service.register("alice", "Password1", "Alice Doe", "a@x.com", "0102030405");
        Session s = service.login("alice", "Password1", "host");
        assertThat(s).isNotNull();
        assertThat(s.getUsername()).isEqualTo("alice");
        assertThat(s.getRole()).isEqualTo(UserRole.CUSTOMER);
    }

    @Test
    public void loginFailsWithWrongPassword() throws Exception {
        service.register("bob", "Password1", "Bob", "b@x.com", "0102030406");
        assertThatThrownBy(() -> service.login("bob", "wrong", "host"))
                .isInstanceOf(BankingException.class)
                .hasMessageContaining("Invalid credentials");
    }

    @Test
    public void depositAndWithdraw() throws Exception {
        Session s = registerLogin("carol");
        Account a = service.createAccount(s.getToken(), AccountType.CHECKING);
        service.deposit(s.getToken(), a.getAccountNumber(), new BigDecimal("100"));
        service.withdraw(s.getToken(), a.getAccountNumber(), new BigDecimal("30"));
        assertThat(service.getAccounts(s.getToken()).get(0).getBalance())
                .isEqualByComparingTo("70");
    }

    @Test
    public void withdrawRejectsSingleDebitOverLimit() throws Exception {
        Session s = registerLogin("dave");
        Account a = service.createAccount(s.getToken(), AccountType.CHECKING);
        service.deposit(s.getToken(), a.getAccountNumber(), new BigDecimal("50000"));
        assertThatThrownBy(() ->
                service.withdraw(s.getToken(), a.getAccountNumber(), new BigDecimal("20000")))
                .isInstanceOf(BankingException.class)
                .hasMessageContaining("Single debit");
    }

    @Test
    public void dailyDebitLimitEnforced() throws Exception {
        Session s = registerLogin("dave2");
        Account a = service.createAccount(s.getToken(), AccountType.CHECKING);
        service.deposit(s.getToken(), a.getAccountNumber(), new BigDecimal("50000"));
        service.withdraw(s.getToken(), a.getAccountNumber(), new BigDecimal("10000"));
        service.withdraw(s.getToken(), a.getAccountNumber(), new BigDecimal("10000"));
        assertThatThrownBy(() ->
                service.withdraw(s.getToken(), a.getAccountNumber(), new BigDecimal("1")))
                .isInstanceOf(BankingException.class)
                .hasMessageContaining("Daily debit limit");
    }

    @Test
    public void transferMovesFundsAndRecordsBothSides() throws Exception {
        Session s = registerLogin("erin");
        Account a1 = service.createAccount(s.getToken(), AccountType.CHECKING);
        Account a2 = service.createAccount(s.getToken(), AccountType.CHECKING);
        service.deposit(s.getToken(), a1.getAccountNumber(), new BigDecimal("500"));
        service.transfer(s.getToken(), a1.getAccountNumber(), a2.getAccountNumber(),
                new BigDecimal("200"));

        List<Account> accs = service.getAccounts(s.getToken());
        assertThat(findBalance(accs, a1.getAccountNumber())).isEqualByComparingTo("300");
        assertThat(findBalance(accs, a2.getAccountNumber())).isEqualByComparingTo("200");

        List<Transaction> srcTx = service.getTransactions(s.getToken(), a1.getAccountNumber());
        List<Transaction> dstTx = service.getTransactions(s.getToken(), a2.getAccountNumber());
        assertThat(srcTx).extracting(Transaction::getType)
                .contains(TransactionType.TRANSFER_OUT);
        assertThat(dstTx).extracting(Transaction::getType)
                .contains(TransactionType.TRANSFER_IN);
    }

    @Test
    public void transferToSameAccountRejected() throws Exception {
        Session s = registerLogin("frank");
        Account a = service.createAccount(s.getToken(), AccountType.CHECKING);
        assertThatThrownBy(() -> service.transfer(
                s.getToken(), a.getAccountNumber(), a.getAccountNumber(), BigDecimal.ONE))
                .isInstanceOf(BankingException.class)
                .hasMessageContaining("must differ");
    }

    @Test
    public void savingsMinimumBalanceEnforced() throws Exception {
        Session s = registerLogin("heidi");
        Account a = service.createAccount(s.getToken(), AccountType.SAVINGS);
        service.deposit(s.getToken(), a.getAccountNumber(), new BigDecimal("100"));

        assertThatThrownBy(() ->
                service.withdraw(s.getToken(), a.getAccountNumber(), new BigDecimal("95")))
                .isInstanceOf(BankingException.class)
                .hasMessageContaining("minimum balance");

        service.withdraw(s.getToken(), a.getAccountNumber(), new BigDecimal("100"));
        assertThat(service.getAccounts(s.getToken()).get(0).getBalance())
                .isEqualByComparingTo("0");
    }

    @Test
    public void customerCannotCallAdminOperations() throws Exception {
        Session s = registerLogin("ivan");
        assertThatThrownBy(() -> service.blockAccount(s.getToken(), "does-not-exist"))
                .isInstanceOf(BankingException.class)
                .hasMessageContaining("Administrator role required");
    }

    @Test
    public void paginationReturnsSlices() throws Exception {
        Session s = registerLogin("judy");
        Account a = service.createAccount(s.getToken(), AccountType.CHECKING);
        for (int i = 1; i <= 5; i++) {
            service.deposit(s.getToken(), a.getAccountNumber(), new BigDecimal(i));
        }
        int total = service.countTransactions(s.getToken(), a.getAccountNumber());
        assertThat(total).isEqualTo(5);

        List<Transaction> page1 = service.getTransactionsPaged(
                s.getToken(), a.getAccountNumber(), 1, 2);
        List<Transaction> page3 = service.getTransactionsPaged(
                s.getToken(), a.getAccountNumber(), 3, 2);
        assertThat(page1).hasSize(2);
        assertThat(page3).hasSize(1);
        assertThat(page1.get(0).getId()).isNotEqualTo(page1.get(1).getId());
    }

    @Test
    public void statementFormatIsCsvFriendly() throws Exception {
        Session s = registerLogin("kate");
        Account a = service.createAccount(s.getToken(), AccountType.CHECKING);
        service.deposit(s.getToken(), a.getAccountNumber(), new BigDecimal("10.50"));
        String csv = service.generateAccountStatement(s.getToken(), a.getAccountNumber());
        assertThat(csv).contains("Account Number," + a.getAccountNumber());
        assertThat(csv).contains("Balance,10.50");
        assertThat(csv).contains("DEPOSIT");
    }


    private Session registerLogin(String name) throws Exception {
        service.register(name, "Password1", name, name + "@x.com", "0102030405");
        return service.login(name, "Password1", "h");
    }

    private BigDecimal findBalance(List<Account> accs, String number) {
        return accs.stream().filter(a -> a.getAccountNumber().equals(number))
                .findFirst().orElseThrow().getBalance();
    }
}
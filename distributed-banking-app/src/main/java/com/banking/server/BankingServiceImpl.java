package com.banking.server;

import com.banking.server.dao.AccountDao;
import com.banking.server.dao.TransactionDao;
import com.banking.server.dao.UserDao;
import com.banking.shared.BankingException;
import com.banking.shared.BankingService;
import com.banking.shared.Money;
import com.banking.shared.model.*;

import java.math.BigDecimal;
import java.sql.Connection;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.locks.ReentrantLock;
import java.util.regex.Pattern;

public class BankingServiceImpl implements BankingService {

    public static final int MAX_OPEN_ACCOUNTS         = 3;
    public static final BigDecimal MIN_DEPOSIT        = new BigDecimal("1");
    public static final BigDecimal MAX_DEPOSIT        = new BigDecimal("1000000");
    public static final BigDecimal MAX_SINGLE_DEBIT   = new BigDecimal("10000");
    public static final BigDecimal DAILY_DEBIT_LIMIT  = new BigDecimal("20000");
    public static final BigDecimal MIN_SAVINGS_BALANCE = new BigDecimal("10");

    private static final Pattern EMAIL    = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final Pattern PHONE    = Pattern.compile("^[0-9+\\-\\s]{6,20}$");
    private static final Pattern USERNAME = Pattern.compile("^[A-Za-z0-9_]{3,30}$");

    private final DatabaseManager db;
    private final UserDao userDao;
    private final AccountDao accountDao;
    private final TransactionDao txDao;
    private final SessionManager sessions = new SessionManager();
    private final ReentrantLock lock = new ReentrantLock();

    public BankingServiceImpl(DatabaseManager db,
                              UserDao userDao,
                              AccountDao accountDao,
                              TransactionDao txDao) {
        this.db = db;
        this.userDao = userDao;
        this.accountDao = accountDao;
        this.txDao = txDao;
        db.initSchema();
    }


    @Override
    public User register(String username, String password, String fullName,
                         String email, String phone) throws BankingException {
        validateUsername(username);
        validatePassword(password);
        if (fullName == null || fullName.trim().length() < 2)
            throw new BankingException("Full name is required.");
        if (email != null && !email.isBlank() && !EMAIL.matcher(email).matches())
            throw new BankingException("Invalid email address.");
        if (phone != null && !phone.isBlank() && !PHONE.matcher(phone).matches())
            throw new BankingException("Invalid phone number.");

        lock.lock();
        try (Connection c = db.getConnection()) {
            if (userDao.findByUsername(c, username) != null)
                throw new BankingException("Username already taken.");
            String salt = PasswordUtil.generateSalt();
            String hash = PasswordUtil.hash(password, salt);
            int id = userDao.insert(c, username, hash, salt, fullName.trim(),
                    email == null ? null : email.trim(),
                    phone == null ? null : phone.trim(), UserRole.CUSTOMER);
            return userDao.findById(c, id);
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Registration failed: " + e.getMessage(), e);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public Session login(String username, String password, String host) throws BankingException {
        if (username == null || password == null)
            throw new BankingException("Username and password are required.");
        lock.lock();
        try (Connection c = db.getConnection()) {
            User u = userDao.findByUsername(c, username);
            if (u == null) throw new BankingException("Invalid credentials.");
            long now = System.currentTimeMillis();
            if (u.getLockedUntil() > now) {
                long sec = (u.getLockedUntil() - now) / 1000;
                throw new BankingException("Account locked. Try again in " + sec + "s.");
            }
            if (!PasswordUtil.verify(password, u.getSalt(), u.getPasswordHash())) {
                userDao.incrementFailedAttempts(c, u.getId());
                int attempts = u.getFailedAttempts() + 1;
                if (attempts >= 5) {
                    userDao.lockUntil(c, u.getId(), now + 5L * 60L * 1000L);
                    userDao.resetFailedAttempts(c, u.getId());
                    throw new BankingException("Too many failed attempts. Locked for 5 minutes.");
                }
                throw new BankingException("Invalid credentials. Attempts left: " + (5 - attempts));
            }
            userDao.resetFailedAttempts(c, u.getId());
            return sessions.create(u, host);
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Login failed: " + e.getMessage(), e);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public void logout(String token) {
        sessions.remove(token);
    }

    @Override
    public User getProfile(String token) throws BankingException {
        return requireUser(token);
    }

    @Override
    public void updateProfile(String token, String fullName, String email, String phone)
            throws BankingException {
        User u = requireUser(token);
        if (fullName == null || fullName.trim().length() < 2)
            throw new BankingException("Full name is required.");
        if (email != null && !email.isBlank() && !EMAIL.matcher(email).matches())
            throw new BankingException("Invalid email address.");
        if (phone != null && !phone.isBlank() && !PHONE.matcher(phone).matches())
            throw new BankingException("Invalid phone number.");
        try (Connection c = db.getConnection()) {
            userDao.updateProfile(c, u.getId(), fullName.trim(),
                    email == null ? null : email.trim(),
                    phone == null ? null : phone.trim());
        } catch (Exception e) {
            throw new BankingException("Update failed: " + e.getMessage(), e);
        }
    }

    @Override
    public void changePassword(String token, String currentPassword, String newPassword)
            throws BankingException {
        User u = requireUser(token);
        if (!PasswordUtil.verify(currentPassword, u.getSalt(), u.getPasswordHash()))
            throw new BankingException("Current password is incorrect.");
        validatePassword(newPassword);
        String salt = PasswordUtil.generateSalt();
        try (Connection c = db.getConnection()) {
            userDao.updatePassword(c, u.getId(), PasswordUtil.hash(newPassword, salt), salt);
        } catch (Exception e) {
            throw new BankingException("Password update failed: " + e.getMessage(), e);
        }
    }


    @Override
    public List<Account> getAccounts(String token) throws BankingException {
        User u = requireUser(token);
        try (Connection c = db.getConnection()) {
            return accountDao.findByCustomer(c, u.getId());
        } catch (Exception e) {
            throw new BankingException("Query failed: " + e.getMessage(), e);
        }
    }

    @Override
    public Account createAccount(String token, AccountType type) throws BankingException {
        User u = requireCustomer(token);
        lock.lock();
        try (Connection c = db.getConnection()) {
            long open = accountDao.findByCustomer(c, u.getId()).stream()
                    .filter(a -> a.getStatus() != AccountStatus.CLOSED).count();
            if (open >= MAX_OPEN_ACCOUNTS)
                throw new BankingException("Maximum of " + MAX_OPEN_ACCOUNTS + " open accounts reached.");
            return insertNewAccount(c, u.getId(), type, null);
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Account creation failed: " + e.getMessage(), e);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public Account createAccountForCustomer(String token, int customerId, AccountType type)
            throws BankingException {
        User admin = requireAdmin(token);
        lock.lock();
        try (Connection c = db.getConnection()) {
            User target = userDao.findById(c, customerId);
            if (target == null) throw new BankingException("Customer not found.");
            if (target.getRole() != UserRole.CUSTOMER)
                throw new BankingException("Cannot create accounts for administrators.");
            long open = accountDao.findByCustomer(c, customerId).stream()
                    .filter(a -> a.getStatus() != AccountStatus.CLOSED).count();
            if (open >= MAX_OPEN_ACCOUNTS)
                throw new BankingException("Customer already has " + MAX_OPEN_ACCOUNTS + " open accounts.");
            return insertNewAccount(c, customerId, type, admin.getId());
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Account creation failed: " + e.getMessage(), e);
        } finally {
            lock.unlock();
        }
    }

    private Account insertNewAccount(Connection c, int customerId, AccountType type, Integer createdBy)
            throws Exception {
        Account a = new Account();
        a.setAccountNumber(accountDao.generateUniqueNumber(c));
        a.setCustomerId(customerId);
        a.setType(type);
        a.setBalance(Money.ZERO);
        a.setStatus(AccountStatus.ACTIVE);
        a.setCreatedBy(createdBy);
        int id = accountDao.insert(c, a);
        return accountDao.findById(c, id);
    }

    @Override
    public void closeAccount(String token, String accountNumber) throws BankingException {
        Session s = requireSession(token);
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (s.getRole() == UserRole.CUSTOMER) {
                if (a.getCustomerId() != s.getUserId())
                    throw new BankingException("You do not own this account.");
            } else {
                if (a.getCreatedBy() == null || a.getCreatedBy() != s.getUserId())
                    throw new BankingException("Administrators can only close accounts they created.");
            }
            if (a.getStatus() == AccountStatus.CLOSED)
                throw new BankingException("Account already closed.");
            if (a.getStatus() == AccountStatus.BLOCKED)
                throw new BankingException("Cannot close a blocked account.");
            if (!Money.isZero(a.getBalance()))
                throw new BankingException("Account balance must be zero before closing.");
            accountDao.updateStatus(c, accountNumber, AccountStatus.CLOSED);
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Close failed: " + e.getMessage(), e);
        }
    }

    @Override
    public void deleteAccount(String token, String accountNumber) throws BankingException {
        Session s = requireSession(token);
        lock.lock();
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (!Money.isZero(a.getBalance()))
                throw new BankingException("Account balance must be zero before deletion.");
            if (s.getRole() == UserRole.CUSTOMER) {
                if (a.getCustomerId() != s.getUserId())
                    throw new BankingException("You do not own this account.");
                if (a.getStatus() == AccountStatus.BLOCKED)
                    throw new BankingException("Cannot delete a blocked account.");
                if (a.getStatus() == AccountStatus.CLOSED)
                    throw new BankingException("Cannot delete a closed account.");
            } else {
                boolean allowed = a.getStatus() == AccountStatus.CLOSED
                        || a.getStatus() == AccountStatus.BLOCKED
                        || (a.getCreatedBy() != null && a.getCreatedBy() == s.getUserId());
                if (!allowed)
                    throw new BankingException("Administrator cannot delete this account.");
            }
            c.setAutoCommit(false);
            try {
                txDao.deleteByAccountId(c, a.getId());
                accountDao.deleteByNumber(c, accountNumber);
                c.commit();
            } catch (Exception e) {
                c.rollback();
                throw e;
            } finally {
                c.setAutoCommit(true);
            }
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Delete failed: " + e.getMessage(), e);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public void blockAccount(String token, String accountNumber) throws BankingException {
        requireAdmin(token);
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (a.getStatus() != AccountStatus.ACTIVE)
                throw new BankingException("Only active accounts can be blocked.");
            accountDao.updateStatus(c, accountNumber, AccountStatus.BLOCKED);
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Block failed: " + e.getMessage(), e);
        }
    }

    @Override
    public void unblockAccount(String token, String accountNumber) throws BankingException {
        requireAdmin(token);
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (a.getStatus() != AccountStatus.BLOCKED)
                throw new BankingException("Only blocked accounts can be unblocked.");
            accountDao.updateStatus(c, accountNumber, AccountStatus.ACTIVE);
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Unblock failed: " + e.getMessage(), e);
        }
    }


    @Override
    public void deposit(String token, String accountNumber, BigDecimal amount) throws BankingException {
        Session s = requireSession(token);
        if (s.getRole() != UserRole.CUSTOMER)
            throw new BankingException("Administrators cannot perform customer operations.");
        if (amount == null || amount.compareTo(MIN_DEPOSIT) < 0 || amount.compareTo(MAX_DEPOSIT) > 0)
            throw new BankingException("Deposit must be between " + MIN_DEPOSIT + " and " + MAX_DEPOSIT + ".");
        BigDecimal amt = Money.round(amount);
        if (!Money.isPositive(amt))
            throw new BankingException("Amount must be at least 0.01.");

        lock.lock();
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (a.getCustomerId() != s.getUserId())
                throw new BankingException("You do not own this account.");
            if (a.getStatus() != AccountStatus.ACTIVE)
                throw new BankingException("Account is not active.");

            BigDecimal newBal = a.getBalance().add(amt);
            runInTx(c, () -> {
                accountDao.updateBalance(c, a.getId(), newBal);
                Transaction t = new Transaction();
                t.setAccountId(a.getId());
                t.setType(TransactionType.DEPOSIT);
                t.setAmount(amt);
                t.setBalanceAfter(newBal);
                t.setDescription("Deposit");
                txDao.insert(c, t);
            });
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Deposit failed: " + e.getMessage(), e);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public void withdraw(String token, String accountNumber, BigDecimal amount) throws BankingException {
        Session s = requireSession(token);
        if (s.getRole() != UserRole.CUSTOMER)
            throw new BankingException("Administrators cannot perform customer operations.");
        if (amount == null || !Money.isPositive(amount))
            throw new BankingException("Amount must be positive.");
        if (amount.compareTo(MAX_SINGLE_DEBIT) > 0)
            throw new BankingException("Single debit cannot exceed " + MAX_SINGLE_DEBIT + ".");
        BigDecimal amt = Money.round(amount);
        if (!Money.isPositive(amt))
            throw new BankingException("Amount must be at least 0.01.");

        lock.lock();
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (a.getCustomerId() != s.getUserId())
                throw new BankingException("You do not own this account.");
            if (a.getStatus() != AccountStatus.ACTIVE)
                throw new BankingException("Account is not active.");

            long startOfDay = LocalDate.now(ZoneId.systemDefault())
                    .atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
            BigDecimal alreadyToday = txDao.sumDebitsSince(c, a.getId(), startOfDay);
            if (alreadyToday.add(amt).compareTo(DAILY_DEBIT_LIMIT) > 0)
                throw new BankingException("Daily debit limit of " + DAILY_DEBIT_LIMIT + " exceeded.");

            if (a.getBalance().compareTo(amt) < 0)
                throw new BankingException("Insufficient balance.");

            BigDecimal newBal = a.getBalance().subtract(amt);
            if (a.getType() == AccountType.SAVINGS
                    && newBal.signum() > 0
                    && newBal.compareTo(MIN_SAVINGS_BALANCE) < 0)
                throw new BankingException("Savings accounts must keep a minimum balance of "
                        + MIN_SAVINGS_BALANCE + " (or zero for closure).");

            runInTx(c, () -> {
                accountDao.updateBalance(c, a.getId(), newBal);
                Transaction t = new Transaction();
                t.setAccountId(a.getId());
                t.setType(TransactionType.WITHDRAWAL);
                t.setAmount(amt);
                t.setBalanceAfter(newBal);
                t.setDescription("Withdrawal");
                txDao.insert(c, t);
            });
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Withdrawal failed: " + e.getMessage(), e);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public void transfer(String token, String fromAccount, String toAccount, BigDecimal amount)
            throws BankingException {
        Session s = requireSession(token);
        if (s.getRole() != UserRole.CUSTOMER)
            throw new BankingException("Administrators cannot perform customer operations.");
        if (fromAccount == null || fromAccount.equals(toAccount))
            throw new BankingException("Source and destination accounts must differ.");
        if (amount == null || !Money.isPositive(amount))
            throw new BankingException("Amount must be positive.");
        if (amount.compareTo(MAX_SINGLE_DEBIT) > 0)
            throw new BankingException("Single debit cannot exceed " + MAX_SINGLE_DEBIT + ".");
        BigDecimal amt = Money.round(amount);
        if (!Money.isPositive(amt))
            throw new BankingException("Amount must be at least 0.01.");

        lock.lock();
        try (Connection c = db.getConnection()) {
            Account src = requireAccount(c, fromAccount);
            Account dst = requireAccount(c, toAccount);
            if (src.getCustomerId() != s.getUserId())
                throw new BankingException("You do not own the source account.");
            if (src.getStatus() != AccountStatus.ACTIVE)
                throw new BankingException("Source account is not active.");
            if (dst.getStatus() != AccountStatus.ACTIVE)
                throw new BankingException("Destination account is not active.");

            long startOfDay = LocalDate.now(ZoneId.systemDefault())
                    .atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
            BigDecimal alreadyToday = txDao.sumDebitsSince(c, src.getId(), startOfDay);
            if (alreadyToday.add(amt).compareTo(DAILY_DEBIT_LIMIT) > 0)
                throw new BankingException("Daily debit limit of " + DAILY_DEBIT_LIMIT + " exceeded.");

            if (src.getBalance().compareTo(amt) < 0)
                throw new BankingException("Insufficient balance.");

            BigDecimal newSrc = src.getBalance().subtract(amt);
            if (src.getType() == AccountType.SAVINGS
                    && newSrc.signum() > 0
                    && newSrc.compareTo(MIN_SAVINGS_BALANCE) < 0)
                throw new BankingException("Savings accounts must keep a minimum balance of "
                        + MIN_SAVINGS_BALANCE + " (or zero for closure).");
            BigDecimal newDst = dst.getBalance().add(amt);

            runInTx(c, () -> {
                accountDao.updateBalance(c, src.getId(), newSrc);
                accountDao.updateBalance(c, dst.getId(), newDst);

                Transaction out = new Transaction();
                out.setAccountId(src.getId());
                out.setType(TransactionType.TRANSFER_OUT);
                out.setAmount(amt);
                out.setBalanceAfter(newSrc);
                out.setDescription("Transfer to " + dst.getAccountNumber());
                out.setRelatedAccount(dst.getAccountNumber());
                txDao.insert(c, out);

                Transaction in = new Transaction();
                in.setAccountId(dst.getId());
                in.setType(TransactionType.TRANSFER_IN);
                in.setAmount(amt);
                in.setBalanceAfter(newDst);
                in.setDescription("Transfer from " + src.getAccountNumber());
                in.setRelatedAccount(src.getAccountNumber());
                txDao.insert(c, in);
            });
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Transfer failed: " + e.getMessage(), e);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public List<Transaction> getTransactions(String token, String accountNumber)
            throws BankingException {
        Session s = requireSession(token);
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (s.getRole() == UserRole.CUSTOMER && a.getCustomerId() != s.getUserId())
                throw new BankingException("You do not own this account.");
            return txDao.findByAccount(c, a.getId());
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Query failed: " + e.getMessage(), e);
        }
    }

    @Override
    public int countTransactions(String token, String accountNumber)
            throws BankingException {
        Session s = requireSession(token);
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (s.getRole() == UserRole.CUSTOMER && a.getCustomerId() != s.getUserId())
                throw new BankingException("You do not own this account.");
            return txDao.countByAccount(c, a.getId());
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Query failed: " + e.getMessage(), e);
        }
    }

    @Override
    public List<Transaction> getTransactionsPaged(String token, String accountNumber,
                                                   int page, int pageSize)
            throws BankingException {
        Session s = requireSession(token);
        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 10;
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (s.getRole() == UserRole.CUSTOMER && a.getCustomerId() != s.getUserId())
                throw new BankingException("You do not own this account.");
            int offset = (page - 1) * pageSize;
            return txDao.findPage(c, a.getId(), offset, pageSize);
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Query failed: " + e.getMessage(), e);
        }
    }

    @Override
    public List<User> getAllCustomers(String token) throws BankingException {
        requireAdmin(token);
        try (Connection c = db.getConnection()) {
            return userDao.findAll(c);
        } catch (Exception e) {
            throw new BankingException("Query failed: " + e.getMessage(), e);
        }
    }

    @Override
    public List<Account> getAllAccounts(String token) throws BankingException {
        requireAdmin(token);
        try (Connection c = db.getConnection()) {
            return accountDao.findAll(c);
        } catch (Exception e) {
            throw new BankingException("Query failed: " + e.getMessage(), e);
        }
    }

    @Override
    public List<Session> getActiveSessions(String token) throws BankingException {
        requireAdmin(token);
        return sessions.active();
    }

    @Override
    public String generateBankReport(String token) throws BankingException {
        requireAdmin(token);
        try (Connection c = db.getConnection()) {
            List<User> customers = userDao.findAll(c);
            List<Account> accounts = accountDao.findAll(c);
            long blocked = accounts.stream().filter(a -> a.getStatus() == AccountStatus.BLOCKED).count();
            long closed  = accounts.stream().filter(a -> a.getStatus() == AccountStatus.CLOSED).count();
            BigDecimal total = accounts.stream()
                    .map(Account::getBalance)
                    .reduce(Money.ZERO, BigDecimal::add);

            StringBuilder sb = new StringBuilder();
            CsvWriter.row(sb, "Bank Report", LocalDate.now());
            CsvWriter.row(sb, "Total Customers", customers.size());
            CsvWriter.row(sb, "Total Accounts", accounts.size());
            CsvWriter.row(sb, "Blocked Accounts", blocked);
            CsvWriter.row(sb, "Closed Accounts", closed);
            CsvWriter.row(sb, "Total Funds", Money.format(total));
            CsvWriter.row(sb, "Active Sessions", sessions.active().size());
            return sb.toString();
        } catch (Exception e) {
            throw new BankingException("Report failed: " + e.getMessage(), e);
        }
    }

    @Override
    public String generateAccountStatement(String token, String accountNumber)
            throws BankingException {
        Session s = requireSession(token);
        try (Connection c = db.getConnection()) {
            Account a = requireAccount(c, accountNumber);
            if (s.getRole() == UserRole.CUSTOMER && a.getCustomerId() != s.getUserId())
                throw new BankingException("You do not own this account.");
            User owner = userDao.findById(c, a.getCustomerId());

            StringBuilder sb = new StringBuilder();
            CsvWriter.row(sb, "Account Statement");
            CsvWriter.row(sb, "Account Number", a.getAccountNumber());
            CsvWriter.row(sb, "Type", a.getType());
            CsvWriter.row(sb, "Owner", owner == null ? "?" : owner.getUsername());
            CsvWriter.row(sb, "Balance", Money.format(a.getBalance()));
            CsvWriter.row(sb, "Status", a.getStatus());
            sb.append('\n');
            CsvWriter.row(sb, "Date", "Type", "Amount", "Balance After", "Description", "Related");
            for (Transaction t : txDao.findByAccount(c, a.getId())) {
                CsvWriter.row(sb, t.getCreatedAt(), t.getType(),
                        Money.format(t.getAmount()), Money.format(t.getBalanceAfter()),
                        t.getDescription(), t.getRelatedAccount());
            }
            return sb.toString();
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Statement failed: " + e.getMessage(), e);
        }
    }


    @FunctionalInterface
    private interface TxAction { void run() throws Exception; }

    private void runInTx(Connection c, TxAction action) throws Exception {
        c.setAutoCommit(false);
        try {
            action.run();
            c.commit();
        } catch (Exception e) {
            c.rollback();
            throw e;
        } finally {
            c.setAutoCommit(true);
        }
    }

    private Session requireSession(String token) throws BankingException {
        Session s = sessions.get(token);
        if (s == null) throw new BankingException("Session expired or invalid.");
        return s;
    }

    private User requireUser(String token) throws BankingException {
        Session s = requireSession(token);
        try (Connection c = db.getConnection()) {
            User u = userDao.findById(c, s.getUserId());
            if (u == null) throw new BankingException("User not found.");
            return u;
        } catch (BankingException e) {
            throw e;
        } catch (Exception e) {
            throw new BankingException("Lookup failed: " + e.getMessage(), e);
        }
    }

    private User requireCustomer(String token) throws BankingException {
        User u = requireUser(token);
        if (u.getRole() != UserRole.CUSTOMER)
            throw new BankingException("Customer role required.");
        return u;
    }

    private User requireAdmin(String token) throws BankingException {
        User u = requireUser(token);
        if (u.getRole() != UserRole.ADMIN)
            throw new BankingException("Administrator role required.");
        return u;
    }

    private Account requireAccount(Connection c, String number) throws BankingException, Exception {
        if (number == null) throw new BankingException("Account number required.");
        Account a = accountDao.findByNumber(c, number);
        if (a == null) throw new BankingException("Account not found.");
        return a;
    }

    private static void validateUsername(String username) throws BankingException {
        if (username == null || !USERNAME.matcher(username).matches())
            throw new BankingException("Username must be 3-30 alphanumeric/underscore characters.");
    }

    private static void validatePassword(String password) throws BankingException {
        if (password == null || password.length() < 8)
            throw new BankingException("Password must be at least 8 characters.");
        boolean hasLetter = false, hasDigit = false;
        for (char c : password.toCharArray()) {
            if (Character.isLetter(c)) hasLetter = true;
            if (Character.isDigit(c))  hasDigit  = true;
        }
        if (!hasLetter || !hasDigit)
            throw new BankingException("Password must contain letters and digits.");
    }
}
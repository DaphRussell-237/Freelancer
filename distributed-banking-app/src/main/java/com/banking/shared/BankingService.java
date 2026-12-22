package com.banking.shared;

import com.banking.shared.model.*;
import java.math.BigDecimal;
import java.rmi.Remote;
import java.rmi.RemoteException;
import java.util.List;

public interface BankingService extends Remote {

    User register(String username, String password, String fullName,
                  String email, String phone)
            throws RemoteException, BankingException;

    Session login(String username, String password, String host)
            throws RemoteException, BankingException;

    void logout(String token) throws RemoteException;

    User getProfile(String token) throws RemoteException, BankingException;

    void updateProfile(String token, String fullName, String email, String phone)
            throws RemoteException, BankingException;

    void changePassword(String token, String currentPassword, String newPassword)
            throws RemoteException, BankingException;

    List<Account> getAccounts(String token) throws RemoteException, BankingException;

    Account createAccount(String token, AccountType type)
            throws RemoteException, BankingException;

    Account createAccountForCustomer(String token, int customerId, AccountType type)
            throws RemoteException, BankingException;

    void closeAccount(String token, String accountNumber)
            throws RemoteException, BankingException;

    void deleteAccount(String token, String accountNumber)
            throws RemoteException, BankingException;

    void blockAccount(String token, String accountNumber)
            throws RemoteException, BankingException;

    void unblockAccount(String token, String accountNumber)
            throws RemoteException, BankingException;

    void deposit(String token, String accountNumber, BigDecimal amount)
            throws RemoteException, BankingException;

    void withdraw(String token, String accountNumber, BigDecimal amount)
            throws RemoteException, BankingException;

    void transfer(String token, String fromAccount, String toAccount, BigDecimal amount)
            throws RemoteException, BankingException;

    List<Transaction> getTransactions(String token, String accountNumber)
            throws RemoteException, BankingException;

    int countTransactions(String token, String accountNumber)
            throws RemoteException, BankingException;

    List<Transaction> getTransactionsPaged(String token, String accountNumber,
                                           int page, int pageSize)
            throws RemoteException, BankingException;

    List<User> getAllCustomers(String token) throws RemoteException, BankingException;

    List<Account> getAllAccounts(String token) throws RemoteException, BankingException;

    List<Session> getActiveSessions(String token) throws RemoteException, BankingException;

    String generateBankReport(String token) throws RemoteException, BankingException;

    String generateAccountStatement(String token, String accountNumber)
            throws RemoteException, BankingException;
}
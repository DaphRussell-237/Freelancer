package com.banking.shared.model;

import com.banking.shared.Money;
import java.io.Serializable;
import java.math.BigDecimal;

public class Account implements Serializable {
    private static final long serialVersionUID = 1L;

    private int id;
    private String accountNumber;
    private int customerId;
    private AccountType type;
    private BigDecimal balance = Money.ZERO;     // ← was double
    private AccountStatus status;
    private Integer createdBy;
    private long createdAt;

    public Account() {}

    public int getId() { return id; }
    public void setId(int id) { this.id = id; }
    public String getAccountNumber() { return accountNumber; }
    public void setAccountNumber(String accountNumber) { this.accountNumber = accountNumber; }
    public int getCustomerId() { return customerId; }
    public void setCustomerId(int customerId) { this.customerId = customerId; }
    public AccountType getType() { return type; }
    public void setType(AccountType type) { this.type = type; }
    public BigDecimal getBalance() { return balance == null ? Money.ZERO : balance; }
    public void setBalance(BigDecimal balance) { this.balance = Money.round(balance); }
    public AccountStatus getStatus() { return status; }
    public void setStatus(AccountStatus status) { this.status = status; }
    public Integer getCreatedBy() { return createdBy; }
    public void setCreatedBy(Integer createdBy) { this.createdBy = createdBy; }
    public long getCreatedAt() { return createdAt; }
    public void setCreatedAt(long createdAt) { this.createdAt = createdAt; }
}
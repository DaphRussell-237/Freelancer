package com.banking.shared.model;

import com.banking.shared.Money;
import java.io.Serializable;
import java.math.BigDecimal;

public class Transaction implements Serializable {
    private static final long serialVersionUID = 1L;

    private int id;
    private int accountId;
    private TransactionType type;
    private BigDecimal amount = Money.ZERO;        // ← was double
    private BigDecimal balanceAfter = Money.ZERO;  // ← was double
    private String description;
    private String relatedAccount;
    private long createdAt;

    public Transaction() {}

    public int getId() { return id; }
    public void setId(int id) { this.id = id; }
    public int getAccountId() { return accountId; }
    public void setAccountId(int accountId) { this.accountId = accountId; }
    public TransactionType getType() { return type; }
    public void setType(TransactionType type) { this.type = type; }
    public BigDecimal getAmount() { return amount == null ? Money.ZERO : amount; }
    public void setAmount(BigDecimal amount) { this.amount = Money.round(amount); }
    public BigDecimal getBalanceAfter() { return balanceAfter == null ? Money.ZERO : balanceAfter; }
    public void setBalanceAfter(BigDecimal balanceAfter) { this.balanceAfter = Money.round(balanceAfter); }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getRelatedAccount() { return relatedAccount; }
    public void setRelatedAccount(String relatedAccount) { this.relatedAccount = relatedAccount; }
    public long getCreatedAt() { return createdAt; }
    public void setCreatedAt(long createdAt) { this.createdAt = createdAt; }
}
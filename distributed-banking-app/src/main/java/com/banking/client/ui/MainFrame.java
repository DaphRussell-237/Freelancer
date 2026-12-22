package com.banking.client.ui;

import com.banking.shared.BankingService;
import com.banking.shared.Money;
import com.banking.shared.model.*;

import javax.swing.*;
import javax.swing.border.EmptyBorder;
import javax.swing.event.DocumentEvent;
import javax.swing.event.DocumentListener;
import javax.swing.table.DefaultTableCellRenderer;
import javax.swing.table.DefaultTableModel;
import javax.swing.table.JTableHeader;
import java.awt.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

public class MainFrame extends JFrame {
    private static final int PAGE_SIZE = 20;
    private static final DateTimeFormatter DATE_FMT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.systemDefault());

    private final BankingService service;
    private final Session session;

    // ── Accounts tab ─────────────────────────────────────────
    private final DefaultComboBoxModel<String> accountModel = new DefaultComboBoxModel<>();
    private final JComboBox<String> accountCombo   = new JComboBox<>(accountModel);
    private final JComboBox<String> txAccountCombo = new JComboBox<>(accountModel);
    private final JPanel accountsPanel = new JPanel();
    private final StatCard totalBalanceCard =
            new StatCard("Total balance", "0.00 CFA", UiTheme.SUCCESS);
    private final StatCard accountCountCard =
            new StatCard("Accounts", "0 accounts", UiTheme.PRIMARY);

    // ── Transactions tab ─────────────────────────────────────
    private final DefaultTableModel txModel = new DefaultTableModel(
            new Object[]{"Date", "Type", "Amount", "Balance after", "Description", "Related"}, 0) {
        @Override public boolean isCellEditable(int row, int col) { return false; }
    };
    private final JTable txTable       = new JTable(txModel);
    private final JTextField txSearch  = new JTextField(18);
    private final JLabel txSummary     = new JLabel(" ");
    private final JLabel pageLabel     = new JLabel("Page 1 / 1");
    private final JButton prevBtn      = new JButton("‹ Prev");
    private final JButton nextBtn      = new JButton("Next ›");

    private List<Transaction> allTransactions = new ArrayList<>();
    private List<Transaction> filteredTx      = new ArrayList<>();
    private int currentPage = 1;
    private int totalPages  = 1;

    // ── Profile tab ──────────────────────────────────────────
    private final JLabel   profileId       = new JLabel();
    private final JLabel   profileUsername = new JLabel();
    private final JLabel   profileRole     = new JLabel();
    private final JTextField profileName   = new JTextField();
    private final JTextField profileEmail  = new JTextField();
    private final JTextField profilePhone  = new JTextField();

    public MainFrame(BankingService service, Session session) {
        super("Banking Dashboard — " + session.getUsername());
        this.service = service;
        this.session = session;
        setDefaultCloseOperation(EXIT_ON_CLOSE);
        setSize(1160, 780);
        setMinimumSize(new Dimension(1020, 680));
        setLocationRelativeTo(null);

        JTabbedPane tabs = new JTabbedPane();
        tabs.setFont(UiTheme.font(13, Font.PLAIN));
        tabs.add("Accounts",     buildAccountsTab());
        tabs.add("Transactions", buildTxTab());
        tabs.add("Profile",      buildProfileTab());
        setContentPane(tabs);

        refreshAccounts();
        refreshProfile();
    }

    // ═════════════════════════════════════════════  Accounts  ═══════════════════
    private JPanel buildAccountsTab() {
        JPanel root = new JPanel(new BorderLayout(0, 12));
        root.setBackground(UiTheme.BACKGROUND);
        root.setBorder(new EmptyBorder(16, 16, 16, 16));

        // ── Summary cards ─────────────────────────────────────
        JPanel summary = new JPanel(new GridLayout(1, 2, 12, 0));
        summary.setOpaque(false);
        summary.add(totalBalanceCard);
        summary.add(accountCountCard);

        // ── Action row 1: create + logout ─────────────────────
        JPanel row1 = new JPanel(new BorderLayout(6, 0));
        row1.setOpaque(false);

        JPanel createGroup = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
        createGroup.setOpaque(false);
        JButton createSavings  = actionButton("+ Savings",  UiTheme.PRIMARY);
        JButton createChecking = actionButton("+ Checking", UiTheme.PRIMARY);
        createGroup.add(createSavings);
        createGroup.add(createChecking);

        JPanel utilGroup = new JPanel(new FlowLayout(FlowLayout.RIGHT, 6, 0));
        utilGroup.setOpaque(false);
        JButton refreshBtn = actionButton("Refresh", UiTheme.MUTED);
        JButton logoutBtn  = actionButton("Logout",  UiTheme.MUTED);
        utilGroup.add(refreshBtn);
        utilGroup.add(logoutBtn);

        row1.add(createGroup, BorderLayout.WEST);
        row1.add(utilGroup,   BorderLayout.EAST);

        // ── Action row 2: active account + operations ─────────
        JPanel row2 = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
        row2.setOpaque(false);
        JLabel activeLbl = new JLabel("Active account:");
        activeLbl.setFont(UiTheme.font(12, Font.PLAIN));
        activeLbl.setForeground(UiTheme.MUTED);
        accountCombo.setPreferredSize(new Dimension(190, 32));
        JButton depositBtn  = actionButton("Deposit",  UiTheme.SUCCESS);
        JButton withdrawBtn = actionButton("Withdraw", UiTheme.PRIMARY);
        JButton transferBtn = actionButton("Transfer", UiTheme.PRIMARY);
        row2.add(activeLbl);
        row2.add(accountCombo);
        row2.add(depositBtn);
        row2.add(withdrawBtn);
        row2.add(transferBtn);

        JPanel top = new JPanel();
        top.setLayout(new BoxLayout(top, BoxLayout.Y_AXIS));
        top.setOpaque(false);
        for (Component c : new Component[]{summary, row1, row2}) {
            if (c instanceof JComponent jc) jc.setAlignmentX(Component.LEFT_ALIGNMENT);
            top.add(c);
            top.add(Box.createVerticalStrut(10));
        }

        // ── Account card grid ─────────────────────────────────
        accountsPanel.setOpaque(false);
        accountsPanel.setLayout(new BoxLayout(accountsPanel, BoxLayout.Y_AXIS));

        JScrollPane scroll = new JScrollPane(accountsPanel);
        scroll.setBorder(BorderFactory.createEmptyBorder());
        scroll.getViewport().setOpaque(false);
        scroll.setOpaque(false);
        scroll.getVerticalScrollBar().setUnitIncrement(16);

        root.add(top,    BorderLayout.NORTH);
        root.add(scroll, BorderLayout.CENTER);

        createSavings.addActionListener(e -> createAccount(AccountType.SAVINGS));
        createChecking.addActionListener(e -> createAccount(AccountType.CHECKING));
        refreshBtn.addActionListener(e -> refreshAccounts());
        logoutBtn.addActionListener(e -> doLogout());

        depositBtn.addActionListener(e -> doDeposit());
        withdrawBtn.addActionListener(e -> doWithdraw());
        transferBtn.addActionListener(e -> doTransfer());

        return root;
    }

    private void refreshAccounts() {
        Async.call(this,
                () -> service.getAccounts(session.getToken()),
                list -> {
                    accountModel.removeAllElements();
                    accountsPanel.removeAll();

                    BigDecimal total = BigDecimal.ZERO;
                    for (Account a : list) {
                        accountModel.addElement(a.getAccountNumber());
                        total = total.add(a.getBalance());
                    }
                    totalBalanceCard.setValue(UiFormat.cfa(total));
                    accountCountCard.setValue(list.size() +
                            (list.size() == 1 ? " account" : " accounts"));

                    if (list.isEmpty()) {
                        accountsPanel.add(new EmptyState(
                                "No accounts yet",
                                "Click '+ Savings' or '+ Checking' to open one."));
                    } else {
                        for (Account a : list) {
                            AccountCard card = new AccountCard(a);
                            card.setAlignmentX(Component.LEFT_ALIGNMENT);
                            accountsPanel.add(card);
                            accountsPanel.add(Box.createVerticalStrut(10));
                        }
                    }
                    accountsPanel.revalidate();
                    accountsPanel.repaint();
                    refreshTransactionsForSelectedAccount();
                });
    }

    private void createAccount(AccountType type) {
        Async.call(this,
                () -> service.createAccount(session.getToken(), type),
                a -> {
                    notify("Account " + a.getAccountNumber() + " created.");
                    refreshAccounts();
                });
    }

    private String selectedAccount() {
        Object v = accountCombo.getSelectedItem();
        return v == null ? null : v.toString();
    }

    private void doDeposit() {
        String acc = selectedAccount();
        if (acc == null) { notify("Select an account first."); return; }
        BigDecimal amt = AmountDialog.ask(this, "Deposit", "Amount to deposit:", null);
        if (amt == null) return;
        Async.call(this,
                () -> { service.deposit(session.getToken(), acc, amt); return null; },
                v -> { notify("Deposit successful."); refreshAccounts(); });
    }

    private void doWithdraw() {
        String acc = selectedAccount();
        if (acc == null) { notify("Select an account first."); return; }
        BigDecimal amt = AmountDialog.ask(this, "Withdraw", "Amount to withdraw:", null);
        if (amt == null) return;
        Async.call(this,
                () -> { service.withdraw(session.getToken(), acc, amt); return null; },
                v -> { notify("Withdrawal successful."); refreshAccounts(); });
    }

    private void doTransfer() {
        String from = selectedAccount();
        if (from == null) { notify("Select an account first."); return; }

        List<String> choices = new ArrayList<>();
        for (int i = 0; i < accountModel.getSize(); i++) {
            String n = accountModel.getElementAt(i);
            if (!n.equals(from)) choices.add(n);
        }
        if (choices.isEmpty()) {
            notify("You need at least two accounts to transfer.");
            return;
        }

        JComboBox<String> toBox = new JComboBox<>(choices.toArray(new String[0]));
        JTextField amtField = new JTextField();
        Object[] msg = {"To account:", toBox, "Amount:", amtField};
        if (JOptionPane.showConfirmDialog(this, msg, "Transfer",
                JOptionPane.OK_CANCEL_OPTION, JOptionPane.PLAIN_MESSAGE)
                != JOptionPane.OK_OPTION) return;

        String to = (String) toBox.getSelectedItem();
        BigDecimal amt;
        try { amt = Money.parse(amtField.getText()); }
        catch (Exception e) { showError(e); return; }

        Async.call(this,
                () -> { service.transfer(session.getToken(), from, to, amt); return null; },
                v -> { notify("Transfer successful."); refreshAccounts(); });
    }

    // ═════════════════════════════════════════════  Transactions  ═══════════════
    private JPanel buildTxTab() {
        JPanel root = new JPanel(new BorderLayout(0, 12));
        root.setBackground(UiTheme.BACKGROUND);
        root.setBorder(new EmptyBorder(16, 16, 16, 16));

        // ── Top bar ───────────────────────────────────────────
        JPanel topBar = new JPanel(new BorderLayout(8, 0));
        topBar.setOpaque(false);

        JPanel left = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
        left.setOpaque(false);
        JLabel lbl = new JLabel("Account:");
        lbl.setFont(UiTheme.font(12, Font.PLAIN));
        lbl.setForeground(UiTheme.MUTED);
        txAccountCombo.setPreferredSize(new Dimension(190, 32));
        left.add(lbl);
        left.add(txAccountCombo);

        JPanel right = new JPanel(new FlowLayout(FlowLayout.RIGHT, 6, 0));
        right.setOpaque(false);
        JLabel sl = new JLabel("Search:");
        sl.setFont(UiTheme.font(12, Font.PLAIN));
        sl.setForeground(UiTheme.MUTED);
        txSearch.setPreferredSize(new Dimension(200, 32));
        right.add(sl);
        right.add(txSearch);

        topBar.add(left,  BorderLayout.WEST);
        topBar.add(right, BorderLayout.EAST);

        // ── Table ─────────────────────────────────────────────
        styleTxTable();
        decorateTxColumns();

        JScrollPane scroll = new JScrollPane(txTable);
        scroll.setBorder(BorderFactory.createLineBorder(UiTheme.BORDER));

        // ── Footer: summary + pagination ──────────────────────
        JPanel footer = new JPanel(new BorderLayout());
        footer.setOpaque(false);
        txSummary.setFont(UiTheme.font(12, Font.PLAIN));
        txSummary.setForeground(UiTheme.MUTED);

        JPanel pager = new JPanel(new FlowLayout(FlowLayout.RIGHT, 6, 0));
        pager.setOpaque(false);
        stylePager(prevBtn);
        stylePager(nextBtn);
        pageLabel.setFont(UiTheme.font(12, Font.PLAIN));
        pageLabel.setForeground(UiTheme.MUTED);
        pager.add(prevBtn);
        pager.add(pageLabel);
        pager.add(nextBtn);

        footer.add(txSummary, BorderLayout.WEST);
        footer.add(pager,     BorderLayout.EAST);

        root.add(topBar, BorderLayout.NORTH);
        root.add(scroll, BorderLayout.CENTER);
        root.add(footer, BorderLayout.SOUTH);

        txAccountCombo.addActionListener(e -> refreshTransactionsForSelectedAccount());
        txSearch.getDocument().addDocumentListener(new SimpleDocListener(this::applyFilter));
        prevBtn.addActionListener(e -> { if (currentPage > 1) { currentPage--; renderPage(); } });
        nextBtn.addActionListener(e -> { if (currentPage < totalPages) { currentPage++; renderPage(); } });

        return root;
    }

    private void styleTxTable() {
        txTable.setRowHeight(38);
        txTable.setFont(UiTheme.font(12, Font.PLAIN));
        txTable.setBackground(UiTheme.CARD);
        txTable.setForeground(UiTheme.TEXT);
        txTable.setGridColor(UiTheme.BORDER);
        txTable.setSelectionBackground(new Color(0xDBEAFE));
        txTable.setSelectionForeground(UiTheme.TEXT);
        txTable.setShowVerticalLines(false);
        txTable.setFillsViewportHeight(true);
        txTable.setIntercellSpacing(new Dimension(0, 1));

        JTableHeader h = txTable.getTableHeader();
        h.setFont(UiTheme.font(11, Font.BOLD));
        h.setBackground(new Color(0xF1F5F9));
        h.setForeground(UiTheme.MUTED);
        h.setBorder(BorderFactory.createMatteBorder(0, 0, 1, 0, UiTheme.BORDER));
        h.setPreferredSize(new Dimension(0, 38));
        h.setReorderingAllowed(false);
    }

    private void decorateTxColumns() {
        // Date – muted, monospace
        txTable.getColumnModel().getColumn(0).setCellRenderer(new DefaultTableCellRenderer() {
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                comp.setFont(new Font("Monospaced", Font.PLAIN, 11));
                comp.setForeground(UiTheme.MUTED);
                return comp;
            }
        });
        // Type – colour-coded
        txTable.getColumnModel().getColumn(1).setCellRenderer(new DefaultTableCellRenderer() {
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                comp.setFont(UiTheme.font(12, Font.BOLD));
                TransactionType type = null;
                try { type = TransactionType.valueOf(String.valueOf(v)); }
                catch (Exception ignored) {}
                if (type == TransactionType.DEPOSIT || type == TransactionType.TRANSFER_IN) {
                    comp.setForeground(UiTheme.SUCCESS);
                } else {
                    comp.setForeground(new Color(0xDC2626));
                }
                return comp;
            }
        });
        // Amount – right aligned, colour-coded
        txTable.getColumnModel().getColumn(2).setCellRenderer(new DefaultTableCellRenderer() {
            { setHorizontalAlignment(RIGHT); }
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                comp.setFont(UiTheme.font(12, Font.BOLD));
                TransactionType type = null;
                try { type = TransactionType.valueOf(
                        String.valueOf(txModel.getValueAt(r, 1))); }
                catch (Exception ignored) {}
                if (type == TransactionType.DEPOSIT || type == TransactionType.TRANSFER_IN) {
                    comp.setForeground(UiTheme.SUCCESS);
                } else {
                    comp.setForeground(new Color(0xDC2626));
                }
                return comp;
            }
        });
        // Balance after – right aligned bold
        txTable.getColumnModel().getColumn(3).setCellRenderer(new DefaultTableCellRenderer() {
            { setHorizontalAlignment(RIGHT); }
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                comp.setFont(UiTheme.font(12, Font.BOLD));
                return comp;
            }
        });
        // Description – muted
        txTable.getColumnModel().getColumn(4).setCellRenderer(new DefaultTableCellRenderer() {
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                comp.setForeground(UiTheme.MUTED);
                return comp;
            }
        });
    }

    private void stylePager(JButton b) {
        b.setFont(UiTheme.font(12, Font.BOLD));
        b.setForeground(UiTheme.PRIMARY);
        b.setBackground(UiTheme.CARD);
        b.setFocusPainted(false);
        b.setCursor(new Cursor(Cursor.HAND_CURSOR));
        b.setBorder(BorderFactory.createCompoundBorder(
                BorderFactory.createLineBorder(UiTheme.BORDER),
                new EmptyBorder(5, 12, 5, 12)));
    }

    private void refreshTransactionsForSelectedAccount() {
        Object v = txAccountCombo.getSelectedItem();
        if (v == null) return;
        String account = v.toString();
        Async.call(this,
                () -> service.getTransactions(session.getToken(), account),
                list -> {
                    allTransactions = list;
                    currentPage = 1;
                    applyFilter();
                });
    }

    private void applyFilter() {
        String q = txSearch.getText().trim().toLowerCase();
        if (q.isEmpty()) {
            filteredTx = allTransactions;
        } else {
            filteredTx = allTransactions.stream()
                    .filter(t -> (t.getDescription() != null &&
                                  t.getDescription().toLowerCase().contains(q))
                            || t.getType().name().toLowerCase().contains(q)
                            || (t.getRelatedAccount() != null &&
                                t.getRelatedAccount().toLowerCase().contains(q)))
                    .collect(Collectors.toList());
        }
        totalPages = Math.max(1, (int) Math.ceil(filteredTx.size() / (double) PAGE_SIZE));
        if (currentPage > totalPages) currentPage = totalPages;
        renderPage();
    }

    private void renderPage() {
        txModel.setRowCount(0);
        int start = (currentPage - 1) * PAGE_SIZE;
        int end   = Math.min(start + PAGE_SIZE, filteredTx.size());
        for (int i = start; i < end; i++) {
            Transaction t = filteredTx.get(i);
            txModel.addRow(new Object[]{
                    DATE_FMT.format(Instant.ofEpochMilli(t.getCreatedAt())),
                    t.getType(),
                    Money.format(t.getAmount()),
                    Money.format(t.getBalanceAfter()),
                    t.getDescription() == null ? "—" : t.getDescription(),
                    t.getRelatedAccount() == null ? "—" : t.getRelatedAccount()
            });
        }
        pageLabel.setText("Page " + currentPage + " / " + totalPages);
        prevBtn.setEnabled(currentPage > 1);
        nextBtn.setEnabled(currentPage < totalPages);
        txSummary.setText(filteredTx.size() + " transaction"
                + (filteredTx.size() == 1 ? "" : "s"));
    }

    // ═════════════════════════════════════════════  Profile  ═══════════════════
    private JPanel buildProfileTab() {
        JPanel root = new JPanel(new BorderLayout());
        root.setBackground(UiTheme.BACKGROUND);
        root.setBorder(new EmptyBorder(16, 16, 16, 16));

        JPanel card = new RoundedPanel(14);
        card.setBackground(UiTheme.CARD);
        card.setLayout(new GridBagLayout());
        card.setBorder(new EmptyBorder(24, 24, 24, 24));

        GridBagConstraints gc = new GridBagConstraints();
        gc.gridx = 0; gc.fill = GridBagConstraints.HORIZONTAL; gc.weightx = 1;
        gc.insets = new Insets(0, 0, 6, 0);

        JLabel title = new JLabel("Profile");
        title.setFont(UiTheme.font(18, Font.BOLD));
        title.setForeground(UiTheme.TEXT);
        gc.gridy = 0; gc.gridwidth = 2;
        card.add(title, gc);

        gc.gridwidth = 1;
        gc.gridy = 1;
        card.add(fieldLabel("Account ID"), gc);
        gc.gridy = 2;
        profileId.setFont(UiTheme.font(13, Font.PLAIN));
        card.add(profileId, gc);

        gc.gridy = 3; gc.insets = new Insets(12, 0, 6, 0);
        card.add(fieldLabel("Username"), gc);
        gc.gridy = 4; gc.insets = new Insets(0, 0, 6, 0);
        profileUsername.setFont(UiTheme.font(13, Font.PLAIN));
        card.add(profileUsername, gc);

        gc.gridy = 5; gc.insets = new Insets(12, 0, 6, 0);
        card.add(fieldLabel("Role"), gc);
        gc.gridy = 6; gc.insets = new Insets(0, 0, 6, 0);
        profileRole.setFont(UiTheme.font(13, Font.BOLD));
        card.add(profileRole, gc);

        gc.gridy = 7; gc.insets = new Insets(12, 0, 6, 0);
        card.add(fieldLabel("Full name"), gc);
        gc.gridy = 8; gc.insets = new Insets(0, 0, 6, 0);
        profileName.setPreferredSize(new Dimension(320, 32));
        card.add(profileName, gc);

        gc.gridy = 9; gc.insets = new Insets(12, 0, 6, 0);
        card.add(fieldLabel("Email"), gc);
        gc.gridy = 10; gc.insets = new Insets(0, 0, 6, 0);
        profileEmail.setPreferredSize(new Dimension(320, 32));
        card.add(profileEmail, gc);

        gc.gridy = 11; gc.insets = new Insets(12, 0, 6, 0);
        card.add(fieldLabel("Phone"), gc);
        gc.gridy = 12; gc.insets = new Insets(0, 0, 6, 0);
        profilePhone.setPreferredSize(new Dimension(320, 32));
        card.add(profilePhone, gc);

        JButton save = actionButton("Save changes", UiTheme.PRIMARY);
        save.addActionListener(e -> saveProfile());
        gc.gridy = 13; gc.insets = new Insets(18, 0, 0, 0);
        card.add(save, gc);

        root.add(card, BorderLayout.NORTH);
        return root;
    }

    private void refreshProfile() {
        Async.call(this,
                () -> service.getProfile(session.getToken()),
                u -> {
                    profileId.setText(String.valueOf(u.getId()));
                    profileUsername.setText(u.getUsername());
                    profileRole.setText(u.getRole().toString());
                    profileName.setText(u.getFullName());
                    profileEmail.setText(u.getEmail() == null ? "" : u.getEmail());
                    profilePhone.setText(u.getPhone() == null ? "" : u.getPhone());
                });
    }

    private void saveProfile() {
        Async.call(this,
                () -> {
                    service.updateProfile(session.getToken(),
                            profileName.getText().trim(),
                            profileEmail.getText().trim(),
                            profilePhone.getText().trim());
                    return null;
                },
                v -> notify("Profile updated."));
    }

    // ═════════════════════════════════════════════  Helpers  ═══════════════════
    private JLabel fieldLabel(String text) {
        JLabel l = new JLabel(text);
        l.setFont(UiTheme.font(11, Font.BOLD));
        l.setForeground(UiTheme.MUTED);
        return l;
    }

    private JButton actionButton(String text, Color fg) {
        JButton b = new JButton(text);
        b.setFont(UiTheme.font(12, Font.BOLD));
        b.setForeground(fg);
        b.setBackground(UiTheme.CARD);
        b.setFocusPainted(false);
        b.setCursor(new Cursor(Cursor.HAND_CURSOR));
        b.setBorder(BorderFactory.createCompoundBorder(
                BorderFactory.createLineBorder(UiTheme.BORDER),
                new EmptyBorder(6, 14, 6, 14)));
        return b;
    }

    private void doLogout() {
        Async.call(this,
                () -> { service.logout(session.getToken()); return null; },
                v -> {
                    dispose();
                    SwingUtilities.invokeLater(() ->
                            new LoginFrame(service).setVisible(true));
                });
    }

    private void notify(String message) {
        // Swap the body for Toast.success(this, message) if preferred.
        JOptionPane.showMessageDialog(this, message, "Info",
                JOptionPane.INFORMATION_MESSAGE);
    }

    private void showError(Throwable ex) {
        JOptionPane.showMessageDialog(this,
                ex.getMessage() == null ? "Operation failed." : ex.getMessage(),
                "Error", JOptionPane.ERROR_MESSAGE);
    }

    private static final class SimpleDocListener implements DocumentListener {
        private final Runnable runnable;
        SimpleDocListener(Runnable r) { this.runnable = r; }
        @Override public void insertUpdate(DocumentEvent e)  { runnable.run(); }
        @Override public void removeUpdate(DocumentEvent e)  { runnable.run(); }
        @Override public void changedUpdate(DocumentEvent e) { runnable.run(); }
    }
}
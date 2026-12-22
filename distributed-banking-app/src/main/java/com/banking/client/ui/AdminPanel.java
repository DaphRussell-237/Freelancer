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
import java.util.List;

public class AdminPanel extends JFrame {
    private final BankingService service;
    private final Session session;

    private final DefaultTableModel accountsModel = new DefaultTableModel(
            new Object[]{"Account #", "Customer ID", "Type", "Balance", "Status", "Created By"}, 0) {
        @Override public boolean isCellEditable(int row, int col) { return false; }
    };
    private final DefaultTableModel customersModel = new DefaultTableModel(
            new Object[]{"ID", "Username", "Full name", "Email", "Phone", "Role"}, 0) {
        @Override public boolean isCellEditable(int row, int col) { return false; }
    };

    private final JTable accountsTable   = new JTable(accountsModel);
    private final JTable customersTable  = new JTable(customersModel);
    private final JTextArea sessionArea  = new JTextArea();
    private final JTextArea reportArea   = new JTextArea();

    private final StatCard totalAccountsCard  = new StatCard("Total accounts",   "0", UiTheme.PRIMARY);
    private final StatCard totalCustomersCard = new StatCard("Customers",        "0", UiTheme.SUCCESS);
    private final StatCard blockedCard        = new StatCard("Blocked",          "0", new Color(0xDC2626));
    private final StatCard sessionsCard       = new StatCard("Active sessions",  "0", new Color(0xEA580C));

    private final JTextField accountSearch  = new JTextField(18);
    private final JTextField customerSearch = new JTextField(18);

    public AdminPanel(BankingService service, Session session) {
        super("Banking Admin — " + session.getUsername());
        this.service = service;
        this.session = session;
        setDefaultCloseOperation(EXIT_ON_CLOSE);
        setSize(1180, 780);
        setMinimumSize(new Dimension(1020, 680));
        setLocationRelativeTo(null);

        JPanel root = new JPanel(new BorderLayout(0, 12));
        root.setBackground(UiTheme.BACKGROUND);
        root.setBorder(new EmptyBorder(16, 16, 16, 16));

        root.add(buildHeader(), BorderLayout.NORTH);
        root.add(buildTabs(),  BorderLayout.CENTER);

        setContentPane(root);
        refreshAll();
    }

    // ────────────────────────────────────────  Header  ────
    private JPanel buildHeader() {
        JPanel header = new JPanel(new BorderLayout(0, 12));
        header.setOpaque(false);

        JPanel titleBar = new JPanel(new BorderLayout());
        titleBar.setOpaque(false);

        JPanel titles = new JPanel();
        titles.setLayout(new BoxLayout(titles, BoxLayout.Y_AXIS));
        titles.setOpaque(false);

        JLabel title = new JLabel("Admin Console");
        title.setFont(UiTheme.font(22, Font.BOLD));
        title.setForeground(UiTheme.TEXT);

        JLabel subtitle = new JLabel("Signed in as " + session.getUsername() +
                "  ·  " + session.getRole());
        subtitle.setFont(UiTheme.font(12, Font.PLAIN));
        subtitle.setForeground(UiTheme.MUTED);

        titles.add(title);
        titles.add(Box.createVerticalStrut(4));
        titles.add(subtitle);

        JPanel right = new JPanel(new FlowLayout(FlowLayout.RIGHT, 8, 0));
        right.setOpaque(false);
        JButton logout = actionButton("Logout", UiTheme.MUTED);
        logout.addActionListener(e -> doLogout());
        right.add(logout);

        titleBar.add(titles, BorderLayout.WEST);
        titleBar.add(right,  BorderLayout.EAST);

        JPanel stats = new JPanel(new GridLayout(1, 4, 12, 0));
        stats.setOpaque(false);
        stats.add(totalAccountsCard);
        stats.add(totalCustomersCard);
        stats.add(blockedCard);
        stats.add(sessionsCard);

        header.add(titleBar, BorderLayout.NORTH);
        header.add(stats,    BorderLayout.SOUTH);
        return header;
    }

    private JTabbedPane buildTabs() {
        JTabbedPane tabs = new JTabbedPane();
        tabs.setFont(UiTheme.font(13, Font.PLAIN));
        tabs.add("Accounts",  buildAccountsTab());
        tabs.add("Customers", buildCustomersTab());
        tabs.add("Sessions",  buildSessionsTab());
        tabs.add("Reports",   buildReportsTab());
        return tabs;
    }

    // ────────────────────────────────────────  Accounts  ────
    private JPanel buildAccountsTab() {
        JPanel root = new JPanel(new BorderLayout(0, 10));
        root.setBackground(UiTheme.BACKGROUND);
        root.setBorder(new EmptyBorder(14, 4, 4, 4));

        JPanel toolbar = new JPanel(new BorderLayout(8, 0));
        toolbar.setOpaque(false);

        JPanel actions = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
        actions.setOpaque(false);
        JButton block     = actionButton("Block",            new Color(0xDC2626));
        JButton unblock   = actionButton("Unblock",          UiTheme.SUCCESS);
        JButton close     = actionButton("Close",            UiTheme.MUTED);
        JButton delete    = actionButton("Delete",           new Color(0xDC2626));
        JButton createFor = actionButton("+ New for customer", UiTheme.PRIMARY);
        actions.add(block); actions.add(unblock); actions.add(close);
        actions.add(delete); actions.add(createFor);

        JPanel searchWrap = new JPanel(new FlowLayout(FlowLayout.RIGHT, 6, 0));
        searchWrap.setOpaque(false);
        JLabel sl = new JLabel("Search:");
        sl.setFont(UiTheme.font(12, Font.PLAIN));
        sl.setForeground(UiTheme.MUTED);
        accountSearch.setPreferredSize(new Dimension(180, 30));
        searchWrap.add(sl);
        searchWrap.add(accountSearch);

        toolbar.add(actions,    BorderLayout.WEST);
        toolbar.add(searchWrap, BorderLayout.EAST);

        styleTable(accountsTable);
        decorateAccountColumns();

        JScrollPane scroll = new JScrollPane(accountsTable);
        scroll.setBorder(BorderFactory.createLineBorder(UiTheme.BORDER));

        root.add(toolbar, BorderLayout.NORTH);
        root.add(scroll,  BorderLayout.CENTER);

        block.addActionListener(e -> accountAction("block", accountsTable));
        unblock.addActionListener(e -> accountAction("unblock", accountsTable));
        close.addActionListener(e -> accountAction("close", accountsTable));
        delete.addActionListener(e -> accountAction("delete", accountsTable));
        createFor.addActionListener(e -> createForCustomer());

        accountSearch.getDocument().addDocumentListener(new SimpleDocListener(this::filterAccounts));
        return root;
    }

    private void decorateAccountColumns() {
        // Account number – monospace bold
        accountsTable.getColumnModel().getColumn(0).setCellRenderer(new DefaultTableCellRenderer() {
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                comp.setFont(new Font("Monospaced", Font.BOLD, 12));
                return comp;
            }
        });
        // Type – muted
        accountsTable.getColumnModel().getColumn(2).setCellRenderer(new DefaultTableCellRenderer() {
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                comp.setForeground(UiTheme.MUTED);
                return comp;
            }
        });
        // Balance – right-aligned bold
        accountsTable.getColumnModel().getColumn(3).setCellRenderer(new DefaultTableCellRenderer() {
            { setHorizontalAlignment(RIGHT); }
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                comp.setFont(UiTheme.font(12, Font.BOLD));
                comp.setForeground(UiTheme.TEXT);
                return comp;
            }
        });
        // Status – StatusPill
        accountsTable.getColumnModel().getColumn(4).setCellRenderer(new DefaultTableCellRenderer() {
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                JPanel wrap = new JPanel(new FlowLayout(FlowLayout.LEFT, 0, 4));
                wrap.setOpaque(true);
                wrap.setBackground(s ? t.getSelectionBackground() : t.getBackground());
                if (v != null) {
                    try {
                        wrap.add(new StatusPill(AccountStatus.valueOf(v.toString())));
                    } catch (Exception e) {
                        wrap.add(new JLabel(v.toString()));
                    }
                }
                return wrap;
            }
        });
    }

    // ────────────────────────────────────────  Customers  ────
    private JPanel buildCustomersTab() {
        JPanel root = new JPanel(new BorderLayout(0, 10));
        root.setBackground(UiTheme.BACKGROUND);
        root.setBorder(new EmptyBorder(14, 4, 4, 4));

        JPanel toolbar = new JPanel(new BorderLayout(8, 0));
        toolbar.setOpaque(false);

        JPanel left = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
        left.setOpaque(false);
        JButton refresh = actionButton("Refresh", UiTheme.PRIMARY);
        left.add(refresh);

        JPanel right = new JPanel(new FlowLayout(FlowLayout.RIGHT, 6, 0));
        right.setOpaque(false);
        JLabel sl = new JLabel("Search:");
        sl.setFont(UiTheme.font(12, Font.PLAIN));
        sl.setForeground(UiTheme.MUTED);
        customerSearch.setPreferredSize(new Dimension(180, 30));
        right.add(sl);
        right.add(customerSearch);

        toolbar.add(left,  BorderLayout.WEST);
        toolbar.add(right, BorderLayout.EAST);

        styleTable(customersTable);
        // Role – colour the ADMIN role
        customersTable.getColumnModel().getColumn(5).setCellRenderer(new DefaultTableCellRenderer() {
            @Override public Component getTableCellRendererComponent(JTable t, Object v,
                    boolean s, boolean f, int r, int c) {
                Component comp = super.getTableCellRendererComponent(t, v, s, f, r, c);
                if (v != null && "ADMIN".equals(v.toString())) {
                    comp.setForeground(new Color(0xEA580C));
                    comp.setFont(UiTheme.font(12, Font.BOLD));
                }
                return comp;
            }
        });

        JScrollPane scroll = new JScrollPane(customersTable);
        scroll.setBorder(BorderFactory.createLineBorder(UiTheme.BORDER));

        root.add(toolbar, BorderLayout.NORTH);
        root.add(scroll,  BorderLayout.CENTER);

        refresh.addActionListener(e -> refreshCustomers());
        customerSearch.getDocument().addDocumentListener(new SimpleDocListener(this::filterCustomers));
        return root;
    }

    // ────────────────────────────────────────  Sessions  ────
    private JPanel buildSessionsTab() {
        JPanel root = new JPanel(new BorderLayout(0, 10));
        root.setBackground(UiTheme.BACKGROUND);
        root.setBorder(new EmptyBorder(14, 4, 4, 4));

        JPanel toolbar = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
        toolbar.setOpaque(false);
        JButton refresh = actionButton("Refresh", UiTheme.PRIMARY);
        toolbar.add(refresh);

        configureCodeArea(sessionArea);

        JScrollPane scroll = new JScrollPane(sessionArea);
        scroll.setBorder(BorderFactory.createLineBorder(UiTheme.BORDER));

        root.add(toolbar, BorderLayout.NORTH);
        root.add(scroll,  BorderLayout.CENTER);

        refresh.addActionListener(e -> refreshSessions());
        return root;
    }

    // ────────────────────────────────────────  Reports  ────
    private JPanel buildReportsTab() {
        JPanel root = new JPanel(new BorderLayout(0, 10));
        root.setBackground(UiTheme.BACKGROUND);
        root.setBorder(new EmptyBorder(14, 4, 4, 4));

        configureCodeArea(reportArea);

        JPanel toolbar = new JPanel(new FlowLayout(FlowLayout.LEFT, 6, 0));
        toolbar.setOpaque(false);
        JButton gen    = actionButton("Generate report", UiTheme.PRIMARY);
        JButton export = actionButton("Export CSV",      UiTheme.SUCCESS);
        toolbar.add(gen);
        toolbar.add(export);

        JScrollPane scroll = new JScrollPane(reportArea);
        scroll.setBorder(BorderFactory.createLineBorder(UiTheme.BORDER));

        root.add(toolbar, BorderLayout.NORTH);
        root.add(scroll,  BorderLayout.CENTER);

        gen.addActionListener(e -> Async.call(this,
                () -> service.generateBankReport(session.getToken()),
                reportArea::setText));

        export.addActionListener(e -> Async.call(this,
                () -> service.generateBankReport(session.getToken()),
                csv -> {
                    JFileChooser fc = new JFileChooser();
                    fc.setSelectedFile(new java.io.File("bank-report.csv"));
                    if (fc.showSaveDialog(this) == JFileChooser.APPROVE_OPTION) {
                        try {
                            java.nio.file.Files.writeString(fc.getSelectedFile().toPath(), csv);
                            notify("Saved to " + fc.getSelectedFile().getName());
                        } catch (Exception ex) { showError(ex); }
                    }
                }));

        return root;
    }

    // ────────────────────────────────────────  Rendering helpers  ────
    private void styleTable(JTable table) {
        table.setRowHeight(38);
        table.setFont(UiTheme.font(12, Font.PLAIN));
        table.setBackground(UiTheme.CARD);
        table.setForeground(UiTheme.TEXT);
        table.setGridColor(UiTheme.BORDER);
        table.setSelectionBackground(new Color(0xDBEAFE));
        table.setSelectionForeground(UiTheme.TEXT);
        table.setShowVerticalLines(false);
        table.setFillsViewportHeight(true);
        table.setIntercellSpacing(new Dimension(0, 1));

        JTableHeader header = table.getTableHeader();
        header.setFont(UiTheme.font(11, Font.BOLD));
        header.setBackground(new Color(0xF1F5F9));
        header.setForeground(UiTheme.MUTED);
        header.setBorder(BorderFactory.createMatteBorder(0, 0, 1, 0, UiTheme.BORDER));
        header.setPreferredSize(new Dimension(0, 38));
        header.setReorderingAllowed(false);
    }

    private void configureCodeArea(JTextArea area) {
        area.setEditable(false);
        area.setFont(new Font("Monospaced", Font.PLAIN, 12));
        area.setBackground(UiTheme.CARD);
        area.setForeground(UiTheme.TEXT);
        area.setBorder(new EmptyBorder(12, 14, 12, 14));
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

    // ────────────────────────────────────────  Data loading  ────
    private void refreshAll() {
        refreshAccounts();
        refreshCustomers();
        refreshSessions();
    }

    private void refreshAccounts() {
        Async.call(this,
                () -> service.getAllAccounts(session.getToken()),
                list -> {
                    accountsModel.setRowCount(0);
                    for (Account a : list) addAccountRow(a);
                    totalAccountsCard.setValue(String.valueOf(list.size()));
                    long blocked = list.stream()
                            .filter(a -> a.getStatus() == AccountStatus.BLOCKED).count();
                    blockedCard.setValue(String.valueOf(blocked));
                });
    }

    private void addAccountRow(Account a) {
        accountsModel.addRow(new Object[]{
                a.getAccountNumber(), a.getCustomerId(), a.getType(),
                Money.format(a.getBalance()), a.getStatus(),
                a.getCreatedBy() == null ? "—" : a.getCreatedBy()
        });
    }

    private void refreshCustomers() {
        Async.call(this,
                () -> service.getAllCustomers(session.getToken()),
                list -> {
                    customersModel.setRowCount(0);
                    for (User u : list) addCustomerRow(u);
                    totalCustomersCard.setValue(String.valueOf(list.size()));
                });
    }

    private void addCustomerRow(User u) {
        customersModel.addRow(new Object[]{
                u.getId(), u.getUsername(), u.getFullName(),
                u.getEmail(), u.getPhone(), u.getRole()
        });
    }

    private void refreshSessions() {
        Async.call(this,
                () -> service.getActiveSessions(session.getToken()),
                list -> {
                    sessionsCard.setValue(String.valueOf(list.size()));
                    StringBuilder sb = new StringBuilder();
                    sb.append(String.format("%-20s %-10s %-26s %s%n",
                            "USERNAME", "ROLE", "HOST", "IDLE"));
                    sb.append("─".repeat(80)).append('\n');
                    long now = System.currentTimeMillis();
                    for (Session s : list) {
                        sb.append(String.format("%-20s %-10s %-26s %ds%n",
                                s.getUsername(), s.getRole(), s.getHost(),
                                (now - s.getLastActivity()) / 1000));
                    }
                    sessionArea.setText(sb.toString());
                });
    }

    // ────────────────────────────────────────  Filtering  ────
    private void filterAccounts() {
        String q = accountSearch.getText().trim().toLowerCase();
        if (q.isEmpty()) { refreshAccounts(); return; }
        Async.call(this,
                () -> service.getAllAccounts(session.getToken()),
                list -> {
                    accountsModel.setRowCount(0);
                    for (Account a : list) {
                        if (a.getAccountNumber().toLowerCase().contains(q)
                                || String.valueOf(a.getCustomerId()).contains(q)
                                || a.getType().name().toLowerCase().contains(q)
                                || a.getStatus().name().toLowerCase().contains(q)) {
                            addAccountRow(a);
                        }
                    }
                });
    }

    private void filterCustomers() {
        String q = customerSearch.getText().trim().toLowerCase();
        if (q.isEmpty()) { refreshCustomers(); return; }
        Async.call(this,
                () -> service.getAllCustomers(session.getToken()),
                list -> {
                    customersModel.setRowCount(0);
                    for (User u : list) {
                        if (u.getUsername().toLowerCase().contains(q)
                                || (u.getFullName() != null &&
                                    u.getFullName().toLowerCase().contains(q))
                                || (u.getEmail() != null &&
                                    u.getEmail().toLowerCase().contains(q))) {
                            addCustomerRow(u);
                        }
                    }
                });
    }

    // ────────────────────────────────────────  Actions  ────
    private void accountAction(String op, JTable table) {
        int row = table.getSelectedRow();
        if (row < 0) { notify("Select an account first."); return; }
        String acc = accountsModel.getValueAt(row, 0).toString();

        Async.call(this, () -> {
            switch (op) {
                case "block":   service.blockAccount(session.getToken(), acc);   break;
                case "unblock": service.unblockAccount(session.getToken(), acc); break;
                case "close":   service.closeAccount(session.getToken(), acc);   break;
                case "delete":
                    if (JOptionPane.showConfirmDialog(this,
                            "Delete account " + acc + " permanently? This cannot be undone.",
                            "Confirm delete",
                            JOptionPane.OK_CANCEL_OPTION,
                            JOptionPane.WARNING_MESSAGE) != JOptionPane.OK_OPTION) {
                        return false;
                    }
                    service.deleteAccount(session.getToken(), acc);
                    break;
            }
            return true;
        }, ok -> {
            if (Boolean.TRUE.equals(ok)) {
                notify("Account " + acc + " — " + op + " complete.");
                refreshAll();
            }
        });
    }

    private void createForCustomer() {
        JTextField idField = new JTextField();
        JComboBox<AccountType> typeBox = new JComboBox<>(AccountType.values());
        Object[] msg = {"Customer ID:", idField, "Account type:", typeBox};
        int ok = JOptionPane.showConfirmDialog(this, msg,
                "New account for customer",
                JOptionPane.OK_CANCEL_OPTION, JOptionPane.PLAIN_MESSAGE);
        if (ok != JOptionPane.OK_OPTION) return;

        int id;
        try { id = Integer.parseInt(idField.getText().trim()); }
        catch (NumberFormatException e) {
            showError(new IllegalArgumentException("Customer ID must be a number."));
            return;
        }
        AccountType type = (AccountType) typeBox.getSelectedItem();

        Async.call(this,
                () -> service.createAccountForCustomer(session.getToken(), id, type),
                a -> {
                    notify("Account " + a.getAccountNumber() + " created.");
                    refreshAll();
                });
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

    // ────────────────────────────────────────  Feedback  ────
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

    /** Tiny DocumentListener backed by a Runnable. */
    private static final class SimpleDocListener implements DocumentListener {
        private final Runnable runnable;
        SimpleDocListener(Runnable r) { this.runnable = r; }
        @Override public void insertUpdate(DocumentEvent e)  { runnable.run(); }
        @Override public void removeUpdate(DocumentEvent e)  { runnable.run(); }
        @Override public void changedUpdate(DocumentEvent e) { runnable.run(); }
    }
}
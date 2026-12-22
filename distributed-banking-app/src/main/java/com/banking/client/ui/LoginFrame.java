package com.banking.client.ui;

import com.banking.shared.BankingService;
import com.banking.shared.model.Session;
import com.banking.shared.model.UserRole;

import javax.swing.*;
import javax.swing.border.EmptyBorder;
import java.awt.*;
import java.net.InetAddress;

public class LoginFrame extends JFrame {
    private final BankingService service;
    private final JTextField usernameField = new JTextField();
    private final JPasswordField passwordField = new JPasswordField();

    public LoginFrame(BankingService service) {
        super("Distributed Banking");
        this.service = service;
        setDefaultCloseOperation(EXIT_ON_CLOSE);
        setSize(820, 500);
        setMinimumSize(new Dimension(760, 460));
        setLocationRelativeTo(null);

        JPanel root = new JPanel(new GridLayout(1, 2));

        // Left — brand panel
        JPanel brand = new JPanel(new GridBagLayout());
        brand.setBackground(UiTheme.PRIMARY);
        brand.setBorder(new EmptyBorder(40, 40, 40, 40));

        JLabel brandName = new JLabel("Banking");
        brandName.setFont(UiTheme.font(34, Font.BOLD));
        brandName.setForeground(Color.WHITE);

        JLabel tagline = new JLabel("Secure · Simple · Fast");
        tagline.setFont(UiTheme.font(14, Font.PLAIN));
        tagline.setForeground(new Color(0xDBEAFE));

        GridBagConstraints bgc = new GridBagConstraints();
        bgc.gridx = 0; bgc.gridy = 0; bgc.anchor = GridBagConstraints.CENTER;
        brand.add(brandName, bgc);
        bgc.gridy = 1; bgc.insets = new Insets(8, 0, 0, 0);
        brand.add(tagline, bgc);

        // Right — form panel
        JPanel form = new JPanel(new GridBagLayout());
        form.setBackground(UiTheme.BACKGROUND);
        form.setBorder(new EmptyBorder(48, 48, 48, 48));

        GridBagConstraints gc = new GridBagConstraints();
        gc.gridx = 0; gc.fill = GridBagConstraints.HORIZONTAL;
        gc.weightx = 1;

        JLabel title = new JLabel("Welcome back");
        title.setFont(UiTheme.font(22, Font.BOLD));
        title.setForeground(UiTheme.TEXT);
        gc.gridy = 0; gc.insets = new Insets(0, 0, 4, 0);
        form.add(title, gc);

        JLabel subtitle = new JLabel("Sign in to your account");
        subtitle.setFont(UiTheme.font(12, Font.PLAIN));
        subtitle.setForeground(UiTheme.MUTED);
        gc.gridy = 1; gc.insets = new Insets(0, 0, 24, 0);
        form.add(subtitle, gc);

        gc.gridy = 2; gc.insets = new Insets(0, 0, 6, 0);
        form.add(fieldLabel("Username"), gc);

        usernameField.setPreferredSize(new Dimension(260, 36));
        gc.gridy = 3; gc.insets = new Insets(0, 0, 16, 0);
        form.add(usernameField, gc);

        gc.gridy = 4; gc.insets = new Insets(0, 0, 6, 0);
        form.add(fieldLabel("Password"), gc);

        passwordField.setPreferredSize(new Dimension(260, 36));
        gc.gridy = 5; gc.insets = new Insets(0, 0, 24, 0);
        form.add(passwordField, gc);

        JButton loginBtn = new JButton("Sign in");
        loginBtn.setPreferredSize(new Dimension(260, 40));
        loginBtn.setFont(UiTheme.font(14, Font.BOLD));
        gc.gridy = 6; gc.insets = new Insets(0, 0, 8, 0);
        form.add(loginBtn, gc);

        JButton registerBtn = new JButton("Create account");
        registerBtn.setPreferredSize(new Dimension(260, 36));
        gc.gridy = 7; gc.insets = new Insets(0, 0, 0, 0);
        form.add(registerBtn, gc);

        root.add(brand);
        root.add(form);
        setContentPane(root);
        getRootPane().setDefaultButton(loginBtn);

        loginBtn.addActionListener(e -> doLogin());
        registerBtn.addActionListener(e -> doRegister());
    }

    private static JLabel fieldLabel(String text) {
        JLabel l = new JLabel(text);
        l.setFont(UiTheme.font(12, Font.PLAIN));
        l.setForeground(UiTheme.MUTED);
        return l;
    }

    private void doLogin() {
        String username = usernameField.getText().trim();
        String password = new String(passwordField.getPassword());
        if (username.isEmpty() || password.isEmpty()) {
            JOptionPane.showMessageDialog(this,
                    "Please enter both username and password.",
                    "Missing credentials", JOptionPane.WARNING_MESSAGE);
            return;
        }
        Async.call(this, () -> {
            String host = InetAddress.getLocalHost().getHostName();
            return service.login(username, password, host);
        }, this::onLoginSuccess);
    }

    private void onLoginSuccess(Session s) {
        dispose();
        if (s.getRole() == UserRole.ADMIN) {
            new AdminPanel(service, s).setVisible(true);
        } else {
            new MainFrame(service, s).setVisible(true);
        }
    }

    private void doRegister() {
        JTextField u = new JTextField();
        JPasswordField p = new JPasswordField();
        JTextField f = new JTextField();
        JTextField em = new JTextField();
        JTextField ph = new JTextField();
        Object[] msg = {
            "Username:", u,
            "Password:", p,
            "Full name:", f,
            "Email:", em,
            "Phone:", ph
        };
        int ok = JOptionPane.showConfirmDialog(this, msg, "Create account",
                JOptionPane.OK_CANCEL_OPTION, JOptionPane.PLAIN_MESSAGE);
        if (ok != JOptionPane.OK_OPTION) return;

        String username = u.getText().trim();
        String password = new String(p.getPassword());
        String fullName = f.getText().trim();
        String email = em.getText().trim();
        String phone = ph.getText().trim();

        Async.call(this, () ->
                service.register(username, password, fullName, email, phone),
                created -> JOptionPane.showMessageDialog(this,
                        "Account created. You can now sign in.",
                        "Welcome!", JOptionPane.INFORMATION_MESSAGE));
    }
}
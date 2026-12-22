package com.banking.client.ui;

import com.banking.shared.model.Account;

import javax.swing.*;
import java.awt.*;

public class AccountCard extends RoundedPanel {
    public AccountCard(Account a) {
        super(16);
        setLayout(new BorderLayout(12, 12));
        setBorder(BorderFactory.createEmptyBorder(16, 20, 16, 20));
        setBackground(UiTheme.CARD);

        JPanel left = new JPanel();
        left.setLayout(new BoxLayout(left, BoxLayout.Y_AXIS));
        left.setOpaque(false);

        JLabel number = new JLabel(a.getAccountNumber());
        number.setFont(UiTheme.font(15, Font.BOLD));
        number.setForeground(UiTheme.TEXT);
        number.setAlignmentX(Component.LEFT_ALIGNMENT);

        JLabel type = new JLabel(a.getType().name());
        type.setFont(UiTheme.font(12, Font.PLAIN));
        type.setForeground(UiTheme.MUTED);
        type.setAlignmentX(Component.LEFT_ALIGNMENT);

        left.add(number);
        left.add(Box.createVerticalStrut(4));
        left.add(type);

        JPanel right = new JPanel();
        right.setLayout(new BoxLayout(right, BoxLayout.Y_AXIS));
        right.setOpaque(false);

        JLabel balance = new JLabel(UiFormat.cfa(a.getBalance()));
        balance.setFont(UiTheme.font(18, Font.BOLD));
        balance.setForeground(UiTheme.TEXT);
        balance.setAlignmentX(Component.RIGHT_ALIGNMENT);

        StatusPill pill = new StatusPill(a.getStatus());
        pill.setAlignmentX(Component.RIGHT_ALIGNMENT);

        right.add(balance);
        right.add(Box.createVerticalStrut(6));
        right.add(pill);

        add(left, BorderLayout.WEST);
        add(right, BorderLayout.EAST);
    }
}
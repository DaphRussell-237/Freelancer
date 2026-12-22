package com.banking.client.ui;

import javax.swing.*;
import javax.swing.border.EmptyBorder;
import java.awt.*;

public class StatCard extends RoundedPanel {
    private final JLabel valueLabel;

    public StatCard(String title, String value, Color accent) {
        super(14);
        setLayout(new BorderLayout(0, 6));
        setBackground(UiTheme.CARD);
        setBorder(new EmptyBorder(16, 18, 16, 18));

        JLabel titleLbl = new JLabel(title.toUpperCase());
        titleLbl.setFont(UiTheme.font(11, Font.BOLD));
        titleLbl.setForeground(UiTheme.MUTED);

        valueLabel = new JLabel(value);
        valueLabel.setFont(UiTheme.font(22, Font.BOLD));
        valueLabel.setForeground(UiTheme.TEXT);

        // Left accent stripe
        JPanel stripe = new JPanel();
        stripe.setBackground(accent);
        stripe.setPreferredSize(new Dimension(4, 0));

        JPanel body = new JPanel();
        body.setOpaque(false);
        body.setLayout(new BoxLayout(body, BoxLayout.Y_AXIS));
        body.add(titleLbl);
        body.add(Box.createVerticalStrut(4));
        body.add(valueLabel);

        add(stripe, BorderLayout.WEST);
        add(body, BorderLayout.CENTER);
    }

    /** Update the displayed value (use when refreshing dashboards). */
    public void setValue(String value) {
        valueLabel.setText(value);
    }
}
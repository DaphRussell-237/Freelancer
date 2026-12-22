package com.banking.client.ui;

import javax.swing.*;
import java.awt.*;

public class EmptyState extends JPanel {
    public EmptyState(String title, String subtitle) {
        setLayout(new BorderLayout());
        setOpaque(false);

        JPanel col = new JPanel(new GridBagLayout());
        col.setOpaque(false);

        GridBagConstraints gc = new GridBagConstraints();
        gc.gridx = 0;
        gc.anchor = GridBagConstraints.CENTER;

        JLabel icon = new JLabel("\u25CB", SwingConstants.CENTER);
        icon.setFont(UiTheme.font(56, Font.PLAIN));
        icon.setForeground(UiTheme.BORDER);
        gc.gridy = 0;
        col.add(icon, gc);

        JLabel titleLbl = new JLabel(title);
        titleLbl.setFont(UiTheme.font(15, Font.BOLD));
        titleLbl.setForeground(UiTheme.MUTED);
        gc.gridy = 1;
        gc.insets = new Insets(8, 0, 0, 0);
        col.add(titleLbl, gc);

        JLabel subLbl = new JLabel(subtitle);
        subLbl.setFont(UiTheme.font(12, Font.PLAIN));
        subLbl.setForeground(UiTheme.MUTED);
        gc.gridy = 2;
        gc.insets = new Insets(4, 0, 0, 0);
        col.add(subLbl, gc);

        add(col, BorderLayout.CENTER);
    }
}
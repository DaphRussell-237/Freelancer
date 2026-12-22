package com.banking.client.ui;

import com.banking.shared.model.AccountStatus;

import javax.swing.*;
import java.awt.*;

public class StatusPill extends JLabel {
    public StatusPill(AccountStatus status) {
        super(status.name());
        setOpaque(false);
        setForeground(Color.WHITE);
        setFont(UiTheme.font(11, Font.BOLD));
        setHorizontalAlignment(CENTER);
        setBorder(BorderFactory.createEmptyBorder(3, 12, 3, 12));
        setBackground(UiTheme.statusColor(status));
    }

    @Override
    protected void paintComponent(Graphics g) {
        Graphics2D g2 = (Graphics2D) g.create();
        g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g2.setColor(getBackground());
        int h = getHeight();
        g2.fillRoundRect(0, 0, getWidth(), h, h, h);
        g2.dispose();
        super.paintComponent(g);
    }
}
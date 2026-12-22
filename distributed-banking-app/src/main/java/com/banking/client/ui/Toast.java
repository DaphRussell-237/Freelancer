package com.banking.client.ui;

import javax.swing.*;
import java.awt.*;
import java.util.Timer;
import java.util.TimerTask;

public final class Toast {
    private Toast() {}

    public static void success(Component owner, String message) { show(owner, message, UiTheme.SUCCESS); }
    public static void error(Component owner, String message)   { show(owner, message, UiTheme.DANGER); }
    public static void info(Component owner, String message)    { show(owner, message, UiTheme.PRIMARY); }

    private static void show(Component owner, String message, Color accent) {
        Window w = owner instanceof Window win
                ? win : (owner == null ? null : SwingUtilities.getWindowAncestor(owner));
        if (w == null) {
            JOptionPane.showMessageDialog(owner, message, "Notice", JOptionPane.INFORMATION_MESSAGE);
            return;
        }

        JWindow popup = new JWindow(w);
        JPanel panel = new JPanel(new BorderLayout(10, 0)) {
            @Override
            protected void paintComponent(Graphics g) {
                Graphics2D g2 = (Graphics2D) g.create();
                g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
                g2.setColor(new Color(0x111827));
                g2.fillRoundRect(0, 0, getWidth(), getHeight(), 10, 10);
                g2.dispose();
            }
        };
        panel.setOpaque(false);
        panel.setBorder(BorderFactory.createEmptyBorder(12, 16, 12, 18));

        JLabel dot = new JLabel("\u25CF");
        dot.setFont(UiTheme.font(14, Font.PLAIN));
        dot.setForeground(accent);
        dot.setPreferredSize(new Dimension(18, 18));

        JLabel text = new JLabel(message);
        text.setFont(UiTheme.font(13, Font.PLAIN));
        text.setForeground(Color.WHITE);

        panel.add(dot, BorderLayout.WEST);
        panel.add(text, BorderLayout.CENTER);

        popup.setContentPane(panel);
        popup.pack();
        if (popup.getWidth() < 240) popup.setSize(240, popup.getHeight());

        Point loc = w.getLocationOnScreen();
        popup.setLocation(
                loc.x + w.getWidth() - popup.getWidth() - 24,
                loc.y + w.getHeight() - popup.getHeight() - 24);
        popup.setVisible(true);

        Timer t = new Timer();
        t.schedule(new TimerTask() {
            @Override public void run() {
                SwingUtilities.invokeLater(() -> { popup.dispose(); t.cancel(); });
            }
        }, 2600);
    }
}
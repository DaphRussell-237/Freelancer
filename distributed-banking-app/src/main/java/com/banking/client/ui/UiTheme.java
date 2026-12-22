package com.banking.client.ui;

import com.banking.shared.model.AccountStatus;
import com.formdev.flatlaf.FlatLightLaf;

import javax.swing.*;
import java.awt.*;

public final class UiTheme {
    public static final Color PRIMARY      = new Color(0x2563EB);
    public static final Color PRIMARY_DARK = new Color(0x1D4ED8);
    public static final Color SUCCESS      = new Color(0x16A34A);
    public static final Color DANGER       = new Color(0xDC2626);
    public static final Color WARNING      = new Color(0xD97706);
    public static final Color MUTED        = new Color(0x6B7280);
    public static final Color BORDER       = new Color(0xE5E7EB);
    public static final Color BACKGROUND   = new Color(0xF3F4F6);
    public static final Color CARD         = Color.WHITE;
    public static final Color TEXT         = new Color(0x111827);

    public static final int RADIUS = 10;

    private UiTheme() {}

    public static void apply() {
        try {
            UIManager.setLookAndFeel(new FlatLightLaf());
        } catch (Exception ignored) {}

        UIManager.put("defaultFont", new Font("Segoe UI", Font.PLAIN, 13));
        UIManager.put("Component.arc", RADIUS);
        UIManager.put("Button.arc", RADIUS);
        UIManager.put("TextComponent.arc", RADIUS);
        UIManager.put("Component.focusWidth", 1);
        UIManager.put("Component.innerFocusWidth", 1);
        UIManager.put("Component.accentColor", PRIMARY);
        UIManager.put("Button.default.background", PRIMARY);
        UIManager.put("Button.default.foreground", Color.WHITE);
        UIManager.put("Button.default.hoverBackground", PRIMARY_DARK);
        UIManager.put("Button.default.pressedBackground", PRIMARY_DARK);
        UIManager.put("ScrollBar.thumbArc", 999);
        UIManager.put("ScrollBar.width", 10);
        UIManager.put("TabbedPane.tabHeight", 36);
        UIManager.put("TabbedPane.showTabSeparators", true);
        UIManager.put("Table.selectionBackground", new Color(0xDBEAFE));
        UIManager.put("Table.selectionForeground", TEXT);
        UIManager.put("Table.showHorizontalLines", true);
        UIManager.put("Table.showVerticalLines", false);
        UIManager.put("Table.intercellSpacing", new Dimension(0, 0));
        UIManager.put("Table.rowHeight", 30);
    }

    public static Font font(int size, int style) {
        return new Font("Segoe UI", style, size);
    }

    public static Color statusColor(AccountStatus status) {
        return switch (status) {
            case ACTIVE  -> SUCCESS;
            case BLOCKED -> DANGER;
            case CLOSED  -> MUTED;
        };
    }
}
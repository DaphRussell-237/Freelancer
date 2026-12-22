package com.banking.client.ui;

import java.math.BigDecimal;
import java.text.SimpleDateFormat;
import java.util.Date;

public final class UiFormat {
    private static final SimpleDateFormat DATE = new SimpleDateFormat("MMM d, yyyy HH:mm");

    private UiFormat() {}

    public static String money(BigDecimal v) {
        return String.format("%,.2f", v == null ? BigDecimal.ZERO : v);
    }

    public static String cfa(BigDecimal v) {
        return money(v) + " CFA";
    }

    public static String date(long epochMs) {
        return DATE.format(new Date(epochMs));
    }
}
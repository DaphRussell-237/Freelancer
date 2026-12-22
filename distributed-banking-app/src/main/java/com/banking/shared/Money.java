package com.banking.shared;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class Money {
    public static final int SCALE = 2;
    public static final RoundingMode ROUNDING = RoundingMode.HALF_UP;
    public static final BigDecimal ZERO = BigDecimal.ZERO.setScale(SCALE, ROUNDING);

    private Money() {}

    public static BigDecimal parse(String s) {
        if (s == null || s.isBlank())
            throw new IllegalArgumentException("Amount required.");
        return new BigDecimal(s.trim()).setScale(SCALE, ROUNDING);
    }

    public static BigDecimal round(BigDecimal v) {
        return v == null ? ZERO : v.setScale(SCALE, ROUNDING);
    }

    public static String format(BigDecimal v) {
        return round(v).toPlainString();
    }

    public static boolean isZero(BigDecimal v) {
        return v == null || v.signum() == 0;
    }

    public static boolean isPositive(BigDecimal v) {
        return v != null && v.signum() > 0;
    }
}
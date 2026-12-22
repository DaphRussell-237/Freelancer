package com.banking.server;

public class CsvWriter {

    private CsvWriter() {}

    public static void row(StringBuilder sb, Object... values) {
        for (int i = 0; i < values.length; i++) {
            if (i > 0) sb.append(',');
            Object v = values[i];
            if (v == null) continue;
            String s = v.toString();
            if (s.contains(",") || s.contains("\"")
                    || s.contains("\n") || s.contains("\r")) {
                sb.append('"').append(s.replace("\"", "\"\"")).append('"');
            } else {
                sb.append(s);
            }
        }
        sb.append('\n');
    }
}
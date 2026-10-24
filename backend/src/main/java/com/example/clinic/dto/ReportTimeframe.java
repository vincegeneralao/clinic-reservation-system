package com.example.clinic.dto;

import java.util.Locale;

public enum ReportTimeframe {

    WEEKLY,
    MONTHLY;

    public static ReportTimeframe parse(String raw) {
        if (raw == null || raw.isBlank()) {
            return WEEKLY;
        }
        try {
            return valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(
                    "Unknown timeframe '" + raw + "'. Supported values: WEEKLY, MONTHLY.");
        }
    }
}

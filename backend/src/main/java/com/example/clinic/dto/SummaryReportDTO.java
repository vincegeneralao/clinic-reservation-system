package com.example.clinic.dto;

import java.time.LocalDate;

/**
 * One cell of the weekly/monthly availability summary matrix:
 * doctor metadata + date + time window + conditional state flag.
 */
public record SummaryReportDTO(
        Long doctorId,
        String doctorName,
        String specialisation,
        LocalDate date,
        String dayOfWeek,
        String timeWindow,
        String status) {

    public static final String STATUS_AVAILABLE = "Available";
    public static final String STATUS_RESERVED = "Reserved";
}

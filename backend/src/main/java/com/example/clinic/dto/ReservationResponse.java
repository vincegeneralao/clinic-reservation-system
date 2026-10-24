package com.example.clinic.dto;

import java.time.LocalDate;
import java.time.LocalTime;

public record ReservationResponse(
        Long id,
        String patientUsername,
        Long doctorId,
        String doctorName,
        LocalDate reservationDate,
        LocalTime startTime,
        LocalTime endTime,
        String consultationDetails) {
}

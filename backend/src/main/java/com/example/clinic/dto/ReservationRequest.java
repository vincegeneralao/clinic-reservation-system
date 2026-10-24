package com.example.clinic.dto;

import java.time.LocalDate;
import java.time.LocalTime;

import org.springframework.format.annotation.DateTimeFormat;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ReservationRequest(

        @NotNull(message = "A clinician must be selected.")
        Long doctorId,

        @NotNull(message = "A reservation date is required (YYYY-MM-DD).")
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
        LocalDate reservationDate,

        @NotNull(message = "A start time is required (HH:mm).")
        LocalTime startTime,

        @NotNull(message = "An end time is required (HH:mm).")
        LocalTime endTime,

        @NotBlank(message = "Consultation details are required.")
        @Size(min = 5, max = 4000, message = "Consultation details must be between 5 and 4000 characters.")
        String consultationDetails) {
}

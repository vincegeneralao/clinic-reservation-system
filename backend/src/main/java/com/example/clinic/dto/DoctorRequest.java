package com.example.clinic.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DoctorRequest(

        @NotBlank(message = "A clinician name is required.")
        @Size(max = 120, message = "Name cannot exceed 120 characters.")
        String name,

        @NotBlank(message = "A specialisation is required.")
        @Size(max = 120, message = "Specialisation cannot exceed 120 characters.")
        String specialisation,

        @NotBlank(message = "A registration number is required.")
        @Size(max = 40, message = "Registration number cannot exceed 40 characters.")
        String registrationNumber) {
}

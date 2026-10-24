package com.example.clinic.controller;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.example.clinic.dto.ReservationRequest;
import com.example.clinic.dto.ReservationResponse;
import com.example.clinic.dto.SummaryReportDTO;
import com.example.clinic.model.Availability;
import com.example.clinic.model.Doctor;
import com.example.clinic.service.ClinicService;

import jakarta.validation.Valid;

@RestController
public class ClinicController {

    private final ClinicService clinicService;

    public ClinicController(ClinicService clinicService) {
        this.clinicService = clinicService;
    }

    @GetMapping("/doctors")
    public List<Doctor> getDoctors() {
        return clinicService.getAllDoctors();
    }

    @GetMapping("/doctors/{doctorId}/availabilities")
    public List<Availability> getDoctorAvailabilities(@PathVariable Long doctorId) {
        return clinicService.getAvailabilities(doctorId);
    }

    @PostMapping("/reservations")
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationResponse createReservation(@Valid @RequestBody ReservationRequest request,
                                                 @AuthenticationPrincipal UserDetails principal) {
        if (principal == null) {
            throw new IllegalArgumentException("A signed-in patient principal is required.");
        }
        return clinicService.createReservation(request, principal.getUsername());
    }

    @GetMapping("/reports")
    public List<SummaryReportDTO> getSummaryReport(
            @RequestParam(value = "timeframe", defaultValue = "WEEKLY") String timeframe,
            @RequestParam(value = "doctorId", required = false) Long doctorId,
            @RequestParam(value = "fromDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate) {
        return clinicService.getSummaryReport(timeframe, doctorId, fromDate);
    }
}

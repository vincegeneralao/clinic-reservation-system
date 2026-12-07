package com.example.clinic.controller;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.example.clinic.dto.DoctorRequest;
import com.example.clinic.dto.MeResponse;
import com.example.clinic.dto.ReservationRequest;
import com.example.clinic.dto.ReservationResponse;
import com.example.clinic.dto.SummaryReportDTO;
import com.example.clinic.model.Availability;
import com.example.clinic.model.Doctor;
import com.example.clinic.service.ClinicService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.validation.Valid;

@Tag(name = "Clinic", description = "Clinic reservation API")
@SecurityRequirement(name = "basicAuth")
@RestController
public class ClinicController {

    private static final List<String> DAY_OF_WEEK_NAMES =
            List.of("MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY");

    private final ClinicService clinicService;

    public ClinicController(ClinicService clinicService) {
        this.clinicService = clinicService;
    }

    @Operation(summary = "Return the authenticated user's identity and roles")
    @GetMapping("/me")
    public MeResponse getMe(@AuthenticationPrincipal UserDetails principal) {
        List<String> roles = principal.getAuthorities().stream()
                .map(authority -> authority.getAuthority().replaceFirst("^ROLE_", ""))
                .distinct()
                .sorted()
                .toList();
        return new MeResponse(principal.getUsername(), roles);
    }

    @Operation(summary = "List clinicians")
    @GetMapping("/doctors")
    public List<Doctor> getDoctors() {
        return clinicService.getAllDoctors();
    }

    @Operation(summary = "List a clinician's weekly availability windows")
    @GetMapping("/doctors/{doctorId}/availabilities")
    public List<Availability> getDoctorAvailabilities(@PathVariable Long doctorId) {
        return clinicService.getAvailabilities(doctorId);
    }

    @Operation(summary = "Add a clinician (admin only)")
    @PostMapping("/doctors")
    @ResponseStatus(HttpStatus.CREATED)
    public Doctor createDoctor(@Valid @RequestBody DoctorRequest request) {
        return clinicService.createDoctor(request);
    }

    @Operation(summary = "Update a clinician (admin only)")
    @PutMapping("/doctors/{doctorId}")
    public Doctor updateDoctor(@PathVariable Long doctorId,
                               @Valid @RequestBody DoctorRequest request) {
        return clinicService.updateDoctor(doctorId, request);
    }

    @Operation(summary = "Remove a clinician (admin only)")
    @DeleteMapping("/doctors/{doctorId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteDoctor(@PathVariable Long doctorId) {
        clinicService.deleteDoctor(doctorId);
    }

    @Operation(summary = "Book a 30-minute slot")
    @PostMapping("/reservations")
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationResponse createReservation(@Valid @RequestBody ReservationRequest request,
                                                 @AuthenticationPrincipal UserDetails principal) {
        if (principal == null) {
            throw new IllegalArgumentException("A signed-in patient principal is required.");
        }
        return clinicService.createReservation(request, principal.getUsername());
    }

    @Operation(summary = "Weekly/monthly availability summary report matrix")
    @GetMapping("/reports")
    public List<SummaryReportDTO> getSummaryReport(
            @RequestParam(value = "timeframe", defaultValue = "WEEKLY") String timeframe,
            @RequestParam(value = "doctorIds", required = false) List<Long> doctorIds,
            @RequestParam(value = "fromDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(value = "dayOfWeeks", required = false) List<String> dayOfWeeks,
            @RequestParam(value = "status", required = false) String status,
            @AuthenticationPrincipal UserDetails principal) {
        requireAdminForAdvancedFilters(dayOfWeeks, status, principal);
        List<DayOfWeek> dayOfWeekFilters = parseDayOfWeeks(dayOfWeeks);
        validateStatusFilter(status);
        return clinicService.getSummaryReport(timeframe, doctorIds, fromDate, dayOfWeekFilters, status);
    }

    @Operation(summary = "Download the availability summary report as an Excel workbook (admin only)")
    @GetMapping("/reports/export")
    public ResponseEntity<byte[]> exportSummaryReport(
            @RequestParam(value = "timeframe", defaultValue = "WEEKLY") String timeframe,
            @RequestParam(value = "doctorIds", required = false) List<Long> doctorIds,
            @RequestParam(value = "fromDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(value = "dayOfWeeks", required = false) List<String> dayOfWeeks,
            @RequestParam(value = "status", required = false) String status) {
        List<DayOfWeek> dayOfWeekFilters = parseDayOfWeeks(dayOfWeeks);
        validateStatusFilter(status);
        List<SummaryReportDTO> rows =
                clinicService.getSummaryReport(timeframe, doctorIds, fromDate, dayOfWeekFilters, status);
        byte[] workbook = clinicService.buildSummaryReportExcel(rows);

        String filename = buildExportFilename(doctorIds, fromDate, dayOfWeekFilters, status);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(filename).build().toString())
                .contentType(MediaType.parseMediaType(
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(workbook);
    }

    /**
     * availability-report-{date}-{clinicians}-{days}-{status}.xlsx
     * where each filter segment is ALL when no restriction (or everything) is selected,
     * clinician first names joined by underscores, lowercase day names, and the
     * lowercase status.
     */
    private String buildExportFilename(List<Long> doctorIds, LocalDate fromDate,
                                       List<DayOfWeek> dayOfWeekFilters, String status) {
        LocalDate anchor = (fromDate != null) ? fromDate : LocalDate.now();

        String clinicianPart;
        int totalDoctors = clinicService.getAllDoctors().size();
        if (doctorIds == null || doctorIds.isEmpty() || doctorIds.size() >= totalDoctors) {
            clinicianPart = "ALL";
        } else {
            clinicianPart = doctorIds.stream()
                    .map(id -> firstNameOf(clinicService.getDoctorById(id).getName()))
                    .collect(Collectors.joining("_"));
        }

        String dayPart = (dayOfWeekFilters == null || dayOfWeekFilters.isEmpty()
                || dayOfWeekFilters.size() >= DayOfWeek.values().length)
                ? "ALL"
                : dayOfWeekFilters.stream()
                        .map(day -> day.name().toLowerCase(Locale.ROOT))
                        .collect(Collectors.joining("_"));

        String statusPart = (status == null || status.isBlank())
                ? "ALL"
                : status.trim().toLowerCase(Locale.ROOT);

        return "availability-report-" + anchor + "-" + clinicianPart + "-" + dayPart
                + "-" + statusPart + ".xlsx";
    }

    /**
     * The day-of-week and status filters are admin-only scheduling tools;
     * ordinary patients receive a 403 if they attempt to use them.
     */
    private void requireAdminForAdvancedFilters(List<String> dayOfWeeks, String status,
                                                UserDetails principal) {
        boolean advancedFiltersRequested = (dayOfWeeks != null && !dayOfWeeks.isEmpty())
                || (status != null && !status.isBlank());
        if (advancedFiltersRequested
                && (principal == null || !principal.getAuthorities().stream()
                        .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority())))) {
            throw new AccessDeniedException("Only administrators may filter the schedule by day or status.");
        }
    }

    private static List<DayOfWeek> parseDayOfWeeks(List<String> dayOfWeeks) {
        if (dayOfWeeks == null || dayOfWeeks.isEmpty()) {
            return null;
        }
        return dayOfWeeks.stream()
                .filter(entry -> entry != null && !entry.isBlank())
                .map(entry -> {
                    try {
                        return DayOfWeek.valueOf(entry.trim().toUpperCase(Locale.ROOT));
                    } catch (IllegalArgumentException ex) {
                        throw new IllegalArgumentException(
                                "Unknown dayOfWeek '" + entry + "'. Expected one of "
                                        + String.join(", ", DAY_OF_WEEK_NAMES) + ".");
                    }
                })
                .toList();
    }

    private static final Set<String> HONORIFIC_PREFIXES =
            Set.of("dr", "mr", "mrs", "ms", "miss", "prof");

    /** First name of a clinician, skipping honorifics like "Dr.". */
    private static String firstNameOf(String fullName) {
        String[] tokens = fullName.trim().split("\\s+");
        for (String token : tokens) {
            String normalized = token.toLowerCase(Locale.ROOT).replaceAll("[^a-z]", "");
            if (!normalized.isEmpty() && !HONORIFIC_PREFIXES.contains(normalized)) {
                return token;
            }
        }
        return tokens[0];
    }

    private static void validateStatusFilter(String status) {
        if (status == null || status.isBlank()) {
            return;
        }
        String normalized = status.trim().toUpperCase(Locale.ROOT);
        if (!"AVAILABLE".equals(normalized) && !"RESERVED".equals(normalized)) {
            throw new IllegalArgumentException(
                    "Unknown status '" + status + "'. Expected AVAILABLE or RESERVED.");
        }
    }
}

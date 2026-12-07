package com.example.clinic.service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.clinic.dto.DoctorRequest;
import com.example.clinic.dto.ReportTimeframe;
import com.example.clinic.dto.ReservationRequest;
import com.example.clinic.dto.ReservationResponse;
import com.example.clinic.dto.SummaryReportDTO;
import com.example.clinic.exception.ConflictException;
import com.example.clinic.exception.ResourceNotFoundException;
import com.example.clinic.exception.SlotNotAvailableException;
import com.example.clinic.model.Availability;
import com.example.clinic.model.Doctor;
import com.example.clinic.model.Reservation;
import com.example.clinic.repository.AvailabilityRepository;
import com.example.clinic.repository.DoctorRepository;
import com.example.clinic.repository.ReservationRepository;

import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

@Service
@RequiredArgsConstructor
public class ClinicService {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");
    private static final int MAX_DETAIL_LENGTH = 4000;

    private final DoctorRepository doctorRepository;
    private final AvailabilityRepository availabilityRepository;
    private final ReservationRepository reservationRepository;

    @Transactional(readOnly = true)
    public List<Doctor> getAllDoctors() {
        return doctorRepository.findAll(Sort.by("name"));
    }

    @Transactional(readOnly = true)
    public Doctor getDoctorById(Long doctorId) {
        return doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "No clinician found with id " + doctorId + "."));
    }

    @Transactional(readOnly = true)
    public List<Availability> getAvailabilities(Long doctorId) {
        getDoctorById(doctorId);
        return availabilityRepository.findByDoctorIdOrderByStartTimeAsc(doctorId);
    }

    @Transactional(readOnly = true)
    public List<Reservation> getReservationsForPatient(String patientUsername) {
        return reservationRepository
                .findByPatientUsernameOrderByReservationDateDescStartTimeAsc(patientUsername);
    }

    /**
     * Books a reservation for the authenticated patient.
     * Guards: field sanity, future date, slot inside a standard availability window,
     * no overlap with an existing reservation (half-open interval logic).
     */
    @Transactional
    public ReservationResponse createReservation(ReservationRequest request, String patientUsername) {
        Doctor doctor = getDoctorById(request.doctorId());

        if (!request.endTime().isAfter(request.startTime())) {
            throw new IllegalArgumentException("endTime must be later than startTime.");
        }
        if (request.reservationDate().isBefore(LocalDate.now())) {
            throw new IllegalArgumentException("reservationDate cannot be in the past.");
        }
        String details = request.consultationDetails().trim();
        if (details.length() > MAX_DETAIL_LENGTH) {
            throw new IllegalArgumentException(
                    "consultationDetails exceeds the maximum length of " + MAX_DETAIL_LENGTH + ".");
        }

        DayOfWeek dayOfWeek = request.reservationDate().getDayOfWeek();
        boolean insideStandardWindow = availabilityRepository
                .findByDoctorIdAndDayOfWeek(doctor.getId(), dayOfWeek)
                .stream()
                .anyMatch(window -> !request.startTime().isBefore(window.getStartTime())
                        && !request.endTime().isAfter(window.getEndTime()));
        if (!insideStandardWindow) {
            throw new SlotNotAvailableException("The requested time is outside "
                    + doctor.getName() + "'s standard availability on " + dayOfWeek + ".");
        }

        if (reservationRepository.existsOverlapping(
                doctor.getId(), request.reservationDate(), request.startTime(), request.endTime())) {
            throw new SlotNotAvailableException(
                    "The requested time overlaps an existing reservation. Please select another slot.");
        }

        Reservation saved = reservationRepository.save(new Reservation(
                patientUsername,
                doctor,
                request.reservationDate(),
                request.startTime(),
                request.endTime(),
                details));

        return new ReservationResponse(
                saved.getId(),
                saved.getPatientUsername(),
                doctor.getId(),
                doctor.getName(),
                saved.getReservationDate(),
                saved.getStartTime(),
                saved.getEndTime(),
                saved.getConsultationDetails());
    }

    /**
     * Builds the weekly or monthly summary availability matrix.
     *
     * WEEKLY  : the 7 days (Mon to Sun) containing the anchor date.
     * MONTHLY : the whole calendar month containing the anchor date.
     *
     * One matrix row per (doctor, calendar date, standard availability window);
     * status flips to "Reserved" when any reservation overlaps that window.
     *
     * Optional admin-only filters:
     *   doctorIds       - restrict the matrix to these clinicians (null/empty = all).
     *   dayOfWeekFilters - restrict the matrix to these days of the week (null/empty = all).
     *   status          - keep only "Available" or only "Reserved" windows.
     */
    @Transactional(readOnly = true)
    public List<SummaryReportDTO> getSummaryReport(String timeframe, List<Long> doctorIds, LocalDate fromDate,
                                                   List<DayOfWeek> dayOfWeekFilters, String statusFilter) {
        ReportTimeframe reportTimeframe = ReportTimeframe.parse(timeframe);
        LocalDate anchor = (fromDate != null) ? fromDate : LocalDate.now();

        LocalDate from;
        LocalDate to;
        if (reportTimeframe == ReportTimeframe.WEEKLY) {
            from = anchor.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            to = from.plusDays(6);
        } else {
            from = anchor.withDayOfMonth(1);
            to = anchor.with(TemporalAdjusters.lastDayOfMonth());
        }

        List<Doctor> doctors = (doctorIds != null && !doctorIds.isEmpty())
                ? doctorIds.stream()
                        .map(this::getDoctorById)
                        .sorted(Comparator.comparing(Doctor::getName))
                        .toList()
                : doctorRepository.findAll(Sort.by("name"));

        boolean filterAvailable = "AVAILABLE".equalsIgnoreCase(statusFilter);
        boolean filterReserved = "RESERVED".equalsIgnoreCase(statusFilter);
        boolean hasDayFilter = dayOfWeekFilters != null && !dayOfWeekFilters.isEmpty();

        List<SummaryReportDTO> matrix = new ArrayList<>();
        for (Doctor doctor : doctors) {
            Map<DayOfWeek, List<Availability>> windowsByDay = availabilityRepository
                    .findByDoctorIdOrderByStartTimeAsc(doctor.getId())
                    .stream()
                    .collect(Collectors.groupingBy(Availability::getDayOfWeek));

            List<Reservation> reservations = reservationRepository
                    .findByDoctorIdAndReservationDateBetween(doctor.getId(), from, to);

            for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
                final LocalDate rowDate = date;
                if (hasDayFilter && !dayOfWeekFilters.contains(rowDate.getDayOfWeek())) {
                    continue;
                }
                for (Availability window : windowsByDay.getOrDefault(rowDate.getDayOfWeek(), List.of())) {
                    boolean reserved = reservations.stream()
                            .anyMatch(r -> r.getReservationDate().isEqual(rowDate)
                                    && r.getStartTime().isBefore(window.getEndTime())
                                    && r.getEndTime().isAfter(window.getStartTime()));
                    if (filterAvailable && reserved) {
                        continue;
                    }
                    if (filterReserved && !reserved) {
                        continue;
                    }
                    matrix.add(new SummaryReportDTO(
                            doctor.getId(),
                            doctor.getName(),
                            doctor.getSpecialisation(),
                            rowDate,
                            rowDate.getDayOfWeek().name(),
                            window.getStartTime().format(HH_MM) + " - " + window.getEndTime().format(HH_MM),
                            reserved ? SummaryReportDTO.STATUS_RESERVED : SummaryReportDTO.STATUS_AVAILABLE));
                }
            }
        }
        return matrix;
    }

    /**
     * Renders a summary matrix (already filtered by the caller) as an
     * .xlsx workbook: bold header row, one line per matrix row, autosized columns.
     */
    public byte[] buildSummaryReportExcel(List<SummaryReportDTO> rows) {
        String[] columns = {"Clinician", "Specialisation", "Date", "Day", "Time window", "Status"};
        try (XSSFWorkbook workbook = new XSSFWorkbook();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Availability");

            CellStyle headerStyle = workbook.createCellStyle();
            Font boldFont = workbook.createFont();
            boldFont.setBold(true);
            headerStyle.setFont(boldFont);

            Row header = sheet.createRow(0);
            for (int i = 0; i < columns.length; i++) {
                Cell cell = header.createCell(i);
                cell.setCellValue(columns[i]);
                cell.setCellStyle(headerStyle);
            }

            int rowIndex = 1;
            for (SummaryReportDTO row : rows) {
                Row line = sheet.createRow(rowIndex++);
                line.createCell(0).setCellValue(row.doctorName());
                line.createCell(1).setCellValue(row.specialisation());
                line.createCell(2).setCellValue(row.date().toString());
                line.createCell(3).setCellValue(row.dayOfWeek());
                line.createCell(4).setCellValue(row.timeWindow());
                line.createCell(5).setCellValue(row.status());
            }

            for (int i = 0; i < columns.length; i++) {
                sheet.autoSizeColumn(i);
            }

            workbook.write(out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to build the Excel availability report.", ex);
        }
    }

    private static final LocalTime DEFAULT_AVAILABILITY_START = LocalTime.of(9, 0);
    private static final LocalTime DEFAULT_AVAILABILITY_END = LocalTime.of(17, 0);

    /**
     * Creates a clinician with the standard Mon-Fri availability window (09:00-17:00).
     */
    @Transactional
    public Doctor createDoctor(DoctorRequest request) {
        Doctor doctor = new Doctor(
                request.name().trim(),
                request.specialisation().trim(),
                request.registrationNumber().trim());
        ensureRegistrationNumberAvailable(doctor.getRegistrationNumber(), null);
        Doctor saved = doctorRepository.save(doctor);
        addDefaultAvailability(saved);
        return saved;
    }

    @Transactional
    public Doctor updateDoctor(Long doctorId, DoctorRequest request) {
        Doctor doctor = getDoctorById(doctorId);
        ensureRegistrationNumberAvailable(request.registrationNumber().trim(), doctor.getId());
        doctor.setName(request.name().trim());
        doctor.setSpecialisation(request.specialisation().trim());
        doctor.setRegistrationNumber(request.registrationNumber().trim());
        return doctorRepository.save(doctor);
    }

    /**
     * Removes a clinician, but only when no reservations reference them.
     */
    @Transactional
    public void deleteDoctor(Long doctorId) {
        Doctor doctor = getDoctorById(doctorId);
        long reservationCount = reservationRepository.countByDoctorId(doctorId);
        if (reservationCount > 0) {
            throw new ConflictException(
                    "Clinician '" + doctor.getName() + "' cannot be removed while "
                            + reservationCount + " reservation(s) reference them.");
        }
        availabilityRepository.deleteByDoctorId(doctorId);
        doctorRepository.delete(doctor);
    }

    private void ensureRegistrationNumberAvailable(String registrationNumber, Long excludeDoctorId) {
        doctorRepository.findByRegistrationNumber(registrationNumber)
                .filter(existing -> !existing.getId().equals(excludeDoctorId))
                .ifPresent(existing -> {
                    throw new ConflictException(
                            "A clinician with registration number '" + registrationNumber
                                    + "' already exists.");
                });
    }

    private void addDefaultAvailability(Doctor doctor) {
        List<DayOfWeek> weekdays = List.of(
                DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY,
                DayOfWeek.THURSDAY, DayOfWeek.FRIDAY);
        for (DayOfWeek day : weekdays) {
            availabilityRepository.save(new Availability(
                    doctor, day, DEFAULT_AVAILABILITY_START, DEFAULT_AVAILABILITY_END));
        }
    }
}

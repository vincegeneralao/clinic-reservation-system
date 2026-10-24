package com.example.clinic.service;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.clinic.dto.ReportTimeframe;
import com.example.clinic.dto.ReservationRequest;
import com.example.clinic.dto.ReservationResponse;
import com.example.clinic.dto.SummaryReportDTO;
import com.example.clinic.exception.ResourceNotFoundException;
import com.example.clinic.exception.SlotNotAvailableException;
import com.example.clinic.model.Availability;
import com.example.clinic.model.Doctor;
import com.example.clinic.model.Reservation;
import com.example.clinic.repository.AvailabilityRepository;
import com.example.clinic.repository.DoctorRepository;
import com.example.clinic.repository.ReservationRepository;

import lombok.RequiredArgsConstructor;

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
     */
    @Transactional(readOnly = true)
    public List<SummaryReportDTO> getSummaryReport(String timeframe, Long doctorId, LocalDate fromDate) {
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

        List<Doctor> doctors = (doctorId != null)
                ? List.of(getDoctorById(doctorId))
                : doctorRepository.findAll(Sort.by("name"));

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
                for (Availability window : windowsByDay.getOrDefault(rowDate.getDayOfWeek(), List.of())) {
                    boolean reserved = reservations.stream()
                            .anyMatch(r -> r.getReservationDate().isEqual(rowDate)
                                    && r.getStartTime().isBefore(window.getEndTime())
                                    && r.getEndTime().isAfter(window.getStartTime()));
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
}

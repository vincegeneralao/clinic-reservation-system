package com.example.clinic.repository;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.example.clinic.model.Reservation;

@Repository
public interface ReservationRepository extends JpaRepository<Reservation, Long> {

    /** Boundary-date queries: all reservations whose date falls within [from, to] inclusive. */
    List<Reservation> findByReservationDateBetween(LocalDate from, LocalDate to);

    List<Reservation> findByDoctorIdAndReservationDateBetween(Long doctorId, LocalDate from, LocalDate to);

    List<Reservation> findByPatientUsernameOrderByReservationDateDescStartTimeAsc(String patientUsername);

    long countByDoctorId(Long doctorId);

    /** Overlap predicate: two half-open intervals [startA, endA) and [startB, endB) overlap when
     *  startA < endB AND endA > startB. Used to reject double-booked slots. */
    @Query("SELECT CASE WHEN COUNT(r) > 0 THEN true ELSE false END FROM Reservation r "
            + "WHERE r.doctor.id = :doctorId "
            + "AND r.reservationDate = :reservationDate "
            + "AND r.startTime < :endTime "
            + "AND r.endTime > :startTime")
    boolean existsOverlapping(@Param("doctorId") Long doctorId,
                              @Param("reservationDate") LocalDate reservationDate,
                              @Param("startTime") LocalTime startTime,
                              @Param("endTime") LocalTime endTime);

    @Query("SELECT r FROM Reservation r "
            + "WHERE r.doctor.id = :doctorId "
            + "AND r.reservationDate = :reservationDate "
            + "AND r.startTime < :endTime "
            + "AND r.endTime > :startTime")
    List<Reservation> findOverlapping(@Param("doctorId") Long doctorId,
                                      @Param("reservationDate") LocalDate reservationDate,
                                      @Param("startTime") LocalTime startTime,
                                      @Param("endTime") LocalTime endTime);
}

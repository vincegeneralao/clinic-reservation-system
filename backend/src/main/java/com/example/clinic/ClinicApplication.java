package com.example.clinic;

import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.List;

import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

import com.example.clinic.model.Availability;
import com.example.clinic.model.Doctor;
import com.example.clinic.repository.AvailabilityRepository;
import com.example.clinic.repository.DoctorRepository;

import lombok.extern.slf4j.Slf4j;

@SpringBootApplication
@Slf4j
public class ClinicApplication {

    public static void main(String[] args) {
        SpringApplication.run(ClinicApplication.class, args);
    }

    /**
     * Seeds the in-memory database on startup: 3 doctors, each with 5 standard
     * weekday (Monday to Friday) daily availability rows.
     */
    @Bean
    CommandLineRunner seedDatabase(DoctorRepository doctorRepository,
                                   AvailabilityRepository availabilityRepository) {
        return args -> {
            if (doctorRepository.count() > 0) {
                return;
            }

            Doctor emily = doctorRepository.save(
                    new Doctor("Dr. Emily Hart", "General Practice", "MED-10001"));
            Doctor rajesh = doctorRepository.save(
                    new Doctor("Dr. Rajesh Patel", "Cardiology", "MED-10002"));
            Doctor sofia = doctorRepository.save(
                    new Doctor("Dr. Sofia Nguyen", "Dermatology", "MED-10003"));

            addWeeklyAvailability(availabilityRepository, emily,
                    LocalTime.of(9, 0), LocalTime.of(17, 0));
            addWeeklyAvailability(availabilityRepository, rajesh,
                    LocalTime.of(8, 30), LocalTime.of(16, 30));
            addWeeklyAvailability(availabilityRepository, sofia,
                    LocalTime.of(10, 0), LocalTime.of(18, 0));

            log.info("Seed data loaded: {} doctors, {} availability rows",
                    doctorRepository.count(), availabilityRepository.count());
        };
    }

    private static void addWeeklyAvailability(AvailabilityRepository availabilityRepository,
                                              Doctor doctor,
                                              LocalTime startTime,
                                              LocalTime endTime) {
        List<DayOfWeek> weekdays = List.of(
                DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY,
                DayOfWeek.THURSDAY, DayOfWeek.FRIDAY);
        for (DayOfWeek day : weekdays) {
            availabilityRepository.save(new Availability(doctor, day, startTime, endTime));
        }
    }
}

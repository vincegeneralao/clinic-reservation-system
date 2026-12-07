package com.example.clinic.exception;

/** Thrown when an operation conflicts with existing data (e.g. duplicate registration number). */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}

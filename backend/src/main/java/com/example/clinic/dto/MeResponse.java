package com.example.clinic.dto;

import java.util.List;

/** The authenticated user's identity and roles, as exposed to the frontend. */
public record MeResponse(String username, List<String> roles) {
}

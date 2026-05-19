package com.lend.poc.dto;

public record AuthResponse(
        String userId,
        String username,
        String displayName,
        String email,
        String customerId,
        String role
) {}

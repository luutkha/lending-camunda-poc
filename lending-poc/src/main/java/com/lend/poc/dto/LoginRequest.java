package com.lend.poc.dto;

public record LoginRequest(
        String username,
        String password
) {}

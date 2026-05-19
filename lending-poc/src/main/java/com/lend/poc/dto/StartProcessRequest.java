package com.lend.poc.dto;

public record StartProcessRequest(
    String customerId,
    String customerName,
    String email,
    String phone,
    Integer annualIncome,
    Integer creditScore,
    String employmentStatus,
    Integer loanAmount
) {}
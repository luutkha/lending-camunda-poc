package com.lend.poc.dto;

public record SubmissionRecordRequest(
        String processInstanceKey,
        String customerId,
        String customerName,
        Long requestedLoanAmount
) {}

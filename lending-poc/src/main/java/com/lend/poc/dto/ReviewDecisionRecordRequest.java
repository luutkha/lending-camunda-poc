package com.lend.poc.dto;

public record ReviewDecisionRecordRequest(
        String processInstanceKey,
        String decision,
        String comment
) {}

package com.lend.poc.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Component
public class FinalApprovalService {

    private static final Logger log = LoggerFactory.getLogger(FinalApprovalService.class);

    private final ApplicationLedgerService applicationLedgerService;

    public FinalApprovalService(ApplicationLedgerService applicationLedgerService) {
        this.applicationLedgerService = applicationLedgerService;
    }

    public Map<String, Object> handleFinalApproval(
            String processInstanceKey,
            String customerId,
            String customerName,
            Long loanAmount,
            String reviewDecision) {

        log.info("Processing final approval for customer: {} - {} (amount: {}, reviewDecision: {})",
                customerId, customerName, loanAmount, reviewDecision);

        String approvalReference = "MANUAL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String approvalDate = java.time.Instant.now().toString();

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("customerId", customerId);
        auditDetails.put("customerName", customerName);
        auditDetails.put("loanAmount", loanAmount);
        auditDetails.put("reviewDecision", reviewDecision);
        auditDetails.put("approvalReference", approvalReference);
        auditDetails.put("approvalDate", approvalDate);
        applicationLedgerService.recordFinalOutcome(
                processInstanceKey,
                "FINAL_APPROVAL_COMPLETED",
                "APPROVED",
                "APPROVED",
                "APPROVED",
                approvalReference,
                auditDetails
        );

        log.info("Final approval completed for customer: {} with ref: {}", customerId, approvalReference);

        return Map.of(
                "approvalReference", approvalReference,
                "approvalDate", approvalDate,
                "finalDecision", "APPROVED"
        );
    }
}

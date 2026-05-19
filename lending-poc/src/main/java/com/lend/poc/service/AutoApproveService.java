package com.lend.poc.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Component
public class AutoApproveService {

    private static final Logger log = LoggerFactory.getLogger(AutoApproveService.class);

    private final ApplicationLedgerService applicationLedgerService;

    public AutoApproveService(ApplicationLedgerService applicationLedgerService) {
        this.applicationLedgerService = applicationLedgerService;
    }

    public Map<String, Object> handleAutoApproveLoan(
            String processInstanceKey,
            String customerId,
            String customerName,
            Long loanAmount,
            String riskLevel) {

        log.info("Auto-approving loan for customer: {} - {} (amount: {}, risk: {})",
                customerId, customerName, loanAmount, riskLevel);

        // In production, would integrate with loan origination system
        String approvalReference = "AUTO-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String approvalDate = java.time.Instant.now().toString();

        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("customerId", customerId);
        auditDetails.put("customerName", customerName);
        auditDetails.put("loanAmount", loanAmount);
        auditDetails.put("riskLevel", riskLevel);
        auditDetails.put("approvalReference", approvalReference);
        auditDetails.put("approvalDate", approvalDate);
        applicationLedgerService.recordFinalOutcome(
                processInstanceKey,
                "AUTO_APPROVED",
                "AUTO_APPROVED",
                "AUTO_APPROVE",
                "APPROVED",
                approvalReference,
                auditDetails
        );

        log.info("Auto-approval completed for customer: {} with ref: {}", customerId, approvalReference);

        return Map.of(
                "approvalReference", approvalReference,
                "approvalDate", approvalDate,
                "finalDecision", "APPROVED"
        );
    }
}

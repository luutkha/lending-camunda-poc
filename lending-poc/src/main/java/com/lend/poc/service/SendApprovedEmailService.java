package com.lend.poc.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class SendApprovedEmailService {

    private static final Logger log = LoggerFactory.getLogger(SendApprovedEmailService.class);

    private final JavaMailSender mailSender;
    private final String fromAddress;
    private final ApplicationLedgerService applicationLedgerService;

    public SendApprovedEmailService(
            JavaMailSender mailSender,
            @Value("${app.mail.from-address:noreply@lending.local}") String fromAddress,
            ApplicationLedgerService applicationLedgerService) {
        this.mailSender = mailSender;
        this.fromAddress = fromAddress;
        this.applicationLedgerService = applicationLedgerService;
    }

    public Map<String, Object> handleSendApprovedEmail(
            String processInstanceKey,
            String email,
            String customerId,
            String customerName,
            Long loanAmount,
            String approvalReference,
            String approvalDate) {

        if (email == null || email.isBlank()) {
            log.warn("Skipping approval email because recipient address is missing for customer {}", customerId);
            recordApprovedEmailOutcome(processInstanceKey, customerId, customerName, loanAmount, approvalReference, approvalDate, "SKIPPED", null);
            return Map.of(
                    "approvedEmailStatus", "SKIPPED",
                    "approvedEmailReason", "Recipient email is missing"
            );
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromAddress);
        message.setTo(email);
        message.setSubject("Your loan has been approved");
        message.setText(buildMessageBody(customerName, customerId, loanAmount, approvalReference, approvalDate));

        log.info("Sending approval email to {} for customer {}", email, customerId);
        mailSender.send(message);
        log.info("Approval email sent to {} for customer {}", email, customerId);
        recordApprovedEmailOutcome(processInstanceKey, customerId, customerName, loanAmount, approvalReference, approvalDate, "SENT", email);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("approvedEmailStatus", "SENT");
        result.put("approvedEmailSentTo", email);
        result.put("approvedEmailSentAt", Instant.now().toString());
        return result;
    }

    private void recordApprovedEmailOutcome(
            String processInstanceKey,
            String customerId,
            String customerName,
            Long loanAmount,
            String approvalReference,
            String approvalDate,
            String emailStatus,
            String sentTo) {
        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("customerId", customerId);
        auditDetails.put("customerName", customerName);
        auditDetails.put("loanAmount", loanAmount);
        auditDetails.put("approvalReference", approvalReference);
        auditDetails.put("approvalDate", approvalDate);
        auditDetails.put("emailStatus", emailStatus);
        auditDetails.put("sentTo", sentTo);

        applicationLedgerService.recordFinalOutcome(
                processInstanceKey,
                "APPROVED_EMAIL_" + emailStatus,
                "APPROVED",
                null,
                "APPROVED",
                approvalReference,
                auditDetails
        );
    }

    private String buildMessageBody(
            String customerName,
            String customerId,
            Long loanAmount,
            String approvalReference,
            String approvalDate) {
        String displayName = customerName == null || customerName.isBlank() ? "Customer" : customerName;
        String amountText = loanAmount == null ? "N/A" : String.format("%,d", loanAmount);
        String referenceText = approvalReference == null || approvalReference.isBlank() ? "Pending" : approvalReference;
        String approvalDateText = approvalDate == null || approvalDate.isBlank() ? "Pending" : approvalDate;

        return """
                Hello %s,

                Your loan application has been approved.

                Customer ID: %s
                Loan Amount: %s
                Approval Reference: %s
                Approval Date: %s

                Thank you for choosing our lending service.
                """.formatted(
                displayName,
                customerId == null ? "N/A" : customerId,
                amountText,
                referenceText,
                approvalDateText
        );
    }
}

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
public class SendRejectEmailService {

    private static final Logger log = LoggerFactory.getLogger(SendRejectEmailService.class);

    private final JavaMailSender mailSender;
    private final String fromAddress;
    private final ApplicationLedgerService applicationLedgerService;

    public SendRejectEmailService(
            JavaMailSender mailSender,
            @Value("${app.mail.from-address:noreply@lending.local}") String fromAddress,
            ApplicationLedgerService applicationLedgerService) {
        this.mailSender = mailSender;
        this.fromAddress = fromAddress;
        this.applicationLedgerService = applicationLedgerService;
    }

    public Map<String, Object> handleSendRejectEmail(
            String processInstanceKey,
            String email,
            String customerId,
            String customerName,
            Long loanAmount,
            String recommendedAction,
            String reviewerComment) {

        if (email == null || email.isBlank()) {
            log.warn("Skipping rejection email because recipient address is missing for customer {}", customerId);
            recordRejectOutcome(processInstanceKey, customerId, customerName, loanAmount, recommendedAction, reviewerComment, "SKIPPED", null);
            return Map.of(
                    "rejectedEmailStatus", "SKIPPED",
                    "rejectedEmailReason", "Recipient email is missing"
            );
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromAddress);
        message.setTo(email);
        message.setSubject("Your loan application was not approved");
        message.setText(buildMessageBody(customerName, customerId, loanAmount, recommendedAction, reviewerComment));

        log.info("Sending rejection email to {} for customer {}", email, customerId);
        mailSender.send(message);
        log.info("Rejection email sent to {} for customer {}", email, customerId);
        recordRejectOutcome(processInstanceKey, customerId, customerName, loanAmount, recommendedAction, reviewerComment, "SENT", email);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("rejectedEmailStatus", "SENT");
        result.put("rejectedEmailSentTo", email);
        result.put("rejectedEmailSentAt", Instant.now().toString());
        result.put("finalDecision", "REJECTED");
        return result;
    }

    private void recordRejectOutcome(
            String processInstanceKey,
            String customerId,
            String customerName,
            Long loanAmount,
            String recommendedAction,
            String reviewerComment,
            String emailStatus,
            String sentTo) {
        Map<String, Object> auditDetails = new LinkedHashMap<>();
        auditDetails.put("customerId", customerId);
        auditDetails.put("customerName", customerName);
        auditDetails.put("loanAmount", loanAmount);
        auditDetails.put("recommendedAction", recommendedAction);
        auditDetails.put("reviewerComment", reviewerComment);
        auditDetails.put("emailStatus", emailStatus);
        auditDetails.put("sentTo", sentTo);

        applicationLedgerService.recordFinalOutcome(
                processInstanceKey,
                "REJECTION_EMAIL_" + emailStatus,
                "REJECTED",
                "REJECT",
                "REJECTED",
                null,
                auditDetails
        );
    }

    private String buildMessageBody(
            String customerName,
            String customerId,
            Long loanAmount,
            String recommendedAction,
            String reviewerComment) {
        String displayName = customerName == null || customerName.isBlank() ? "Customer" : customerName;
        String amountText = loanAmount == null ? "N/A" : String.format("%,d", loanAmount);
        String recommendationText = recommendedAction == null || recommendedAction.isBlank()
                ? "Your application did not meet the current approval criteria."
                : recommendedAction;
        String reviewerCommentText = reviewerComment == null || reviewerComment.isBlank()
                ? "No additional reviewer comment was provided."
                : reviewerComment;

        return """
                Hello %s,

                We are sorry to let you know that your loan application was not approved.

                Customer ID: %s
                Loan Amount: %s
                Recommendation: %s
                Reviewer Comment: %s

                You may submit a new application later if your situation changes.
                """.formatted(
                displayName,
                customerId == null ? "N/A" : customerId,
                amountText,
                recommendationText,
                reviewerCommentText
        );
    }
}

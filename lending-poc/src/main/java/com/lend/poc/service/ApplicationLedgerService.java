package com.lend.poc.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class ApplicationLedgerService {

    private final JdbcClient jdbcClient;
    private final ObjectMapper objectMapper;

    public ApplicationLedgerService(JdbcClient jdbcClient, ObjectMapper objectMapper) {
        this.jdbcClient = jdbcClient;
        this.objectMapper = objectMapper;
    }

    public void recordSubmission(SubmissionRecord submission) {
        jdbcClient.sql("""
                INSERT INTO loan_application_record (
                    process_instance_key,
                    customer_id,
                    customer_name,
                    applicant_user_id,
                    applicant_username,
                    applicant_display_name,
                    applicant_email,
                    requested_loan_amount,
                    current_status,
                    created_at,
                    updated_at
                ) VALUES (
                    :processInstanceKey,
                    :customerId,
                    :customerName,
                    :applicantUserId,
                    :applicantUsername,
                    :applicantDisplayName,
                    :applicantEmail,
                    :requestedLoanAmount,
                    :currentStatus,
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP
                )
                ON CONFLICT (process_instance_key) DO UPDATE SET
                    customer_id = EXCLUDED.customer_id,
                    customer_name = EXCLUDED.customer_name,
                    applicant_user_id = EXCLUDED.applicant_user_id,
                    applicant_username = EXCLUDED.applicant_username,
                    applicant_display_name = EXCLUDED.applicant_display_name,
                    applicant_email = EXCLUDED.applicant_email,
                    requested_loan_amount = EXCLUDED.requested_loan_amount,
                    current_status = EXCLUDED.current_status,
                    updated_at = CURRENT_TIMESTAMP
                """)
                .param("processInstanceKey", submission.processInstanceKey())
                .param("customerId", submission.customerId())
                .param("customerName", submission.customerName())
                .param("applicantUserId", submission.applicantUserId())
                .param("applicantUsername", submission.applicantUsername())
                .param("applicantDisplayName", submission.applicantDisplayName())
                .param("applicantEmail", submission.applicantEmail())
                .param("requestedLoanAmount", submission.requestedLoanAmount())
                .param("currentStatus", submission.currentStatus())
                .update();

        appendAudit(
                submission.processInstanceKey(),
                "APPLICATION_SUBMITTED",
                submission.currentStatus(),
                "USER",
                submission.applicantUserId(),
                submission.applicantDisplayName(),
                detailMap(
                        "customerId", submission.customerId(),
                        "loanAmount", submission.requestedLoanAmount()
                )
        );
    }

    public void recordCustomerCheck(
            String processInstanceKey,
            String customerId,
            String customerStatus,
            boolean blacklistFlag,
            int existingLoanCount,
            long outstandingExposure,
            String dbRiskTier,
            String dbCheckMessage) {
        String currentStatus = blacklistFlag
                ? "REJECT_RECOMMENDED"
                : "NOT_FOUND".equals(customerStatus) || outstandingExposure >= 60_000L
                    ? "MANUAL_REVIEW_RECOMMENDED"
                    : "CUSTOMER_CHECKED";

        jdbcClient.sql("""
                UPDATE loan_application_record
                   SET customer_status = :customerStatus,
                       blacklist_flag = :blacklistFlag,
                       existing_loan_count = :existingLoanCount,
                       outstanding_exposure = :outstandingExposure,
                       db_risk_tier = :dbRiskTier,
                       current_status = :currentStatus,
                       updated_at = CURRENT_TIMESTAMP
                 WHERE process_instance_key = :processInstanceKey
                """)
                .param("customerStatus", customerStatus)
                .param("blacklistFlag", blacklistFlag)
                .param("existingLoanCount", existingLoanCount)
                .param("outstandingExposure", outstandingExposure)
                .param("dbRiskTier", dbRiskTier)
                .param("currentStatus", currentStatus)
                .param("processInstanceKey", processInstanceKey)
                .update();

        appendAudit(
                processInstanceKey,
                "CUSTOMER_DB_CHECKED",
                currentStatus,
                "WORKER",
                "validate-customer",
                "Validate Customer Worker",
                detailMap(
                        "customerId", customerId,
                        "customerStatus", customerStatus,
                        "blacklistFlag", blacklistFlag,
                        "existingLoanCount", existingLoanCount,
                        "outstandingExposure", outstandingExposure,
                        "dbRiskTier", dbRiskTier,
                        "dbCheckMessage", dbCheckMessage
                )
        );
    }

    public void recordManualReviewDecision(
            String processInstanceKey,
            AuthService.SessionUser approver,
            String decision,
            String comment) {
        String currentStatus = "APPROVED".equalsIgnoreCase(decision)
                ? "MANUAL_APPROVED"
                : "MANUAL_REJECTED";

        jdbcClient.sql("""
                UPDATE loan_application_record
                   SET current_status = :currentStatus,
                       decision_result = :decisionResult,
                       updated_at = CURRENT_TIMESTAMP
                 WHERE process_instance_key = :processInstanceKey
                """)
                .param("currentStatus", currentStatus)
                .param("decisionResult", decision)
                .param("processInstanceKey", processInstanceKey)
                .update();

        appendAudit(
                processInstanceKey,
                "MANUAL_REVIEW_DECISION",
                currentStatus,
                "APPROVER",
                approver.userId(),
                approver.displayName(),
                detailMap(
                        "decision", decision,
                        "comment", comment == null ? "" : comment
                )
        );
    }

    public void recordFinalOutcome(
            String processInstanceKey,
            String eventType,
            String status,
            String decisionResult,
            String finalDecision,
            String approvalReference,
            Map<String, Object> details) {
        jdbcClient.sql("""
                UPDATE loan_application_record
                   SET current_status = :currentStatus,
                       decision_result = COALESCE(:decisionResult, decision_result),
                       final_decision = COALESCE(:finalDecision, final_decision),
                       approval_reference = COALESCE(:approvalReference, approval_reference),
                       updated_at = CURRENT_TIMESTAMP
                 WHERE process_instance_key = :processInstanceKey
                """)
                .param("currentStatus", status)
                .param("decisionResult", decisionResult)
                .param("finalDecision", finalDecision)
                .param("approvalReference", approvalReference)
                .param("processInstanceKey", processInstanceKey)
                .update();

        appendAudit(
                processInstanceKey,
                eventType,
                status,
                "WORKER",
                eventType,
                eventType,
                details
        );
    }

    private void appendAudit(
            String processInstanceKey,
            String eventType,
            String statusAfterEvent,
            String actorType,
            String actorId,
            String actorName,
            Map<String, Object> details) {
        jdbcClient.sql("""
                INSERT INTO loan_application_audit (
                    process_instance_key,
                    event_type,
                    status_after_event,
                    actor_type,
                    actor_id,
                    actor_name,
                    details_json,
                    created_at
                ) VALUES (
                    :processInstanceKey,
                    :eventType,
                    :statusAfterEvent,
                    :actorType,
                    :actorId,
                    :actorName,
                    :detailsJson,
                    CURRENT_TIMESTAMP
                )
                """)
                .param("processInstanceKey", processInstanceKey)
                .param("eventType", eventType)
                .param("statusAfterEvent", statusAfterEvent)
                .param("actorType", actorType)
                .param("actorId", actorId)
                .param("actorName", actorName)
                .param("detailsJson", toJson(details))
                .update();
    }

    private String toJson(Map<String, Object> details) {
        try {
            return objectMapper.writeValueAsString(new LinkedHashMap<>(details));
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to serialize audit details", ex);
        }
    }

    private Map<String, Object> detailMap(Object... entries) {
        Map<String, Object> details = new LinkedHashMap<>();
        for (int index = 0; index < entries.length; index += 2) {
            details.put(String.valueOf(entries[index]), entries[index + 1]);
        }
        return details;
    }

    public record SubmissionRecord(
            String processInstanceKey,
            String customerId,
            String customerName,
            String applicantUserId,
            String applicantUsername,
            String applicantDisplayName,
            String applicantEmail,
            Long requestedLoanAmount,
            String currentStatus
    ) {}
}

package com.lend.poc.service;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
public class CustomerCheckService {

    private static final long MANUAL_REVIEW_EXPOSURE_THRESHOLD = 60_000L;

    private final JdbcClient jdbcClient;

    public CustomerCheckService(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public CustomerCheckResult checkCustomer(String customerId) {
        if (customerId == null || customerId.isBlank()) {
            return CustomerCheckResult.notFound(
                    null,
                    "UNKNOWN",
                    "Customer ID is missing, so the application must be reviewed manually."
            );
        }

        Optional<CustomerRecord> customer = jdbcClient.sql("""
                SELECT cp.customer_id,
                       cp.customer_name,
                       cp.email,
                       cp.status,
                       cp.blacklist_flag,
                       cp.risk_tier,
                       cp.notes,
                       COALESCE(ce.existing_loan_count, 0) AS existing_loan_count,
                       COALESCE(ce.outstanding_exposure, 0) AS outstanding_exposure,
                       COALESCE(ce.exposure_limit, 100000) AS exposure_limit
                  FROM customer_profile cp
                  LEFT JOIN customer_exposure ce ON ce.customer_id = cp.customer_id
                 WHERE cp.customer_id = :customerId
                """)
                .param("customerId", customerId)
                .query((rs, rowNum) -> new CustomerRecord(
                        rs.getString("customer_id"),
                        rs.getString("customer_name"),
                        rs.getString("email"),
                        rs.getString("status"),
                        rs.getBoolean("blacklist_flag"),
                        rs.getString("risk_tier"),
                        rs.getString("notes"),
                        rs.getInt("existing_loan_count"),
                        rs.getLong("outstanding_exposure"),
                        rs.getLong("exposure_limit")
                ))
                .optional();

        if (customer.isEmpty()) {
            return CustomerCheckResult.notFound(
                    customerId,
                    "UNKNOWN",
                    "Customer record was not found in PostgreSQL. Route this application to manual review."
            );
        }

        CustomerRecord record = customer.get();
        if (record.blacklistFlag()) {
            return CustomerCheckResult.blacklisted(record, "Customer is blacklisted in the PostgreSQL customer registry.");
        }

        if (record.outstandingExposure() >= MANUAL_REVIEW_EXPOSURE_THRESHOLD
                || record.outstandingExposure() >= record.exposureLimit()) {
            return CustomerCheckResult.review(record, "Customer has elevated outstanding exposure and requires manual review.");
        }

        return CustomerCheckResult.accept(record, "Customer profile and exposure check passed against PostgreSQL data.");
    }

    public record CustomerCheckResult(
            String customerId,
            boolean customerFound,
            String customerStatus,
            boolean blacklistFlag,
            int existingLoanCount,
            long outstandingExposure,
            long exposureLimit,
            String dbRiskTier,
            String dbCheckMessage,
            String customerName,
            String customerEmail
    ) {
        static CustomerCheckResult notFound(String customerId, String dbRiskTier, String message) {
            return new CustomerCheckResult(
                    customerId,
                    false,
                    "NOT_FOUND",
                    false,
                    0,
                    0L,
                    0L,
                    dbRiskTier,
                    message,
                    null,
                    null
            );
        }

        static CustomerCheckResult blacklisted(CustomerRecord record, String message) {
            return new CustomerCheckResult(
                    record.customerId(),
                    true,
                    record.status(),
                    true,
                    record.existingLoanCount(),
                    record.outstandingExposure(),
                    record.exposureLimit(),
                    "HIGH",
                    message,
                    record.customerName(),
                    record.email()
            );
        }

        static CustomerCheckResult review(CustomerRecord record, String message) {
            return new CustomerCheckResult(
                    record.customerId(),
                    true,
                    record.status(),
                    false,
                    record.existingLoanCount(),
                    record.outstandingExposure(),
                    record.exposureLimit(),
                    "MEDIUM",
                    message,
                    record.customerName(),
                    record.email()
            );
        }

        static CustomerCheckResult accept(CustomerRecord record, String message) {
            return new CustomerCheckResult(
                    record.customerId(),
                    true,
                    record.status(),
                    false,
                    record.existingLoanCount(),
                    record.outstandingExposure(),
                    record.exposureLimit(),
                    record.riskTier(),
                    message,
                    record.customerName(),
                    record.email()
            );
        }
    }

    private record CustomerRecord(
            String customerId,
            String customerName,
            String email,
            String status,
            boolean blacklistFlag,
            String riskTier,
            String notes,
            int existingLoanCount,
            long outstandingExposure,
            long exposureLimit
    ) {}
}

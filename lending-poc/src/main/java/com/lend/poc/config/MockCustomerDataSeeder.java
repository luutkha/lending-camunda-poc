package com.lend.poc.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class MockCustomerDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(MockCustomerDataSeeder.class);

    private final JdbcClient jdbcClient;
    private final boolean enabled;

    public MockCustomerDataSeeder(
            JdbcClient jdbcClient,
            @Value("${app.seed.mock-customers.enabled:true}") boolean enabled) {
        this.jdbcClient = jdbcClient;
        this.enabled = enabled;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled) {
            log.info("Mock customer seed is disabled.");
            return;
        }

        upsertCustomerProfile("CUST-ALICE", "Alice Nguyen", "alice@example.com", "ACTIVE", false, "LOW",
                "Strong repayment history");
        upsertCustomerExposure("CUST-ALICE", 0, 5_000L, 120_000L);

        upsertCustomerProfile("CUST-BOB", "Bob Tran", "bob@example.com", "ACTIVE", false, "MEDIUM",
                "Existing debt requires manual exposure review");
        upsertCustomerExposure("CUST-BOB", 3, 95_000L, 100_000L);

        upsertCustomerProfile("CUST-BLOCKED", "Blocked Customer", "blocked@example.com", "BLOCKED", true, "HIGH",
                "Blacklisted in external compliance database");
        upsertCustomerExposure("CUST-BLOCKED", 1, 15_000L, 50_000L);

        upsertCustomerProfile("CUST-REVIEW", "Review Candidate", "review@example.com", "ACTIVE", false, "MEDIUM",
                "Known customer with elevated outstanding exposure");
        upsertCustomerExposure("CUST-REVIEW", 2, 70_000L, 75_000L);

        log.info("Mock customer data seeded into PostgreSQL.");
    }

    private void upsertCustomerProfile(
            String customerId,
            String customerName,
            String email,
            String status,
            boolean blacklistFlag,
            String riskTier,
            String notes) {
        jdbcClient.sql("""
                INSERT INTO customer_profile (
                    customer_id,
                    customer_name,
                    email,
                    status,
                    blacklist_flag,
                    risk_tier,
                    notes,
                    created_at,
                    updated_at
                ) VALUES (
                    :customerId,
                    :customerName,
                    :email,
                    :status,
                    :blacklistFlag,
                    :riskTier,
                    :notes,
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP
                )
                ON CONFLICT (customer_id) DO UPDATE SET
                    customer_name = EXCLUDED.customer_name,
                    email = EXCLUDED.email,
                    status = EXCLUDED.status,
                    blacklist_flag = EXCLUDED.blacklist_flag,
                    risk_tier = EXCLUDED.risk_tier,
                    notes = EXCLUDED.notes,
                    updated_at = CURRENT_TIMESTAMP
                """)
                .param("customerId", customerId)
                .param("customerName", customerName)
                .param("email", email)
                .param("status", status)
                .param("blacklistFlag", blacklistFlag)
                .param("riskTier", riskTier)
                .param("notes", notes)
                .update();
    }

    private void upsertCustomerExposure(
            String customerId,
            int existingLoanCount,
            long outstandingExposure,
            long exposureLimit) {
        jdbcClient.sql("""
                INSERT INTO customer_exposure (
                    customer_id,
                    existing_loan_count,
                    outstanding_exposure,
                    exposure_limit,
                    updated_at
                ) VALUES (
                    :customerId,
                    :existingLoanCount,
                    :outstandingExposure,
                    :exposureLimit,
                    CURRENT_TIMESTAMP
                )
                ON CONFLICT (customer_id) DO UPDATE SET
                    existing_loan_count = EXCLUDED.existing_loan_count,
                    outstanding_exposure = EXCLUDED.outstanding_exposure,
                    exposure_limit = EXCLUDED.exposure_limit,
                    updated_at = CURRENT_TIMESTAMP
                """)
                .param("customerId", customerId)
                .param("existingLoanCount", existingLoanCount)
                .param("outstandingExposure", outstandingExposure)
                .param("exposureLimit", exposureLimit)
                .update();
    }
}

package com.lend.poc.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ValidateCustomerServiceTests {

    @Mock
    private CustomerCheckService customerCheckService;

    @Mock
    private ApplicationLedgerService applicationLedgerService;

    private ValidateCustomerService validateCustomerService;

    @BeforeEach
    void setUp() {
        validateCustomerService = new ValidateCustomerService(customerCheckService, applicationLedgerService);
    }

    @Test
    void shouldReturnDatabaseSignalsForCleanCustomer() {
        when(customerCheckService.checkCustomer("CUST-ALICE")).thenReturn(
                new CustomerCheckService.CustomerCheckResult(
                        "CUST-ALICE",
                        true,
                        "ACTIVE",
                        false,
                        0,
                        5_000L,
                        120_000L,
                        "LOW",
                        "Customer profile and exposure check passed against PostgreSQL data.",
                        "Alice Nguyen",
                        "alice@example.com"
                )
        );

        Map<String, Object> result = validateCustomerService.handleValidateCustomer(
                "2251799813685262",
                "CUST-ALICE",
                "Alice Nguyen",
                720,
                75_000L,
                "EMPLOYED",
                50_000L
        );

        assertThat(result)
                .containsEntry("customerValid", true)
                .containsEntry("customerFound", true)
                .containsEntry("customerStatus", "ACTIVE")
                .containsEntry("blacklistFlag", false)
                .containsEntry("existingLoanCount", 0)
                .containsEntry("outstandingExposure", 5_000L)
                .containsEntry("dbRiskTier", "LOW");
        assertThat(result).doesNotContainKeys("decisionResult", "recommendedAction");
    }

    @Test
    void shouldRejectBlacklistedCustomer() {
        when(customerCheckService.checkCustomer("CUST-BLOCKED")).thenReturn(
                new CustomerCheckService.CustomerCheckResult(
                        "CUST-BLOCKED",
                        true,
                        "BLOCKED",
                        true,
                        1,
                        15_000L,
                        50_000L,
                        "HIGH",
                        "Customer is blacklisted in the PostgreSQL customer registry.",
                        "Blocked Customer",
                        "blocked@example.com"
                )
        );

        Map<String, Object> result = validateCustomerService.handleValidateCustomer(
                "2251799813685263",
                "CUST-BLOCKED",
                "Blocked Customer",
                690,
                70_000L,
                "EMPLOYED",
                20_000L
        );

        assertThat(result)
                .containsEntry("decisionResult", "REJECT")
                .containsEntry("riskLevel", "HIGH");
        assertThat(String.valueOf(result.get("recommendedAction"))).contains("blacklisted");
    }

    @Test
    void shouldRouteHighExposureCustomerToManualReview() {
        when(customerCheckService.checkCustomer("CUST-BOB")).thenReturn(
                new CustomerCheckService.CustomerCheckResult(
                        "CUST-BOB",
                        true,
                        "ACTIVE",
                        false,
                        3,
                        95_000L,
                        100_000L,
                        "MEDIUM",
                        "Customer has elevated outstanding exposure and requires manual review.",
                        "Bob Tran",
                        "bob@example.com"
                )
        );

        Map<String, Object> result = validateCustomerService.handleValidateCustomer(
                "2251799813685264",
                "CUST-BOB",
                "Bob Tran",
                710,
                90_000L,
                "SELF_EMPLOYED",
                45_000L
        );

        assertThat(result)
                .containsEntry("decisionResult", "REVIEW")
                .containsEntry("riskLevel", "MEDIUM")
                .containsEntry("outstandingExposure", 95_000L);
    }

    @Test
    void shouldRouteUnknownCustomerToManualReviewAndPersistAudit() {
        when(customerCheckService.checkCustomer("CUST-MISSING")).thenReturn(
                new CustomerCheckService.CustomerCheckResult(
                        "CUST-MISSING",
                        false,
                        "NOT_FOUND",
                        false,
                        0,
                        0L,
                        0L,
                        "UNKNOWN",
                        "Customer record was not found in PostgreSQL. Route this application to manual review.",
                        null,
                        null
                )
        );

        Map<String, Object> result = validateCustomerService.handleValidateCustomer(
                "2251799813685265",
                "CUST-MISSING",
                "Missing Customer",
                650,
                55_000L,
                "EMPLOYED",
                18_000L
        );

        assertThat(result)
                .containsEntry("customerFound", false)
                .containsEntry("decisionResult", "REVIEW")
                .containsEntry("riskLevel", "MEDIUM");

        verify(applicationLedgerService).recordCustomerCheck(
                anyString(),
                anyString(),
                anyString(),
                anyBoolean(),
                anyInt(),
                anyLong(),
                anyString(),
                anyString()
        );
    }
}

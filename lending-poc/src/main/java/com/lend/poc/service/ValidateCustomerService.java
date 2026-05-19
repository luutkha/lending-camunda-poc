package com.lend.poc.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class ValidateCustomerService {

    private static final Logger log = LoggerFactory.getLogger(ValidateCustomerService.class);

    private final CustomerCheckService customerCheckService;
    private final ApplicationLedgerService applicationLedgerService;

    public ValidateCustomerService(
            CustomerCheckService customerCheckService,
            ApplicationLedgerService applicationLedgerService) {
        this.customerCheckService = customerCheckService;
        this.applicationLedgerService = applicationLedgerService;
    }

    public Map<String, Object> handleValidateCustomer(
            String processInstanceKey,
            String customerId,
            String customerName,
            Integer creditScore,
            Long annualIncome,
            String employmentStatus,
            Long loanAmount) {

        log.info("Validating customer: {} - {} (creditScore: {}, income: {}, employment: {}, loan: {})",
                customerId, customerName, creditScore, annualIncome, employmentStatus, loanAmount);

        boolean isValid = true;
        String validationMessage = "Customer validated successfully";

        if (customerId == null || customerId.isBlank()) {
            isValid = false;
            validationMessage = "Customer ID is required";
        } else if (creditScore == null || creditScore < 300 || creditScore > 850) {
            isValid = false;
            validationMessage = "Credit score must be between 300 and 850";
        } else if (annualIncome == null || annualIncome < 0) {
            isValid = false;
            validationMessage = "Annual income must be positive";
        } else if (loanAmount == null || loanAmount < 1000) {
            isValid = false;
            validationMessage = "Loan amount must be at least 1000";
        }

        CustomerCheckService.CustomerCheckResult dbCheck = customerCheckService.checkCustomer(customerId);
        applicationLedgerService.recordCustomerCheck(
                processInstanceKey,
                dbCheck.customerId(),
                dbCheck.customerStatus(),
                dbCheck.blacklistFlag(),
                dbCheck.existingLoanCount(),
                dbCheck.outstandingExposure(),
                dbCheck.dbRiskTier(),
                dbCheck.dbCheckMessage()
        );

        String decisionResult = null;
        String riskLevel = null;
        String recommendedAction = null;

        if (dbCheck.blacklistFlag()) {
            decisionResult = "REJECT";
            riskLevel = "HIGH";
            recommendedAction = "Rejected from PostgreSQL customer check: blacklisted customer.";
        } else if (!dbCheck.customerFound()) {
            decisionResult = "REVIEW";
            riskLevel = "MEDIUM";
            recommendedAction = "Manual review required because the customer was not found in PostgreSQL.";
        } else if (dbCheck.outstandingExposure() >= 60_000L) {
            decisionResult = "REVIEW";
            riskLevel = "MEDIUM";
            recommendedAction = "Manual review required because the customer's existing exposure is high.";
        }

        log.info("Validation result: {} - {}", isValid, validationMessage);

        Map<String, Object> variables = new LinkedHashMap<>();
        variables.put("customerValid", isValid);
        variables.put("validationMessage", validationMessage);
        variables.put("customerFound", dbCheck.customerFound());
        variables.put("customerStatus", dbCheck.customerStatus());
        variables.put("blacklistFlag", dbCheck.blacklistFlag());
        variables.put("existingLoanCount", dbCheck.existingLoanCount());
        variables.put("outstandingExposure", dbCheck.outstandingExposure());
        variables.put("exposureLimit", dbCheck.exposureLimit());
        variables.put("dbRiskTier", dbCheck.dbRiskTier());
        variables.put("dbCheckMessage", dbCheck.dbCheckMessage());
        if (decisionResult != null) {
            variables.put("decisionResult", decisionResult);
        }
        if (riskLevel != null) {
            variables.put("riskLevel", riskLevel);
        }
        if (recommendedAction != null) {
            variables.put("recommendedAction", recommendedAction);
        }
        return variables;
    }
}

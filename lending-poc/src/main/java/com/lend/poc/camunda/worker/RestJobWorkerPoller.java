package com.lend.poc.camunda.worker;

import com.fasterxml.jackson.databind.JsonNode;
import com.lend.poc.service.AutoApproveService;
import com.lend.poc.service.CamundaPlatformService;
import com.lend.poc.service.FinalApprovalService;
import com.lend.poc.service.SendApprovedEmailService;
import com.lend.poc.service.SendRejectEmailService;
import com.lend.poc.service.ValidateCustomerService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

@Component
public class RestJobWorkerPoller {

    private static final Logger log = LoggerFactory.getLogger(RestJobWorkerPoller.class);

    private final CamundaPlatformService camundaPlatformService;
    private final ValidateCustomerService validateCustomerService;
    private final AutoApproveService autoApproveService;
    private final FinalApprovalService finalApprovalService;
    private final SendApprovedEmailService sendApprovedEmailService;
    private final SendRejectEmailService sendRejectEmailService;

    public RestJobWorkerPoller(
            CamundaPlatformService camundaPlatformService,
            ValidateCustomerService validateCustomerService,
            AutoApproveService autoApproveService,
            FinalApprovalService finalApprovalService,
            SendApprovedEmailService sendApprovedEmailService,
            SendRejectEmailService sendRejectEmailService) {
        this.camundaPlatformService = camundaPlatformService;
        this.validateCustomerService = validateCustomerService;
        this.autoApproveService = autoApproveService;
        this.finalApprovalService = finalApprovalService;
        this.sendApprovedEmailService = sendApprovedEmailService;
        this.sendRejectEmailService = sendRejectEmailService;
    }

    @Scheduled(fixedDelayString = "${app.worker.poll-interval-ms:500}")
    public void pollValidateCustomerJobs() {
        pollAndComplete("validate-customer", this::handleValidateCustomer);
    }

    @Scheduled(fixedDelayString = "${app.worker.poll-interval-ms:500}")
    public void pollAutoApproveJobs() {
        pollAndComplete("auto-approve-loan", this::handleAutoApproveLoan);
    }

    @Scheduled(fixedDelayString = "${app.worker.poll-interval-ms:500}")
    public void pollFinalApprovalJobs() {
        pollAndComplete("final-approval", this::handleFinalApproval);
    }

    @Scheduled(fixedDelayString = "${app.worker.poll-interval-ms:500}")
    public void pollSendApprovedEmailJobs() {
        pollAndComplete("send_approved_email", this::handleSendApprovedEmail);
    }

    @Scheduled(fixedDelayString = "${app.worker.poll-interval-ms:500}")
    public void pollSendRejectEmailJobs() {
        pollAndComplete("send_reject_email", this::handleSendRejectEmail);
    }

    private void pollAndComplete(String jobType, JobHandler handler) {
        try {
            List<JsonNode> jobs = camundaPlatformService.activateJobs(jobType, 5);
            for (JsonNode job : jobs) {
                Map<String, Object> variables = camundaPlatformService.unwrapJobVariables(job.path("variables"));
                String processInstanceKey = job.path("processInstanceKey").asText();
                Map<String, Object> result = handler.handle(processInstanceKey, variables);
                long jobKey = job.path("jobKey").asLong();
                camundaPlatformService.completeJob(jobKey, result);
            }
        } catch (Exception ex) {
            log.warn("Failed while polling '{}' jobs: {}", jobType, ex.getMessage());
        }
    }

    private Map<String, Object> handleValidateCustomer(String processInstanceKey, Map<String, Object> variables) {
        return validateCustomerService.handleValidateCustomer(
                processInstanceKey,
                asString(variables.get("customerId")),
                asString(variables.get("customerName")),
                asInteger(variables.get("creditScore")),
                asLong(variables.get("annualIncome")),
                asString(variables.get("employmentStatus")),
                asLong(variables.get("loanAmount"))
        );
    }

    private Map<String, Object> handleAutoApproveLoan(String processInstanceKey, Map<String, Object> variables) {
        return autoApproveService.handleAutoApproveLoan(
                processInstanceKey,
                asString(variables.get("customerId")),
                asString(variables.get("customerName")),
                asLong(variables.get("loanAmount")),
                asString(variables.get("riskLevel"))
        );
    }

    private Map<String, Object> handleFinalApproval(String processInstanceKey, Map<String, Object> variables) {
        return finalApprovalService.handleFinalApproval(
                processInstanceKey,
                asString(variables.get("customerId")),
                asString(variables.get("customerName")),
                asLong(variables.get("loanAmount")),
                asString(variables.get("reviewDecision"))
        );
    }

    private Map<String, Object> handleSendApprovedEmail(String processInstanceKey, Map<String, Object> variables) {
        return sendApprovedEmailService.handleSendApprovedEmail(
                processInstanceKey,
                asString(variables.get("email")),
                asString(variables.get("customerId")),
                asString(variables.get("customerName")),
                asLong(variables.get("loanAmount")),
                asString(variables.get("approvalReference")),
                asString(variables.get("approvalDate"))
        );
    }

    private Map<String, Object> handleSendRejectEmail(String processInstanceKey, Map<String, Object> variables) {
        return sendRejectEmailService.handleSendRejectEmail(
                processInstanceKey,
                asString(variables.get("email")),
                asString(variables.get("customerId")),
                asString(variables.get("customerName")),
                asLong(variables.get("loanAmount")),
                asString(variables.get("recommendedAction")),
                asString(variables.get("reviewerComment"))
        );
    }

    private String asString(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    private Integer asInteger(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number number) {
            return number.intValue();
        }
        return Integer.parseInt(String.valueOf(value));
    }

    private Long asLong(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number number) {
            return number.longValue();
        }
        return Long.parseLong(String.valueOf(value));
    }

    @FunctionalInterface
    private interface JobHandler {
        Map<String, Object> handle(String processInstanceKey, Map<String, Object> variables);
    }
}

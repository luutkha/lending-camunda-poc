package com.lend.poc.controller;

import com.lend.poc.dto.ReviewDecisionRecordRequest;
import com.lend.poc.dto.SubmissionRecordRequest;
import com.lend.poc.service.ApplicationLedgerService;
import com.lend.poc.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/ledger")
@CrossOrigin(origins = "*")
public class ApplicationLedgerController {

    private final ApplicationLedgerService applicationLedgerService;
    private final AuthService authService;

    public ApplicationLedgerController(
            ApplicationLedgerService applicationLedgerService,
            AuthService authService) {
        this.applicationLedgerService = applicationLedgerService;
        this.authService = authService;
    }

    @PostMapping("/submission")
    public Map<String, Object> recordSubmission(
            @RequestBody SubmissionRecordRequest request,
            HttpServletRequest httpRequest) {
        AuthService.SessionUser user = authService.requireRole(httpRequest, "USER");
        applicationLedgerService.recordSubmission(new ApplicationLedgerService.SubmissionRecord(
                request.processInstanceKey(),
                request.customerId(),
                request.customerName(),
                user.userId(),
                user.username(),
                user.displayName(),
                user.email(),
                request.requestedLoanAmount(),
                "SUBMITTED"
        ));
        return Map.of("success", true);
    }

    @PostMapping("/review-decision")
    public Map<String, Object> recordReviewDecision(
            @RequestBody ReviewDecisionRecordRequest request,
            HttpServletRequest httpRequest) {
        AuthService.SessionUser approver = authService.requireRole(httpRequest, "APPROVER");
        applicationLedgerService.recordManualReviewDecision(
                request.processInstanceKey(),
                approver,
                request.decision(),
                request.comment()
        );
        return Map.of("success", true);
    }
}

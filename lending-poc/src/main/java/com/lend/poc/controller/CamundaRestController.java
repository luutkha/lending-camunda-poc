package com.lend.poc.controller;

import com.lend.poc.service.AuthService;
import com.lend.poc.service.CamundaPlatformService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class CamundaRestController {

    private final CamundaPlatformService camundaPlatformService;
    private final AuthService authService;

    public CamundaRestController(
            CamundaPlatformService camundaPlatformService,
            AuthService authService) {
        this.camundaPlatformService = camundaPlatformService;
        this.authService = authService;
    }

    @GetMapping("/processes")
    public Map<String, Object> getProcesses(HttpServletRequest httpRequest) throws IOException {
        authService.requireRole(httpRequest, "APPROVER");
        return camundaPlatformService.getTopology();
    }

    @PostMapping("/deploy")
    public Map<String, Object> deployProcess(HttpServletRequest httpRequest) throws IOException {
        authService.requireRole(httpRequest, "APPROVER");
        return camundaPlatformService.deployResources();
    }
}

package com.lend.poc.controller;

import com.lend.poc.dto.AuthResponse;
import com.lend.poc.dto.LoginRequest;
import com.lend.poc.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@RequestBody LoginRequest request) {
        AuthService.SessionUser user = authService.login(request.username(), request.password());
        String sessionId = authService.createSession(user);

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, authService.buildSessionCookie(sessionId).toString())
                .body(toAuthResponse(user));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        authService.logout(request);
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, authService.clearSessionCookie().toString())
                .build();
    }

    @GetMapping("/me")
    public AuthResponse me(HttpServletRequest request) {
        return toAuthResponse(authService.requireAuthenticated(request));
    }

    private AuthResponse toAuthResponse(AuthService.SessionUser user) {
        return new AuthResponse(
                user.userId(),
                user.username(),
                user.displayName(),
                user.email(),
                user.customerId(),
                user.role()
        );
    }
}

package com.lend.poc.service;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AuthService {

    public static final String SESSION_COOKIE = "LENDING_SESSION";

    private final Map<String, UserAccount> usersByUsername = Map.of(
            "alice", new UserAccount(
                    "user-alice",
                    "alice",
                    "alice123",
                    "Alice Nguyen",
                    "alice@example.com",
                    "CUST-ALICE",
                    "USER"
            ),
            "bob", new UserAccount(
                    "user-bob",
                    "bob",
                    "bob123",
                    "Bob Tran",
                    "bob@example.com",
                    "CUST-BOB",
                    "USER"
            ),
            "approver", new UserAccount(
                    "approver-1",
                    "approver",
                    "approver123",
                    "Loan Approver",
                    "approver@example.com",
                    "APR-001",
                    "APPROVER"
            )
    );

    private final Map<String, SessionUser> sessions = new ConcurrentHashMap<>();

    public SessionUser login(String username, String password) {
        UserAccount account = usersByUsername.get(username);
        if (account == null || !account.password().equals(password)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        }
        return account.toSessionUser();
    }

    public String createSession(SessionUser user) {
        String sessionId = UUID.randomUUID().toString();
        sessions.put(sessionId, user);
        return sessionId;
    }

    public void logout(HttpServletRequest request) {
        String sessionId = extractSessionId(request);
        if (sessionId != null) {
            sessions.remove(sessionId);
        }
    }

    public SessionUser requireAuthenticated(HttpServletRequest request) {
        SessionUser user = getCurrentUser(request);
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return user;
    }

    public SessionUser requireRole(HttpServletRequest request, String role) {
        SessionUser user = requireAuthenticated(request);
        if (!role.equals(user.role())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this resource");
        }
        return user;
    }

    public SessionUser getCurrentUser(HttpServletRequest request) {
        String sessionId = extractSessionId(request);
        return sessionId == null ? null : sessions.get(sessionId);
    }

    public boolean isApprover(SessionUser user) {
        return user != null && "APPROVER".equals(user.role());
    }

    public ResponseCookie buildSessionCookie(String sessionId) {
        return ResponseCookie.from(SESSION_COOKIE, sessionId)
                .httpOnly(true)
                .sameSite("Lax")
                .path("/")
                .maxAge(Duration.ofHours(12))
                .build();
    }

    public ResponseCookie clearSessionCookie() {
        return ResponseCookie.from(SESSION_COOKIE, "")
                .httpOnly(true)
                .sameSite("Lax")
                .path("/")
                .maxAge(Duration.ZERO)
                .build();
    }

    private String extractSessionId(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }

        for (Cookie cookie : cookies) {
            if (SESSION_COOKIE.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }

        return null;
    }

    public record SessionUser(
            String userId,
            String username,
            String displayName,
            String email,
            String customerId,
            String role
    ) {}

    private record UserAccount(
            String userId,
            String username,
            String password,
            String displayName,
            String email,
            String customerId,
            String role
    ) {
        SessionUser toSessionUser() {
            return new SessionUser(userId, username, displayName, email, customerId, role);
        }
    }
}

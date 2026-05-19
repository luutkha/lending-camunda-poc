package com.lend.poc.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

@Service
public class KeycloakAuthService {

    private static final Logger log = LoggerFactory.getLogger(KeycloakAuthService.class);

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String keycloakBaseUrl;
    private final String realm;
    private final String clientId;
    private final String clientSecret;
    private final String adminUsername;
    private final String adminPassword;

    public KeycloakAuthService(
            ObjectMapper objectMapper,
            @Value("${app.keycloak.base-url:http://127.0.0.1:18080/auth}") String keycloakBaseUrl,
            @Value("${app.keycloak.realm:camunda-platform}") String realm,
            @Value("${app.keycloak.client-id:lending-app}") String clientId,
            @Value("${app.keycloak.client-secret:lending-app-secret}") String clientSecret,
            @Value("${app.keycloak.admin.username:admin}") String adminUsername,
            @Value("${app.keycloak.admin.password:admin}") String adminPassword) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.keycloakBaseUrl = trimTrailingSlash(keycloakBaseUrl);
        this.realm = realm;
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.adminUsername = adminUsername;
        this.adminPassword = adminPassword;
    }

    public void authenticateUserPassword(String username, String password) {
        HttpRequest request = formPost(
                tokenEndpoint(realm),
                Map.of(
                        "grant_type", "password",
                        "client_id", clientId,
                        "client_secret", clientSecret,
                        "username", username,
                        "password", password
                ),
                null
        );

        HttpResponse<String> response = send(request);
        if (response.statusCode() >= 200 && response.statusCode() < 300) {
            return;
        }

        String keycloakError = extractErrorDescription(response.body());
        if (response.statusCode() == 400 || response.statusCode() == 401) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    keycloakError == null ? "Invalid username or password" : keycloakError);
        }

        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                keycloakError == null ? "Keycloak authentication failed" : keycloakError);
    }

    public void bootstrapRealmForLending() {
        String adminToken = obtainAdminAccessToken();
        ensureLendingClient(adminToken);
        ensureUser(adminToken, new DemoKeycloakUser("alice", "alice123", "alice@example.com", "Alice", "Nguyen"));
        ensureUser(adminToken, new DemoKeycloakUser("bob", "bob123", "bob@example.com", "Bob", "Tran"));
        ensureUser(adminToken, new DemoKeycloakUser("approver", "approver123", "approver@example.com", "Loan", "Approver"));
        log.info("Keycloak lending client and demo users are ready.");
    }

    private String obtainAdminAccessToken() {
        HttpRequest request = formPost(
                tokenEndpoint("master"),
                Map.of(
                        "grant_type", "password",
                        "client_id", "admin-cli",
                        "username", adminUsername,
                        "password", adminPassword
                ),
                null
        );

        HttpResponse<String> response = send(request);
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException("Failed to obtain Keycloak admin token: " + response.body());
        }

        return readJson(response.body()).path("access_token").asText();
    }

    private void ensureLendingClient(String adminToken) {
        JsonNode clients = readJson(send(adminRequest(
                "GET",
                adminApi("/admin/realms/" + realm + "/clients?clientId=" + encode(clientId)),
                adminToken,
                null
        )).body());

        if (clients.isArray() && !clients.isEmpty()) {
            return;
        }

        Map<String, Object> clientPayload = new LinkedHashMap<>();
        clientPayload.put("clientId", clientId);
        clientPayload.put("name", "Lending App");
        clientPayload.put("enabled", true);
        clientPayload.put("protocol", "openid-connect");
        clientPayload.put("publicClient", false);
        clientPayload.put("secret", clientSecret);
        clientPayload.put("directAccessGrantsEnabled", true);
        clientPayload.put("standardFlowEnabled", false);
        clientPayload.put("implicitFlowEnabled", false);
        clientPayload.put("serviceAccountsEnabled", false);

        HttpResponse<String> response = send(adminRequest(
                "POST",
                adminApi("/admin/realms/" + realm + "/clients"),
                adminToken,
                writeJson(clientPayload)
        ));

        if (response.statusCode() != 201 && response.statusCode() != 204) {
            throw new IllegalStateException("Failed to create Keycloak client '" + clientId + "': " + response.body());
        }
    }

    private void ensureUser(String adminToken, DemoKeycloakUser user) {
        JsonNode users = readJson(send(adminRequest(
                "GET",
                adminApi("/admin/realms/" + realm + "/users?exact=true&username=" + encode(user.username())),
                adminToken,
                null
        )).body());

        if (users.isArray() && !users.isEmpty()) {
            String userId = users.get(0).path("id").asText();
            updateUser(adminToken, userId, user);
            resetPassword(adminToken, userId, user.password());
            return;
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("username", user.username());
        payload.put("email", user.email());
        payload.put("firstName", user.firstName());
        payload.put("lastName", user.lastName());
        payload.put("enabled", true);
        payload.put("emailVerified", true);
        payload.put("credentials", new Object[]{
                Map.of(
                        "type", "password",
                        "value", user.password(),
                        "temporary", false
                )
        });

        HttpResponse<String> response = send(adminRequest(
                "POST",
                adminApi("/admin/realms/" + realm + "/users"),
                adminToken,
                writeJson(payload)
        ));

        if (response.statusCode() != 201 && response.statusCode() != 204) {
            throw new IllegalStateException("Failed to create Keycloak user '" + user.username() + "': " + response.body());
        }
    }

    private void updateUser(String adminToken, String userId, DemoKeycloakUser user) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("username", user.username());
        payload.put("email", user.email());
        payload.put("firstName", user.firstName());
        payload.put("lastName", user.lastName());
        payload.put("enabled", true);
        payload.put("emailVerified", true);

        HttpResponse<String> response = send(adminRequest(
                "PUT",
                adminApi("/admin/realms/" + realm + "/users/" + userId),
                adminToken,
                writeJson(payload)
        ));

        if (response.statusCode() != 204) {
            throw new IllegalStateException("Failed to update Keycloak user '" + user.username() + "': " + response.body());
        }
    }

    private void resetPassword(String adminToken, String userId, String password) {
        HttpResponse<String> response = send(adminRequest(
                "PUT",
                adminApi("/admin/realms/" + realm + "/users/" + userId + "/reset-password"),
                adminToken,
                writeJson(Map.of(
                        "type", "password",
                        "value", password,
                        "temporary", false
                ))
        ));

        if (response.statusCode() != 204) {
            throw new IllegalStateException("Failed to reset Keycloak password for userId '" + userId + "': " + response.body());
        }
    }

    private HttpRequest adminRequest(String method, URI uri, String adminToken, String body) {
        HttpRequest.Builder builder = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(20))
                .header("Authorization", "Bearer " + adminToken)
                .header("Accept", "application/json");

        if (body != null) {
            builder.header("Content-Type", "application/json");
        }

        return builder.method(method, body == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(body))
                .build();
    }

    private HttpRequest formPost(URI uri, Map<String, String> formValues, String bearerToken) {
        String body = formValues.entrySet().stream()
                .map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue()))
                .reduce((left, right) -> left + "&" + right)
                .orElse("");

        HttpRequest.Builder builder = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(20))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body));

        if (bearerToken != null && !bearerToken.isBlank()) {
            builder.header("Authorization", "Bearer " + bearerToken);
        }

        return builder.build();
    }

    private HttpResponse<String> send(HttpRequest request) {
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Failed to call Keycloak", ex);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to call Keycloak", ex);
        }
    }

    private JsonNode readJson(String json) {
        try {
            return objectMapper.readTree(Objects.requireNonNullElse(json, "{}"));
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to parse Keycloak response", ex);
        }
    }

    private String writeJson(Object payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to serialize Keycloak request payload", ex);
        }
    }

    private String extractErrorDescription(String body) {
        JsonNode json = readJson(body);
        if (json.hasNonNull("error_description")) {
            return json.path("error_description").asText();
        }
        if (json.hasNonNull("error")) {
            return json.path("error").asText();
        }
        return null;
    }

    private URI tokenEndpoint(String targetRealm) {
        return URI.create(keycloakBaseUrl + "/realms/" + targetRealm + "/protocol/openid-connect/token");
    }

    private URI adminApi(String path) {
        return URI.create(keycloakBaseUrl + path);
    }

    private String trimTrailingSlash(String value) {
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private record DemoKeycloakUser(
            String username,
            String password,
            String email,
            String firstName,
            String lastName
    ) {}
}

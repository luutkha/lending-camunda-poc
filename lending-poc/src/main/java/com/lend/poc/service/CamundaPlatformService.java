package com.lend.poc.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lend.poc.dto.CompleteTaskRequest;
import com.lend.poc.dto.StartProcessRequest;
import com.lend.poc.dto.TaskResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class CamundaPlatformService {

    private static final Logger log = LoggerFactory.getLogger(CamundaPlatformService.class);
    private static final String APPROVER_CANDIDATE_GROUP = "approver";
    private static final Set<String> SUPPORTED_FORM_KEYS = Set.of("loan-review-manual");
    private static final List<String> TASK_VARIABLES = List.of(
            "customerId",
            "customerName",
            "email",
            "phone",
            "annualIncome",
            "creditScore",
            "employmentStatus",
            "loanAmount",
            "riskLevel",
            "recommendedAction",
            "decisionResult",
            "reviewDecision",
            "reviewerComment",
            "finalDecision",
            "approvalReference",
            "approvalDate"
    );

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;
    private final String operateAddress;
    private final String tasklistAddress;
    private final String zeebeAddress;
    private final String keycloakBaseUrl;
    private final String keycloakRealm;
    private final String camundaClientId;
    private final String camundaClientSecret;
    private final Map<String, PendingProcess> pendingProcesses = new ConcurrentHashMap<>();

    private volatile String cachedToken;
    private volatile long tokenExpiry;

    public CamundaPlatformService(
            RestTemplate restTemplate,
            ObjectMapper objectMapper,
            @Value("${camunda.client.rest-address}") String operateAddress,
            @Value("${camunda.client.tasklist-address}") String tasklistAddress,
            @Value("${camunda.client.zeebe-address}") String zeebeAddress,
            @Value("${app.keycloak.base-url:http://127.0.0.1:18080/auth}") String keycloakBaseUrl,
            @Value("${app.keycloak.realm:camunda-platform}") String keycloakRealm,
            @Value("${app.camunda.client-id:zeebe}") String camundaClientId,
            @Value("${app.camunda.client-secret:zecret}") String camundaClientSecret) {
        this.restTemplate = restTemplate;
        this.objectMapper = objectMapper;
        this.operateAddress = operateAddress;
        this.tasklistAddress = tasklistAddress;
        this.zeebeAddress = zeebeAddress;
        this.keycloakBaseUrl = trimTrailingSlash(keycloakBaseUrl);
        this.keycloakRealm = keycloakRealm;
        this.camundaClientId = camundaClientId;
        this.camundaClientSecret = camundaClientSecret;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void deployOnStartup() {
        try {
            Map<String, Object> deployment = deployResources();
            log.info("Camunda resources deployed: {}", deployment.get("deploymentKey"));
        } catch (Exception ex) {
            log.warn("Failed to deploy Camunda resources on startup: {}", ex.getMessage());
        }
    }

    public String startProcess(StartProcessRequest request, AuthService.SessionUser user) {
        Map<String, Object> variables = new LinkedHashMap<>();
        variables.put("customerId", request.customerId());
        variables.put("customerName", request.customerName());
        variables.put("email", request.email());
        variables.put("phone", request.phone());
        variables.put("annualIncome", request.annualIncome());
        variables.put("creditScore", request.creditScore());
        variables.put("employmentStatus", request.employmentStatus());
        variables.put("loanAmount", request.loanAmount());
        variables.put("applicantUserId", user.userId());
        variables.put("applicantUsername", user.username());
        variables.put("applicantDisplayName", user.displayName());
        variables.put("applicantEmail", user.email());

        Map<String, Object> payload = Map.of(
                "processDefinitionId", "LendingProcess",
                "variables", variables
        );

        Map<String, Object> response = exchangeForObject(
                zeebeAddress + "/v2/process-instances",
                HttpMethod.POST,
                payload,
                MediaType.APPLICATION_JSON,
                true,
                Map.class
        );

        if (response == null || response.get("processInstanceKey") == null) {
            throw new IllegalStateException("Camunda did not return a processInstanceKey");
        }

        String processInstanceKey = String.valueOf(response.get("processInstanceKey"));
        pendingProcesses.put(processInstanceKey, new PendingProcess(
                user.userId(),
                user.role(),
                request.customerId(),
                request.customerName(),
                request.loanAmount(),
                OffsetDateTime.now().toString()
        ));
        return processInstanceKey;
    }

    public List<TaskResponse> getTasks() {
        JsonNode response = searchTasks(Map.of(
                "state", "CREATED",
                "candidateGroup", APPROVER_CANDIDATE_GROUP,
                "pageSize", 100,
                "includeVariables", buildIncludeVariables()
        ));

        List<TaskResponse> tasks = new ArrayList<>();
        for (JsonNode taskNode : iterableArray(response)) {
            String taskDefinitionId = taskNode.path("taskDefinitionId").asText();
            if (!"Task_ManualReview".equals(taskDefinitionId)) {
                continue;
            }

            String formKey = deriveFormKey(taskNode);
            String formError = validateTaskFormKey(formKey);

            tasks.add(new TaskResponse(
                    taskNode.path("id").asText(),
                    taskDefinitionId,
                    taskNode.path("processInstanceKey").asText(),
                    taskDefinitionId,
                    extractTaskVariables(taskNode.path("variables")),
                    textOrNull(taskNode.path("assignee")),
                    extractStringList(taskNode.path("candidateGroups")),
                    deriveRequiredRole(taskNode),
                    formKey,
                    formError == null,
                    formError
            ));
        }

        return tasks;
    }

    public TaskResponse getTask(String taskId) {
        JsonNode response = searchTasks(Map.of(
                "taskId", taskId,
                "includeVariables", buildIncludeVariables()
        ));

        for (JsonNode taskNode : iterableArray(response)) {
            String formKey = deriveFormKey(taskNode);
            String formError = validateTaskFormKey(formKey);
            if (formError != null) {
                throw new ResponseStatusException(
                        HttpStatus.UNPROCESSABLE_ENTITY,
                        formError
                );
            }

            return new TaskResponse(
                    taskNode.path("id").asText(),
                    taskNode.path("taskDefinitionId").asText(),
                    taskNode.path("processInstanceKey").asText(),
                    taskNode.path("taskDefinitionId").asText(),
                    extractTaskVariables(taskNode.path("variables")),
                    textOrNull(taskNode.path("assignee")),
                    extractStringList(taskNode.path("candidateGroups")),
                    deriveRequiredRole(taskNode),
                    formKey,
                    true,
                    null
            );
        }

        throw new IllegalArgumentException("Task not found: " + taskId);
    }

    public Map<String, Object> completeTask(
            String taskId,
            CompleteTaskRequest request,
            AuthService.SessionUser user) {
        Map<String, Object> payload = Map.of(
                "action", toUserTaskAction(request.decision()),
                "variables", Map.of(
                        "reviewDecision", request.decision(),
                        "reviewerComment", request.comment() == null ? "" : request.comment()
                )
        );

        exchangeForObject(
                zeebeAddress + "/v2/user-tasks/" + taskId + "/completion",
                HttpMethod.POST,
                payload,
                MediaType.APPLICATION_JSON,
                true,
                String.class
        );

        return Map.of("success", true);
    }

    public List<Map<String, Object>> getApplications(AuthService.SessionUser user) {
        JsonNode response = searchProcessInstances(Map.of(
                "size", 100,
                "sort", List.of(Map.of("field", "startDate", "order", "DESC"))
        ));

        List<Map<String, Object>> applications = new ArrayList<>();
        JsonNode itemsNode = response.has("items") ? response.path("items") : response;
        for (JsonNode item : iterableArray(itemsNode)) {
            String bpmnProcessId = item.path("bpmnProcessId").asText();
            if (!bpmnProcessId.isBlank() && !"LendingProcess".equals(bpmnProcessId)) {
                continue;
            }

            String instanceKey = instanceKeyOf(item);
            if (instanceKey == null || instanceKey.isBlank()) {
                continue;
            }

            Map<String, Object> variables = getProcessVariables(instanceKey);
            if (!canAccessProcess(user, instanceKey, variables)) {
                continue;
            }

            applications.add(enrichProcessInstance(asMap(item), variables));
        }

        return applications;
    }

    public Map<String, Object> getProcessInstance(String instanceKey, AuthService.SessionUser user) {
        try {
            Map<String, Object> instance = exchangeForObject(
                    operateAddress + "/v1/process-instances/" + instanceKey,
                    HttpMethod.GET,
                    null,
                    MediaType.APPLICATION_JSON,
                    true,
                    Map.class
            );

            if (instance == null) {
                throw new IllegalArgumentException("Process instance not found: " + instanceKey);
            }

            Map<String, Object> variables = getProcessVariables(instanceKey);
            if (!canAccessProcess(user, instanceKey, variables)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this application");
            }

            pendingProcesses.remove(instanceKey);
            return enrichProcessInstance(instance, variables);
        } catch (HttpClientErrorException.NotFound ex) {
            return buildPendingProcessResponse(instanceKey, user);
        }
    }

    public Map<String, Object> getTopology() throws JsonProcessingException {
        String json = exchangeForObject(
                zeebeAddress + "/v1/topology",
                HttpMethod.GET,
                null,
                MediaType.APPLICATION_JSON,
                true,
                String.class
        );

        JsonNode root = objectMapper.readTree(Objects.requireNonNullElse(json, "{}"));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("gatewayVersion", root.path("gatewayVersion").asText());
        result.put("clusterSize", root.path("clusterSize").asInt());
        result.put("partitionsCount", root.path("partitionsCount").asInt());
        return result;
    }

    public Map<String, Object> deployResources() throws IOException {
        byte[] bpmnBytes = new ClassPathResource("LendingProcess.bpmn").getInputStream().readAllBytes();
        byte[] dmnBytes = new ClassPathResource("LoanApplicationDecision.dmn").getInputStream().readAllBytes();
        byte[] formBytes = new ClassPathResource("user_lending_application_form.form").getInputStream().readAllBytes();
        byte[] approverFormBytes = new ClassPathResource("approver_review_application_form.form").getInputStream().readAllBytes();

        MultiValueMap<String, Object> formData = new LinkedMultiValueMap<>();
        formData.add("resources", namedResource("LendingProcess.bpmn", bpmnBytes));
        formData.add("resources", namedResource("LoanApplicationDecision.dmn", dmnBytes));
        formData.add("resources", namedResource("user_lending_application_form.form", formBytes));
        formData.add("resources", namedResource("approver_review_application_form.form", approverFormBytes));

        return exchangeForObject(
                zeebeAddress + "/v2/deployments",
                HttpMethod.POST,
                formData,
                MediaType.MULTIPART_FORM_DATA,
                true,
                Map.class
        );
    }

    public List<JsonNode> activateJobs(String jobType, int maxJobsToActivate) {
        Map<String, Object> payload = Map.of(
                "type", jobType,
                "worker", "lending-rest-worker",
                "timeout", 60_000,
                "maxJobsToActivate", maxJobsToActivate
        );

        String json = exchangeForObject(
                zeebeAddress + "/v2/jobs/activation",
                HttpMethod.POST,
                payload,
                MediaType.APPLICATION_JSON,
                true,
                String.class
        );

        try {
            JsonNode root = objectMapper.readTree(Objects.requireNonNullElse(json, "{}"));
            List<JsonNode> jobs = new ArrayList<>();
            for (JsonNode job : iterableArray(root.path("jobs"))) {
                jobs.add(job);
            }
            return jobs;
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to parse job activation response", ex);
        }
    }

    public void completeJob(long jobKey, Map<String, Object> variables) {
        exchangeForObject(
                zeebeAddress + "/v2/jobs/" + jobKey + "/completion",
                HttpMethod.POST,
                Map.of("variables", variables),
                MediaType.APPLICATION_JSON,
                true,
                String.class
        );
    }

    public Map<String, Object> unwrapJobVariables(JsonNode variablesNode) {
        Map<String, Object> variables = new LinkedHashMap<>();
        if (!variablesNode.isObject()) {
            return variables;
        }

        variablesNode.fields().forEachRemaining(entry -> {
            JsonNode valueNode = entry.getValue().path("value");
            if (valueNode.isMissingNode()) {
                variables.put(entry.getKey(), parseJsonNode(entry.getValue()));
            } else {
                variables.put(entry.getKey(), parseJsonNode(valueNode));
            }
        });

        return variables;
    }

    private Map<String, Object> getProcessVariables(String instanceKey) {
        Map<String, Object> payload = Map.of(
                "filter", Map.of("processInstanceKey", Long.parseLong(instanceKey)),
                "size", 200
        );

        String json = exchangeForObject(
                operateAddress + "/v1/variables/search",
                HttpMethod.POST,
                payload,
                MediaType.APPLICATION_JSON,
                true,
                String.class
        );

        try {
            JsonNode root = objectMapper.readTree(Objects.requireNonNullElse(json, "{}"));
            Map<String, Object> variables = new LinkedHashMap<>();
            for (JsonNode item : iterableArray(root.path("items"))) {
                variables.put(item.path("name").asText(), parseSerializedValue(item.path("value").asText()));
            }
            return variables;
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to parse process variables", ex);
        }
    }

    private JsonNode searchProcessInstances(Map<String, Object> payload) {
        String json = exchangeForObject(
                operateAddress + "/v1/process-instances/search",
                HttpMethod.POST,
                payload,
                MediaType.APPLICATION_JSON,
                true,
                String.class
        );

        try {
            return objectMapper.readTree(Objects.requireNonNullElse(json, "{}"));
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to parse process instance search response", ex);
        }
    }

    private JsonNode searchTasks(Map<String, Object> payload) {
        String json = exchangeForObject(
                tasklistAddress + "/v1/tasks/search",
                HttpMethod.POST,
                payload,
                MediaType.APPLICATION_JSON,
                true,
                String.class
        );

        try {
            return objectMapper.readTree(Objects.requireNonNullElse(json, "[]"));
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Failed to parse task search response", ex);
        }
    }

    private String toUserTaskAction(String decision) {
        if (decision == null || decision.isBlank()) {
            return "complete";
        }

        return decision.toLowerCase();
    }

    private List<Map<String, String>> buildIncludeVariables() {
        List<Map<String, String>> variables = new ArrayList<>();
        for (String name : TASK_VARIABLES) {
            variables.add(Map.of("name", name));
        }
        return variables;
    }

    private Map<String, Object> extractTaskVariables(JsonNode variablesNode) {
        Map<String, Object> variables = new LinkedHashMap<>();
        for (JsonNode variable : iterableArray(variablesNode)) {
            variables.put(variable.path("name").asText(), parseSerializedValue(variable.path("value").asText()));
        }
        return variables;
    }

    private List<String> extractStringList(JsonNode valuesNode) {
        List<String> values = new ArrayList<>();
        for (JsonNode valueNode : iterableArray(valuesNode)) {
            String value = valueNode.asText();
            if (!value.isBlank()) {
                values.add(value);
            }
        }
        return values;
    }

    private String deriveRequiredRole(JsonNode taskNode) {
        List<String> candidateGroups = extractStringList(taskNode.path("candidateGroups"));
        if (candidateGroups.stream().anyMatch(APPROVER_CANDIDATE_GROUP::equalsIgnoreCase)) {
            return "APPROVER";
        }
        return null;
    }

    private String deriveFormKey(JsonNode taskNode) {
        String explicitFormKey = textOrNull(taskNode.path("formKey"));
        if (explicitFormKey != null) {
            return explicitFormKey;
        }

        String taskDefinitionId = textOrNull(taskNode.path("taskDefinitionId"));
        if ("Task_ManualReview".equals(taskDefinitionId)) {
            return "loan-review-manual";
        }

        return null;
    }

    private String validateTaskFormKey(String formKey) {
        if (formKey == null || formKey.isBlank()) {
            return "Task form identifier is missing for this task";
        }

        if (!SUPPORTED_FORM_KEYS.contains(formKey)) {
            return "Task form '" + formKey + "' is not supported by the backend";
        }

        return null;
    }

    private Map<String, Object> enrichProcessInstance(Map<String, Object> instance, Map<String, Object> variables) {
        Map<String, Object> result = new LinkedHashMap<>(instance);
        result.put("key", String.valueOf(instance.getOrDefault("key", instance.getOrDefault("id", ""))));
        result.put("variables", variables);
        result.put("result", deriveResult(variables));
        return result;
    }

    private Map<String, Object> buildPendingProcessResponse(
            String instanceKey,
            AuthService.SessionUser user) {
        PendingProcess pending = pendingProcesses.get(instanceKey);
        if (pending == null && ! "APPROVER".equals(user.role())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Application is still being indexed");
        }

        if (pending != null && !"APPROVER".equals(user.role()) && !user.userId().equals(pending.userId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not have access to this application");
        }

        Map<String, Object> variables = new LinkedHashMap<>();
        if (pending != null) {
            variables.put("customerId", pending.customerId());
            variables.put("customerName", pending.customerName());
            variables.put("loanAmount", pending.loanAmount());
        }

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("key", instanceKey);
        response.put("bpmnProcessId", "LendingProcess");
        response.put("state", "ACTIVE");
        response.put("startDate", pending == null ? OffsetDateTime.now().toString() : pending.startDate());
        response.put("variables", variables);
        response.put("result", "PENDING");
        response.put("syncing", true);
        return response;
    }

    private boolean canAccessProcess(
            AuthService.SessionUser user,
            String instanceKey,
            Map<String, Object> variables) {
        if ("APPROVER".equals(user.role())) {
            return true;
        }

        Object applicantUserId = variables.get("applicantUserId");
        if (applicantUserId != null && user.userId().equals(String.valueOf(applicantUserId))) {
            return true;
        }

        Object applicantEmail = variables.get("applicantEmail");
        if (applicantEmail != null && user.email().equalsIgnoreCase(String.valueOf(applicantEmail))) {
            return true;
        }

        Object email = variables.get("email");
        if (email != null && user.email().equalsIgnoreCase(String.valueOf(email))) {
            return true;
        }

        Object customerId = variables.get("customerId");
        if (customerId != null && user.customerId().equalsIgnoreCase(String.valueOf(customerId))) {
            return true;
        }

        PendingProcess pending = pendingProcesses.get(instanceKey);
        return pending != null && user.userId().equals(pending.userId());
    }

    private String instanceKeyOf(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }
        if (node.hasNonNull("key")) {
            return node.path("key").asText();
        }
        if (node.hasNonNull("id")) {
            return node.path("id").asText();
        }
        if (node.hasNonNull("processInstanceKey")) {
            return node.path("processInstanceKey").asText();
        }
        return null;
    }

    private String textOrNull(JsonNode node) {
        if (node == null || node.isMissingNode() || node.isNull()) {
            return null;
        }

        String value = node.asText();
        return value.isBlank() ? null : value;
    }

    private Map<String, Object> asMap(JsonNode node) {
        try {
            return objectMapper.convertValue(node, Map.class);
        } catch (IllegalArgumentException ex) {
            return Map.of();
        }
    }

    private String deriveResult(Map<String, Object> variables) {
        Object finalDecision = variables.get("finalDecision");
        if ("APPROVED".equals(finalDecision)) {
            return "APPROVED";
        }

        Object reviewDecision = variables.get("reviewDecision");
        if ("REJECT".equals(reviewDecision)) {
            return "REJECTED";
        }

        Object decisionResult = variables.get("decisionResult");
        if ("REJECT".equals(decisionResult)) {
            return "REJECTED";
        }
        if ("AUTO_APPROVE".equals(decisionResult) || "APPROVED".equals(decisionResult)) {
            return "APPROVED";
        }

        return "PENDING";
    }

    private synchronized String getAuthToken() {
        if (cachedToken != null && System.currentTimeMillis() < tokenExpiry - 60_000) {
            return cachedToken;
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        HttpEntity<String> entity = new HttpEntity<>(
                "grant_type=client_credentials&client_id=%s&client_secret=%s".formatted(
                        camundaClientId,
                        camundaClientSecret
                ),
                headers
        );

        ResponseEntity<Map> response = restTemplate.exchange(
                keycloakBaseUrl + "/realms/" + keycloakRealm + "/protocol/openid-connect/token",
                HttpMethod.POST,
                entity,
                Map.class
        );

        Map<String, Object> body = response.getBody();
        if (body == null || body.get("access_token") == null) {
            throw new IllegalStateException("Failed to retrieve Camunda auth token");
        }

        cachedToken = String.valueOf(body.get("access_token"));
        Number expiresIn = (Number) body.getOrDefault("expires_in", 300);
        tokenExpiry = System.currentTimeMillis() + (expiresIn.longValue() * 1000L);
        return cachedToken;
    }

    private <T> T exchangeForObject(
            String url,
            HttpMethod method,
            Object body,
            MediaType contentType,
            boolean authenticated,
            Class<T> responseType) {

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(contentType);
        if (authenticated) {
            headers.setBearerAuth(getAuthToken());
        }

        HttpEntity<?> entity = new HttpEntity<>(body, headers);
        ResponseEntity<T> response = restTemplate.exchange(url, method, entity, responseType);
        return response.getBody();
    }

    private ByteArrayResource namedResource(String fileName, byte[] content) {
        return new ByteArrayResource(content) {
            @Override
            public String getFilename() {
                return fileName;
            }
        };
    }

    private Object parseSerializedValue(String rawValue) {
        if (rawValue == null || rawValue.isBlank()) {
            return rawValue;
        }

        try {
            return normalizeValue(objectMapper.readValue(rawValue, Object.class));
        } catch (JsonProcessingException ex) {
            return rawValue;
        }
    }

    private String trimTrailingSlash(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        return value.endsWith("/") ? value.substring(0, value.length() - 1) : value;
    }

    private Object parseJsonNode(JsonNode node) {
        if (node == null || node.isNull()) {
            return null;
        }
        if (node.isTextual()) {
            return node.asText();
        }
        if (node.isInt()) {
            return node.intValue();
        }
        if (node.isLong()) {
            return node.longValue();
        }
        if (node.isFloatingPointNumber()) {
            return node.doubleValue();
        }
        if (node.isBoolean()) {
            return node.booleanValue();
        }
        try {
            return normalizeValue(objectMapper.treeToValue(node, Object.class));
        } catch (JsonProcessingException ex) {
            return node.toString();
        }
    }

    private Object normalizeValue(Object value) {
        if (value instanceof Map<?, ?> rawMap) {
            if (rawMap.size() <= 2 && rawMap.containsKey("type") && rawMap.containsKey("value")) {
                return normalizeValue(rawMap.get("value"));
            }

            Map<String, Object> normalized = new LinkedHashMap<>();
            rawMap.forEach((key, nestedValue) ->
                    normalized.put(String.valueOf(key), normalizeValue(nestedValue)));
            return normalized;
        }

        if (value instanceof List<?> rawList) {
            List<Object> normalized = new ArrayList<>();
            for (Object item : rawList) {
                normalized.add(normalizeValue(item));
            }
            return normalized;
        }

        return value;
    }

    private Iterable<JsonNode> iterableArray(JsonNode node) {
        List<JsonNode> values = new ArrayList<>();
        if (node != null && node.isArray()) {
            node.forEach(values::add);
        }
        return values;
    }

    private record PendingProcess(
            String userId,
            String role,
            String customerId,
            String customerName,
            Integer loanAmount,
            String startDate
    ) {}
}

package com.lend.poc.dto;

import java.util.Map;

public record TaskResponse(
    String taskId,
    String taskType,
    String processInstanceKey,
    String elementId,
    Map<String, Object> variables,
    String assignee,
    java.util.List<String> candidateGroups,
    String requiredRole,
    String formKey,
    boolean formExists,
    String formError
) {}

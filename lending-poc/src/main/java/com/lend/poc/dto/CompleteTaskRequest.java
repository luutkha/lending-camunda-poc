package com.lend.poc.dto;

public record CompleteTaskRequest(
    String decision,
    String comment
) {}
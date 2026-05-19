package com.lend.poc.config;

import com.lend.poc.service.KeycloakAuthService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
public class KeycloakBootstrapSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(KeycloakBootstrapSeeder.class);

    private final KeycloakAuthService keycloakAuthService;
    private final boolean bootstrapEnabled;

    public KeycloakBootstrapSeeder(
            KeycloakAuthService keycloakAuthService,
            @Value("${app.keycloak.bootstrap.enabled:true}") boolean bootstrapEnabled) {
        this.keycloakAuthService = keycloakAuthService;
        this.bootstrapEnabled = bootstrapEnabled;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!bootstrapEnabled) {
            log.info("Keycloak bootstrap is disabled.");
            return;
        }

        keycloakAuthService.bootstrapRealmForLending();
    }
}

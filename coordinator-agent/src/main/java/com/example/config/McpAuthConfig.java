package com.example.config;

import io.modelcontextprotocol.client.transport.customizer.McpSyncHttpClientRequestCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

@Configuration
public class McpAuthConfig {

    @Bean
    public McpSyncHttpClientRequestCustomizer multiServerAuthCustomizer() {
        String bankingAuth = encodeBasic("banking-agent", "agent-secret-123");
        String fraudAuth = encodeBasic("fraud-agent", "fraud-secret-456");

        return (builder, method, endpoint, body, context) -> {
            String uri = endpoint.toString();
            if (uri.contains(":8080")) {
                builder.header("Authorization", "Basic " + bankingAuth);
            } else if (uri.contains(":8083")) {
                builder.header("Authorization", "Basic " + fraudAuth);
            }
        };
    }

    private String encodeBasic(String user, String pass) {
        String raw = user + ":" + pass;
        return Base64.getEncoder().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }
}
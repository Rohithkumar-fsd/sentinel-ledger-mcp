package com.example.config;

import com.example.tools.FraudRiskTools;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.ai.tool.method.MethodToolCallbackProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class McpServerConfig {

    @Bean
    public ToolCallbackProvider fraudToolCallbackProvider(FraudRiskTools fraudRiskTools) {
        return MethodToolCallbackProvider.builder()
                .toolObjects(fraudRiskTools)
                .build();
    }
}
package com.example.agentarch.config;

import com.example.agentarch.mcp.BankingMcpTools;
import org.springframework.ai.support.ToolCallbacks;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
public class McpToolConfig {

    @Bean
    public List<ToolCallback> bankingToolCallbacks(BankingMcpTools bankingMcpTools) {
        return List.of(ToolCallbacks.from(bankingMcpTools));
    }
}
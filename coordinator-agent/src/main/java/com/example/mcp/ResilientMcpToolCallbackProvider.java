package com.example.mcp;

import io.github.resilience4j.bulkhead.Bulkhead;
import io.github.resilience4j.bulkhead.BulkheadRegistry;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.mcp.SyncMcpToolCallbackProvider;
import org.springframework.ai.tool.ToolCallback;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.ai.tool.definition.ToolDefinition;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;

import java.util.Arrays;
import java.util.function.Supplier;

@Slf4j
@Configuration
public class ResilientMcpToolCallbackProvider {

    @Bean
    @Primary
    public ToolCallbackProvider resilientToolCallbackProvider(
            SyncMcpToolCallbackProvider delegateProvider,
            CircuitBreakerRegistry circuitBreakerRegistry,
            BulkheadRegistry bulkheadRegistry) {

        ToolCallback[] wrappedCallbacks = Arrays.stream(delegateProvider.getToolCallbacks())
                .map(delegate -> wrapWithResilience(delegate, circuitBreakerRegistry, bulkheadRegistry))
                .toArray(ToolCallback[]::new);

        return () -> wrappedCallbacks;
    }

    private ToolCallback wrapWithResilience(
            ToolCallback delegate,
            CircuitBreakerRegistry cbRegistry,
            BulkheadRegistry bhRegistry) {

        String toolName = delegate.getToolDefinition().name();
        boolean isFraudTool = toolName.toLowerCase().contains("fraud")
                || toolName.toLowerCase().contains("risk");

        String instanceName = isFraudTool ? "fraudRiskMcp" : "coreLedgerMcp";
        CircuitBreaker circuitBreaker = cbRegistry.circuitBreaker(instanceName);
        Bulkhead bulkhead = bhRegistry.bulkhead(instanceName);

        return new ToolCallback() {
            @Override
            public ToolDefinition getToolDefinition() {
                return delegate.getToolDefinition();
            }

            @Override
            public String call(String toolInput) {
                Supplier<String> rawCall = () -> {
                    String result = delegate.call(toolInput);
                    if (result != null && (result.startsWith("Error")
                            || result.contains("Connection refused")
                            || result.contains("Failed to send message")
                            || result.contains("isError=true"))) {
                        throw new RuntimeException("MCP tool call failed: " + result);
                    }
                    return result;
                };
                Supplier<String> bulkheadedCall = Bulkhead.decorateSupplier(bulkhead, rawCall);
                Supplier<String> protectedCall = CircuitBreaker.decorateSupplier(circuitBreaker, bulkheadedCall);

                try {
                    return protectedCall.get();
                } catch (Exception ex) {
                    log.warn("Resilience4j fallback triggered [instance={}, tool={}, cbState={}]: {}",
                            instanceName, toolName, circuitBreaker.getState(), ex.getMessage());
                    return isFraudTool ? fraudFallbackJson(toolName) : ledgerFallbackJson(toolName);
                }
            }
        };
    }

    private String fraudFallbackJson(String toolName) {
        return """
                {
                  "tool": "%s",
                  "riskScore": -1,
                  "decision": "REQUIRE_APPROVAL",
                  "fallback": true,
                  "reason": "Fraud risk service is temporarily unavailable. Do not auto-approve; escalate transfer for mandatory human approval."
                }
                """.formatted(toolName);
    }

    private String ledgerFallbackJson(String toolName) {
        return """
                {
                  "tool": "%s",
                  "status": "SERVICE_UNAVAILABLE",
                  "retryable": false,
                  "fallback": true,
                  "reason": "Core ledger service is temporarily unavailable. Stop execution and inform the user without retrying automatically."
                }
                """.formatted(toolName);
    }
}
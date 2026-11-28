package com.example.tools;

import com.example.dto.RiskEvaluationResult;
import com.example.service.FraudScoringService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class FraudRiskTools {

    private static final Logger log = LoggerFactory.getLogger(FraudRiskTools.class);
    private final FraudScoringService fraudScoringService;

    public FraudRiskTools(FraudScoringService fraudScoringService) {
        this.fraudScoringService = fraudScoringService;
    }

    @Tool(description = "Evaluates fraud risk for a bank transfer before execution. Returns riskScore (0-100), riskLevel (LOW, MEDIUM, HIGH), and decision (PROCEED or BLOCK_TRANSFER).")
    public RiskEvaluationResult evaluateTransactionRisk(
            @ToolParam(description = "Source account number") String fromAccount,
            @ToolParam(description = "Destination account number") String toAccount,
            @ToolParam(description = "Transfer amount in INR") BigDecimal amount) {

        log.info("MCP Tool [evaluateTransactionRisk] invoked: {} -> {} for ₹{}", fromAccount, toAccount, amount);
        return fraudScoringService.evaluate(fromAccount, toAccount, amount);
    }
}
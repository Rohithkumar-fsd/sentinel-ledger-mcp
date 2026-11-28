package com.example.dto;

import java.math.BigDecimal;

public record RiskEvaluationResult(
        String fromAccount,
        String toAccount,
        BigDecimal amount,
        int riskScore,
        String riskLevel,
        String decision,
        String reason
) {}
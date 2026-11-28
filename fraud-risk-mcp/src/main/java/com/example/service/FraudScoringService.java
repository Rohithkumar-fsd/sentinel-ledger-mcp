package com.example.service;

import com.example.dto.RiskEvaluationResult;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.Set;

@Service
public class FraudScoringService {

    private static final Set<String> WATCHLIST_ACCOUNTS = Set.of("ACC9999999", "ACC8888888");
    private static final BigDecimal HIGH_AMOUNT_THRESHOLD = new BigDecimal("40000");

    public RiskEvaluationResult evaluate(String fromAccount, String toAccount, BigDecimal amount) {
        int score = 10;
        String reason = "Normal transfer pattern";

        if (fromAccount.equalsIgnoreCase(toAccount)) {
            score = 90;
            reason = "Circular self-transfer flagged";
        } else if (WATCHLIST_ACCOUNTS.contains(toAccount.toUpperCase())) {
            score = 95;
            reason = "Destination account flagged on AML/fraud watchlist";
        } else if (amount.compareTo(HIGH_AMOUNT_THRESHOLD) > 0) {
            score = 65;
            reason = "High-value transfer requires elevated scrutiny";
        }

        String riskLevel = score >= 80 ? "HIGH" : (score >= 50 ? "MEDIUM" : "LOW");
        String decision = "HIGH".equals(riskLevel) ? "BLOCK_TRANSFER" : "PROCEED";

        return new RiskEvaluationResult(
                fromAccount,
                toAccount,
                amount,
                score,
                riskLevel,
                decision,
                reason
        );
    }
}
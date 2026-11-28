package com.example.agentarch.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public record TransferResponse(
        UUID transactionId,
        String fromAccountNumber,
        String toAccountNumber,
        BigDecimal amount,
        String status,
        String message,
        LocalDateTime timestamp
) {}
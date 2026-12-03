package com.example.agentarch.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record TransferEventPayload(
        UUID eventId,
        String eventVersion,
        String eventType,
        UUID transactionId,
        String fromAccountNumber,
        String toAccountNumber,
        BigDecimal amount,
        String currency,
        String status,
        String approvedBy,
        Instant occurredAt
) {}
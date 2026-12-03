package com.example.agentarch.service;

import com.example.agentarch.dto.TransferEventPayload;
import com.example.agentarch.entity.BankingTransaction;
import com.example.agentarch.entity.OutboxEvent;
import com.example.agentarch.repository.OutboxEventRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class OutboxRecorderService {

    public static final String TOPIC_LEDGER_TRANSFERS = "ledger.transfers.v1";

    private final OutboxEventRepository outboxEventRepository;
    private final ObjectMapper objectMapper;
    private final Tracer tracer;

    @Transactional(propagation = Propagation.MANDATORY)
    public void recordTransferEvent(String eventType, BankingTransaction tx) {
        UUID eventId = UUID.randomUUID();

        TransferEventPayload eventPayload = new TransferEventPayload(
                eventId,
                "1.0",
                eventType,
                tx.getId(),
                tx.getFromAccount().getAccountNumber(),
                tx.getToAccount().getAccountNumber(),
                tx.getAmount(),
                "INR",
                tx.getStatus(),
                tx.getApprovedBy(),
                Instant.now()
        );

        String json;
        try {
            json = objectMapper.writeValueAsString(eventPayload);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize outbox event payload", e);
        }

        OutboxEvent outbox = new OutboxEvent();
        outbox.setId(eventId);
        outbox.setAggregateType("TRANSFER");
        outbox.setAggregateId(tx.getId().toString());
        outbox.setEventType(eventType);
        outbox.setTopic(TOPIC_LEDGER_TRANSFERS);
        outbox.setPayload(json);
        outbox.setTraceparent(buildW3cTraceparent());
        outbox.setStatus("PENDING");
        outbox.setRetryCount(0);
        outbox.setNextRetryAt(LocalDateTime.now());
        outbox.setCreatedAt(LocalDateTime.now());

        outboxEventRepository.save(outbox);
    }

    private String buildW3cTraceparent() {
        Span currentSpan = tracer.currentSpan();
        if (currentSpan == null) {
            return null;
        }
        String traceId = currentSpan.context().traceId();
        String spanId = currentSpan.context().spanId();
        String flags = Boolean.TRUE.equals(currentSpan.context().sampled()) ? "01" : "00";
        return "00-" + traceId + "-" + spanId + "-" + flags;
    }
}
package com.example.service;

import com.example.entity.ProcessedEvent;
import com.example.repository.ProcessedEventRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.TraceContext;
import io.micrometer.tracing.Tracer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.common.header.Header;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class LedgerTransferEventConsumer {

    private static final String CONSUMER_NAME = "fraud-risk-ledger-consumer";

    private final ProcessedEventRepository processedEventRepository;
    private final ObjectMapper objectMapper;
    private final Tracer tracer;

    @KafkaListener(topics = "ledger.transfers.v1", groupId = CONSUMER_NAME)
    @Transactional
    public void onTransferEvent(ConsumerRecord<String, String> record) throws Exception {
        String traceparent = extractHeader(record, "traceparent");
        Span consumerSpan = startChildSpanFromTraceparent(traceparent, "kafka.consume.ledger-transfer");

        try (Tracer.SpanInScope scope = tracer.withSpan(consumerSpan)) {
            JsonNode payload = objectMapper.readTree(record.value());
            UUID eventId = UUID.fromString(payload.get("eventId").asText());
            String eventType = payload.get("eventType").asText();
            String transactionId = payload.get("transactionId").asText();

            consumerSpan.tag("messaging.system", "kafka");
            consumerSpan.tag("messaging.destination", record.topic());
            consumerSpan.tag("event.id", eventId.toString());
            consumerSpan.tag("event.type", eventType);

            // 1. Transactional Inbox Check (Idempotency)
            if (processedEventRepository.existsById(eventId)) {
                log.info("Duplicate event skipped (already processed): eventId={}, txId={}", eventId, transactionId);
                consumerSpan.tag("event.duplicate", "true");
                return;
            }

            // 2. Domain Side-Effect (Post-settlement velocity / risk tracking)
            String fromAccount = payload.get("fromAccountNumber").asText();
            String toAccount = payload.get("toAccountNumber").asText();
            String amount = payload.get("amount").asText();

            log.info("Consumed ledger event [{}] txId={} {} -> {} amount=INR {}",
                    eventType, transactionId, fromAccount, toAccount, amount);

            // 3. Record Event ID atomically in the same DB transaction
            ProcessedEvent processed = new ProcessedEvent();
            processed.setEventId(eventId);
            processed.setEventType(eventType);
            processed.setAggregateId(transactionId);
            processed.setConsumerName(CONSUMER_NAME);
            processed.setProcessedAt(LocalDateTime.now());
            processedEventRepository.save(processed);

        } catch (Exception ex) {
            consumerSpan.error(ex);
            throw ex;
        } finally {
            consumerSpan.end();
        }
    }

    private Span startChildSpanFromTraceparent(String traceparent, String spanName) {
        if (traceparent != null && traceparent.split("-").length == 4) {
            String[] parts = traceparent.split("-");
            TraceContext parentContext = tracer.traceContextBuilder()
                    .traceId(parts[1])
                    .spanId(parts[2])
                    .sampled("01".equals(parts[3]))
                    .build();
            return tracer.spanBuilder()
                    .setParent(parentContext)
                    .name(spanName)
                    .start();
        }
        return tracer.nextSpan().name(spanName).start();
    }

    private String extractHeader(ConsumerRecord<String, String> record, String key) {
        Header header = record.headers().lastHeader(key);
        return header != null ? new String(header.value(), StandardCharsets.UTF_8) : null;
    }
}
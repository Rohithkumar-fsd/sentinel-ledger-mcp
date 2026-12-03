package com.example.agentarch.service;

import com.example.agentarch.entity.OutboxEvent;
import com.example.agentarch.repository.OutboxEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.TimeUnit;

@Slf4j
@Component
@RequiredArgsConstructor
public class OutboxPublisher {

    private static final int BATCH_SIZE = 50;
    private static final int MAX_RETRIES = 5;
    private static final String DLQ_TOPIC = "ledger.transfers.dlq";

    private final OutboxEventRepository outboxEventRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;

    @Scheduled(fixedDelay = 30000)
    @Transactional
    public void publishPendingEvents() {
        List<OutboxEvent> batch = outboxEventRepository.claimNextBatchForPublish(BATCH_SIZE);
        if (batch.isEmpty()) {
            return;
        }

        for (OutboxEvent event : batch) {
            try {
                ProducerRecord<String, String> record =
                        new ProducerRecord<>(event.getTopic(), event.getAggregateId(), event.getPayload());

                addHeader(record, "eventId", event.getId().toString());
                addHeader(record, "eventType", event.getEventType());
                if (event.getTraceparent() != null) {
                    addHeader(record, "traceparent", event.getTraceparent());
                }

                // Wait for Kafka broker acks=all before marking PUBLISHED
                kafkaTemplate.send(record).get(5, TimeUnit.SECONDS);

                event.setStatus("PUBLISHED");
                event.setPublishedAt(LocalDateTime.now());
                event.setLastError(null);
                log.info("Outbox event published: id={}, type={}, aggregateId={}",
                        event.getId(), event.getEventType(), event.getAggregateId());

            } catch (Exception ex) {
                int nextAttempt = event.getRetryCount() + 1;
                event.setRetryCount(nextAttempt);
                event.setLastError(truncate(ex.getMessage(), 1000));

                if (nextAttempt >= MAX_RETRIES) {
                    event.setStatus("FAILED");
                    routeToDlq(event);
                    log.error("Outbox event moved to DLQ after {} attempts: id={}", nextAttempt, event.getId(), ex);
                } else {
                    long backoffSeconds = (long) Math.pow(2, nextAttempt); // 2s, 4s, 8s, 16s
                    event.setNextRetryAt(LocalDateTime.now().plusSeconds(backoffSeconds));
                    log.warn("Outbox publish failed (attempt {}/{}), retrying in {}s: id={}",
                            nextAttempt, MAX_RETRIES, backoffSeconds, event.getId());
                }
            }
        }

        outboxEventRepository.saveAll(batch);
    }

    private void routeToDlq(OutboxEvent event) {
        try {
            ProducerRecord<String, String> dlqRecord =
                    new ProducerRecord<>(DLQ_TOPIC, event.getAggregateId(), event.getPayload());
            addHeader(dlqRecord, "eventId", event.getId().toString());
            addHeader(dlqRecord, "originalTopic", event.getTopic());
            addHeader(dlqRecord, "lastError", event.getLastError() != null ? event.getLastError() : "Unknown error");
            kafkaTemplate.send(dlqRecord).get(5, TimeUnit.SECONDS);
        } catch (Exception dlqEx) {
            log.error("Failed to publish event {} to DLQ topic {}", event.getId(), DLQ_TOPIC, dlqEx);
        }
    }

    private void addHeader(ProducerRecord<String, String> record, String key, String value) {
        record.headers().add(key, value.getBytes(StandardCharsets.UTF_8));
    }

    private String truncate(String s, int maxLen) {
        if (s == null) return null;
        return s.length() <= maxLen ? s : s.substring(0, maxLen);
    }
}
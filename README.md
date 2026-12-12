# Sentinel Ledger MCP

[![Java](https://img.shields.io/badge/Java-21-orange.svg)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.x-brightgreen.svg)](https://spring.io/projects/spring-boot)
[![Spring AI](https://img.shields.io/badge/Spring%20AI-MCP-blue.svg)](https://docs.spring.io/spring-ai/reference/)
[![Resilience4j](https://img.shields.io/badge/Resilience4j-CB%20%26%20Bulkhead-red.svg)](https://resilience4j.readme.io/)
[![Kafka](https://img.shields.io/badge/Apache%20Kafka-Outbox-black.svg)](https://kafka.apache.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg)](https://www.postgresql.org/)

A fault-tolerant, event-driven banking ledger platform driven by an AI agent. Built with **Java 21**, **Spring Boot**, **Spring AI**, and the **Model Context Protocol (MCP)**, it supports natural-language account queries, fraud-scored idempotent transfers, and human-in-the-loop approvals.

## Architecture

```mermaid
flowchart TD
    Client([Client]) -->|POST /api/v1/agent/chat| C

    C["coordinator-agent :8082<br/>Spring AI + Groq, chat memory,<br/>guardrails, HITL routing"]
    L["core-ledger-mcp :8081<br/>Balances, transfers,<br/>idempotency, outbox"]
    F["fraud-risk-mcp :8083<br/>Risk scoring, policy verdicts"]
    P[("PostgreSQL")]
    K[["Apache Kafka<br/>Outbox relay, inbox, DLQ"]]
    Z["Zipkin<br/>W3C traces"]

    C -->|"MCP + Circuit Breaker + Bulkhead"| L
    C -->|"MCP + Circuit Breaker + Bulkhead"| F
    C -->|chat memory| P
    L -->|"atomic write: balance + outbox"| P
    P -->|outbox relay| K
    C -.-> Z
    L -.-> Z
    F -.-> Z
```

| Service | Port | Responsibility |
| :--- | :--- | :--- |
| `coordinator-agent` | 8082 | LLM orchestration, persistent conversation memory, input guardrails, HITL escalation, Resilience4j, trace initiation. |
| `core-ledger-mcp` | 8081 | Authoritative ledger: balance queries, idempotent transfers, pending approvals, transactional outbox publishing. |
| `fraud-risk-mcp` | 8083 | Scores transfers and returns a verdict: `ALLOW`, `REQUIRE_APPROVAL`, or `BLOCK`. |

## Key Features

**Fault tolerance (Resilience4j)**
- Per-service circuit breakers (`coreLedgerMcp`, `fraudRiskMcp`): window of 6 calls, minimum 3, 50% failure threshold, 15s open state, 2 half-open probes.
- Per-service semaphore bulkheads (10 concurrent calls, no wait) so a slow MCP server cannot exhaust coordinator threads.
- `ResilientMcpToolCallbackProvider` converts MCP transport errors, which Spring AI returns as plain text, into exceptions so failures are counted correctly.
- Graceful degradation: if the fraud service is down, transfers fail safe to `REQUIRE_APPROVAL`; if the ledger is down, queries return `SERVICE_UNAVAILABLE`.

**Event-driven consistency**
- Transactional outbox: balance updates and domain events commit in one PostgreSQL transaction, then relay to Kafka.
- Idempotent consumer inbox with a dead-letter queue for unrecoverable events.
- Every transfer requires a unique `idempotencyKey`, preventing duplicate debits on client or LLM retries.

**Human-in-the-loop**
- High-risk transfers, or transfers made while the risk service is degraded, halt with `REQUIRE_APPROVAL` and need explicit human authorization before settlement.

**Observability**
- W3C `traceparent` propagation with Micrometer Tracing and Zipkin (100% sampling) from the chat endpoint through MCP calls and Kafka consumers.
- Actuator endpoints: `/actuator/circuitbreakers`, `/actuator/circuitbreakerevents`, `/actuator/bulkheads`, `/actuator/bulkheadevents`.

## Tech Stack

Java 21 · Spring Boot · Spring AI (MCP client/server) · Spring Data JPA/JDBC · Resilience4j · Apache Kafka · PostgreSQL · Micrometer Tracing / OpenTelemetry · Zipkin · Groq API (OpenAI-compatible client)

## Getting Started

**Prerequisites:** Java 21+, Maven 3.9+, Docker Compose, and a [Groq API key](https://console.groq.com).

```bash
# 1. Start PostgreSQL, Kafka, and Zipkin
docker-compose up -d

# 2. Set credentials (do not hardcode them in application.properties)
export GROQ_API_KEY="your_groq_api_key"
export DB_USERNAME="postgres"
export DB_PASSWORD="your_db_password"

# 3. Start the MCP servers, then the coordinator (one terminal each)
cd core-ledger-mcp   && ./mvnw spring-boot:run   # :8081
cd fraud-risk-mcp    && ./mvnw spring-boot:run   # :8083
cd coordinator-agent && ./mvnw spring-boot:run   # :8082
```

## Usage

```bash
# Check a balance
curl -X POST http://localhost:8082/api/v1/agent/chat \
  -H "Content-Type: application/json" \
  -d '{"conversationId": "session-101", "message": "Check the balance of account ACC1001001"}'

# Fraud-checked, idempotent transfer
curl -X POST http://localhost:8082/api/v1/agent/chat \
  -H "Content-Type: application/json" \
  -d '{"conversationId": "session-102", "message": "Transfer 500 INR from ACC1001001 to ACC1001002 with idempotency key idem-2026-001 for a utility payment"}'

# Inspect resilience state
curl http://localhost:8082/actuator/circuitbreakers
curl http://localhost:8082/actuator/bulkheads
```

Traces are available in Zipkin at http://localhost:9411.

## Resilience Verification

- **Circuit breaker lifecycle (CLOSED → OPEN → HALF_OPEN → CLOSED):** stop `fraud-risk-mcp`, send 3 transfers to trip the breaker, confirm `REQUIRE_APPROVAL` fallbacks, wait 15s, restart the service, and send 2 successful probe transfers to close it again.
- **Bulkhead isolation:** under parallel bursts above the concurrency cap, permitted calls complete normally and excess calls fail fast with `BulkheadFullException` without tripping the circuit breaker.

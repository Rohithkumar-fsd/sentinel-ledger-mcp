# SentinelMesh — Distributed Agentic Banking & Ledger Platform

A multi-agent financial transaction platform built with **Spring Boot 4.2**, **Spring AI**, and the **Model Context Protocol (MCP)**. It orchestrates natural-language banking workflows across isolated microservices with deterministic financial guardrails, concurrency-safe PostgreSQL locking, and end-to-end OpenTelemetry observability.

![Java](https://img.shields.io/badge/Java-21+-orange)
![Spring Boot](https://img.shields.io/badge/Spring%20Boot-4.2-6DB33F)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791)
![OpenTelemetry](https://img.shields.io/badge/OpenTelemetry-enabled-blueviolet)

---

## Table of Contents

- [Architecture](#architecture)
- [Core Services](#core-services)
- [Key Engineering Highlights](#key-engineering-highlights)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [Observability](#observability)
- [Testing](#testing)
- [Roadmap](#roadmap)

---

## Architecture

```mermaid
flowchart TD
    User([User / Client]) -->|POST /api/v1/agent/chat| C

    C["Coordinator Agent<br/>Spring AI + Groq LLM<br/>:8083"]
    L["Sentinel Ledger MCP<br/>Accounts, Transfers<br/>:8080"]
    F["Fraud Risk MCP<br/>Velocity & Anomaly Rules<br/>:8082"]
    P[("PostgreSQL 16<br/>Flyway + FOR UPDATE locks<br/>:5433")]
    O["OpenTelemetry Collector<br/>OTLP HTTP :4318"]
    Z["Zipkin<br/>:9411"]
    J["Jaeger<br/>:16686"]

    C -->|"MCP over HTTP + W3C traceparent"| L
    C -->|"MCP over HTTP + W3C traceparent"| F
    L --> P

    C -.->|OTLP| O
    L -.->|OTLP| O
    F -.->|OTLP| O
    O --> Z
    O --> J
```

---

## Core Services

| Service | Port | Responsibility |
| :--- | :--- | :--- |
| **`coordinator-agent`** | `8083` | Routes user intent via Spring AI + Groq LLMs, invokes MCP tools, and injects W3C `traceparent` headers on outbound calls. |
| **`sentinel-ledger-mcp`** | `8080` | Exposes MCP tools for balances, account statements, and fund transfers, backed by Flyway migrations and pessimistic row locks. |
| **`fraud-risk-mcp`** | `8082` | Evaluates transfer velocity, amount thresholds, and behavioral risk flags before ledger settlement. |
| **`otel-collector`** | `4318` | Receives OTLP traces from all Java services, batches spans, and fans out to Zipkin and Jaeger. |
| **`postgres`** | `5433` | Primary relational store for accounts, immutable ledger entries, and idempotency keys. |

---

## Key Engineering Highlights

- **Concurrency & deadlock prevention:** Transfers acquire PostgreSQL pessimistic row locks (`SELECT ... FOR UPDATE`) in a deterministic, canonical account-ID order, eliminating lost updates and circular deadlocks under high concurrency.
- **Lock-safe idempotency:** Idempotency keys are verified *inside* the pessimistic lock boundary, so concurrent duplicate retries return the original settled transaction without double-debiting.
- **Deterministic transfer guardrails:** Enforces daily transfer limits, positive-amount validation, self-transfer blocks, and fraud risk clearance before any ledger mutation is committed.
- **Distributed tracing & log correlation:** Uses `spring-boot-starter-opentelemetry` and Micrometer Tracing with 100% sampling, propagating `traceparent` across MCP boundaries and stamping `[service,traceId,spanId]` into console logs.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Language / Framework | Java 21, Spring Boot 4.2 |
| AI / Agent | Spring AI, Model Context Protocol (MCP), Groq LLM |
| Database | PostgreSQL 16, Flyway |
| Observability | OpenTelemetry, Micrometer Tracing, Zipkin, Jaeger |
| Infrastructure | Docker, Docker Compose |

---

## Quick Start

### 1. Prerequisites

- Java 21+ and Maven
- Docker Desktop
- A Groq API key (used by `coordinator-agent`)

### 2. Clone the repository

```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>
```

### 3. Configure environment

Create a `.env` file in the repository root, next to `docker-compose.yml`:

```env
DB_PASSWORD=local_dev_password
GROQ_API_KEY=your_groq_api_key_here
```

> Never commit `.env`. Make sure it is listed in `.gitignore`.

### 4. Start infrastructure

Starts PostgreSQL, the OpenTelemetry Collector, Zipkin, and Jaeger:

```bash
docker compose up -d
```

### 5. Run the services

Start each service in its own terminal from its project directory (or run them from your IDE):

```bash
# Terminal 1 — Sentinel Ledger MCP (8080)
cd sentinel-ledger-mcp
./mvnw spring-boot:run

# Terminal 2 — Fraud Risk MCP (8082)
cd fraud-risk-mcp
./mvnw spring-boot:run

# Terminal 3 — Coordinator Agent (8083)
cd coordinator-agent
./mvnw spring-boot:run
```

### 6. Try it out

```bash
curl -X POST http://localhost:8083/api/v1/agent/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What is the balance of account 1001?"}'
```

---

## Observability

| Tool | URL |
| :--- | :--- |
| Coordinator Chat API | `POST http://localhost:8083/api/v1/agent/chat` |
| Zipkin | http://localhost:9411 |
| Jaeger | http://localhost:16686 |

A single user request produces one trace spanning `coordinator-agent` → `fraud-risk-mcp` → `sentinel-ledger-mcp`, with the same `traceId` appearing in every service's console logs.

---

## Testing

Run the concurrency and idempotency integration test to verify there are no race conditions under parallel transfer bursts:

```bash
./mvnw test -Dtest=TransferConcurrencyTest
```

---

## Roadmap

- [ ] **Human-in-the-loop approval** for high-value transfers (`PENDING_APPROVAL` state with a short-lived approval token)
- [ ] **Transactional outbox + Kafka** for `TransferSettled` / `FraudFlagged` events
- [ ] **MCP tool-level RBAC** using a signed JWT user context, with account ownership enforced at the query level to resist prompt injection
- [ ] **Resilience4j** circuit breakers and fail-closed fallbacks for fraud-service calls
- [ ] **Prometheus + Grafana** dashboard for JVM, latency (p95/p99), and transfer throughput
- [ ] **Multi-stage Dockerfiles** (`eclipse-temurin:21-jre-alpine`) and a single-command Compose profile

---

## License

Distributed under the MIT License. See `LICENSE` for details.

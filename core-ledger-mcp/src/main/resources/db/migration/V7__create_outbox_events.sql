CREATE TABLE IF NOT EXISTS outbox_events (
    id              UUID PRIMARY KEY,
    aggregate_type  VARCHAR(64)  NOT NULL, -- e.g., "TRANSFER"
    aggregate_id    VARCHAR(64)  NOT NULL, -- transactionId
    event_type      VARCHAR(64)  NOT NULL, -- e.g., "TransferPendingApproval", "TransferCompleted", "TransferRejected"
    topic           VARCHAR(128) NOT NULL, -- e.g., "ledger.transfers.v1"
    payload         TEXT         NOT NULL, -- JSON event body
    traceparent     VARCHAR(128),          -- W3C trace context so Kafka spans link to the original HTTP trace
    status          VARCHAR(20)  NOT NULL DEFAULT 'PENDING', -- PENDING, PUBLISHED, FAILED
    retry_count     INT          NOT NULL DEFAULT 0,
    next_retry_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    last_error      TEXT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    published_at    TIMESTAMP
);

CREATE INDEX idx_outbox_pending_poll
    ON outbox_events (status, next_retry_at, created_at)
    WHERE status = 'PENDING';
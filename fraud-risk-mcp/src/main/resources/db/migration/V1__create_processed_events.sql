CREATE TABLE IF NOT EXISTS processed_events (
    event_id      UUID PRIMARY KEY,
    event_type    VARCHAR(64)  NOT NULL,
    aggregate_id  VARCHAR(64)  NOT NULL,
    consumer_name VARCHAR(64)  NOT NULL,
    processed_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);
-- V3__add_idempotency_and_audit_fields.sql
ALTER TABLE transactions
    ADD COLUMN idempotency_key VARCHAR(64) UNIQUE,
    ADD COLUMN approved_by VARCHAR(100);
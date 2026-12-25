-- Durable Primitive: append-only idempotent settlement ledger.
-- Forward-only migration (Expand-Contract).

CREATE TABLE IF NOT EXISTS ledger_entries (
    entry_id        UUID        PRIMARY KEY,
    idempotency_key VARCHAR(128) NOT NULL,
    account_id      VARCHAR(64) NOT NULL,
    minor_units     BIGINT      NOT NULL,
    currency        CHAR(3)     NOT NULL,
    reason_code     VARCHAR(32) NOT NULL,
    status          VARCHAR(24) NOT NULL,
    recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ledger_idempotency_key UNIQUE (idempotency_key),
    CONSTRAINT chk_ledger_currency_iso CHECK (currency ~ '^[A-Z]{3}$')
);

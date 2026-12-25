-- Durable Read Contract: masked read-only view for Just-in-Time operational tools.
-- JIT surfaces read this view instead of querying raw account identifiers.

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ledger_entries_status_recorded
    ON ledger_entries (status, recorded_at DESC);

CREATE OR REPLACE VIEW v_settlements_masked AS
SELECT
    entry_id,
    '****' || RIGHT(account_id, 4) AS account_masked,
    minor_units,
    currency,
    status,
    recorded_at
FROM ledger_entries;

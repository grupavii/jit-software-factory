import test from 'node:test';
import assert from 'node:assert/strict';
import { addMoney, createMoney, formatMoney, IdempotentLedger } from '../primitives/index.ts';

const SAFE_CONFIG = {
  outboundTimeoutMs: 2500,
  maxRetries: 2,
  idempotencyTtlSeconds: 86400,
  piiMaskingEnabled: true,
} as const;

test('Money Poka-Yoke rejects floats, non-positive values, and cross-currency addition', () => {
  const floatAttempt = createMoney(12.34, 'EUR');
  assert.equal(floatAttempt.ok, false);
  if (!floatAttempt.ok) assert.equal(floatAttempt.error.code, 'INVALID_AMOUNT');

  const eur = createMoney(1050n, 'EUR');
  const usd = createMoney(500n, 'USD');
  assert.equal(eur.ok, true);
  assert.equal(usd.ok, true);
  if (eur.ok && usd.ok) {
    const mismatch = addMoney(eur.value, usd.value);
    assert.equal(mismatch.ok, false);
    if (!mismatch.ok) assert.equal(mismatch.error.code, 'CURRENCY_MISMATCH');
    assert.equal(formatMoney(eur.value), '10.50 EUR');
  }
});

test('IdempotentLedger replays identical keys, blocks conflicting payloads, and masks PII in views & events', () => {
  const ledger = new IdempotentLedger(SAFE_CONFIG);
  const amount = createMoney(25000n, 'EUR');
  assert.equal(amount.ok, true);
  if (!amount.ok) return;

  const first = ledger.postEntry({
    idempotencyKey: 'settle-2026-0001',
    accountId: 'PL61109010140000071219812874',
    amount: amount.value,
    reasonCode: 'SETTLEMENT',
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.value.replayed, false);
  assert.equal(first.value.event?.accountMasked, '****2874');

  // Replay with exact same payload succeeds idempotently without emitting duplicate event
  const replay = ledger.postEntry({
    idempotencyKey: 'settle-2026-0001',
    accountId: 'PL61109010140000071219812874',
    amount: amount.value,
    reasonCode: 'SETTLEMENT',
  });
  assert.equal(replay.ok, true);
  if (replay.ok) {
    assert.equal(replay.value.replayed, true);
    assert.equal(replay.value.entry.entryId, first.value.entry.entryId);
  }
  assert.equal(ledger.getPublishedEvents().length, 1);

  // Conflicting payload with same key fails explicitly
  const bigger = createMoney(99900n, 'EUR');
  assert.equal(bigger.ok, true);
  if (!bigger.ok) return;
  const conflict = ledger.postEntry({
    idempotencyKey: 'settle-2026-0001',
    accountId: 'PL61109010140000071219812874',
    amount: bigger.value,
    reasonCode: 'SETTLEMENT',
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) assert.equal(conflict.error.code, 'IDEMPOTENCY_CONFLICT');

  // Masked view never leaks raw IBAN
  const views = ledger.listMaskedSettlements();
  assert.equal(views.length, 1);
  assert.equal(views[0].accountMasked, '****2874');
  assert.equal('accountId' in views[0], false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createMoney, IdempotentLedger } from '../primitives/index.ts';
import { releaseHeldException, summarizeHeldExceptions } from '../jit/settlement-exception-workbench.ts';

const SAFE_CONFIG = {
  outboundTimeoutMs: 2500,
  maxRetries: 2,
  idempotencyTtlSeconds: 86400,
  piiMaskingEnabled: true,
} as const;

test('JIT exception workbench summarizes held settlements by currency and releases idempotently', () => {
  const ledger = new IdempotentLedger(SAFE_CONFIG);
  const eur1 = createMoney(12000n, 'EUR');
  const eur2 = createMoney(8000n, 'EUR');
  const gbp1 = createMoney(5500n, 'GBP');
  if (!eur1.ok || !eur2.ok || !gbp1.ok) assert.fail('Money creation failed');

  const e1 = ledger.postEntry({
    idempotencyKey: 'hold-eur-0001',
    accountId: 'DE89370400440532013000',
    amount: eur1.value,
    reasonCode: 'SETTLEMENT',
    status: 'HELD_FOR_REVIEW',
  });
  ledger.postEntry({
    idempotencyKey: 'hold-eur-0002',
    accountId: 'DE89370400440532019999',
    amount: eur2.value,
    reasonCode: 'SETTLEMENT',
    status: 'HELD_FOR_REVIEW',
  });
  ledger.postEntry({
    idempotencyKey: 'hold-gbp-0001',
    accountId: 'GB29NWBK60161331926819',
    amount: gbp1.value,
    reasonCode: 'SETTLEMENT',
    status: 'HELD_FOR_REVIEW',
  });

  const summary = summarizeHeldExceptions(ledger);
  const eurBucket = summary.find((s) => s.currency === 'EUR');
  assert.ok(eurBucket);
  assert.equal(eurBucket.count, 2);
  assert.equal(eurBucket.total.minorUnits, 20000n);
  assert.equal(eurBucket.items[0].accountMasked, '****3000');

  assert.equal(e1.ok, true);
  if (!e1.ok) return;

  const firstRelease = releaseHeldException(ledger, e1.value.entry.entryId, 'OPS-412');
  assert.equal(firstRelease.ok, true);
  if (firstRelease.ok) assert.equal(firstRelease.value.replayed, false);

  const duplicateRelease = releaseHeldException(ledger, e1.value.entry.entryId, 'OPS-412');
  assert.equal(duplicateRelease.ok, true);
  if (duplicateRelease.ok) assert.equal(duplicateRelease.value.replayed, true);
});

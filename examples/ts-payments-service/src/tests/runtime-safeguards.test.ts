import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createMoney, IdempotentLedger } from '../primitives/index.ts';

test('live runtime.json enforces timeouts, retries, idempotency TTL, and PII masking', () => {
  const cfgPath = resolve(import.meta.dirname, '../../config/runtime.json');
  const runtimeConfig = JSON.parse(readFileSync(cfgPath, 'utf8'));

  assert.ok(runtimeConfig.outboundTimeoutMs > 0 && runtimeConfig.outboundTimeoutMs <= 10_000);
  assert.ok(runtimeConfig.maxRetries >= 1 && runtimeConfig.maxRetries <= 3);
  assert.ok(runtimeConfig.idempotencyTtlSeconds >= 86_400);
  assert.equal(runtimeConfig.piiMaskingEnabled, true);

  // Verify live ledger rejects writes if piiMaskingEnabled is flipped off
  const unsafeLedger = new IdempotentLedger({ ...runtimeConfig, piiMaskingEnabled: false });
  const amount = createMoney(1000n, 'EUR');
  assert.equal(amount.ok, true);
  if (!amount.ok) return;

  const rejected = unsafeLedger.postEntry({
    idempotencyKey: 'unsafe-write-001',
    accountId: 'PL61109010140000071219812874',
    amount: amount.value,
    reasonCode: 'SETTLEMENT',
  });
  assert.equal(rejected.ok, false);
  if (!rejected.ok) assert.equal(rejected.error.code, 'SAFEGUARD_VIOLATION');
});

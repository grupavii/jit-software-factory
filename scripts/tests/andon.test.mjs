import test from 'node:test';
import assert from 'node:assert/strict';
import { lintMigrationSql } from '../andon/check-migrations.mjs';
import { compareAsyncSchema, validateAsyncSchemaStructure } from '../andon/check-contracts.mjs';
import { validateSpringBootYaml, validateTsRuntimeConfig } from '../andon/check-config-guards.mjs';

test('migration linter accepts safe Expand-Contract SQL and blocks locking/destructive DDL', () => {
  const safeSql = `
    CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_safe ON ledger_entries (status);
    ALTER TABLE ledger_entries ADD COLUMN notes VARCHAR(120);
  `;
  assert.deepEqual(lintMigrationSql('V003__add_safe_notes.sql', safeSql), []);

  const unsafeSql = `
    CREATE INDEX idx_locking ON ledger_entries (account_id);
    ALTER TABLE ledger_entries ALTER COLUMN currency TYPE VARCHAR(10);
    ALTER TABLE ledger_entries ADD CONSTRAINT chk_pos CHECK (minor_units > 0);
    ALTER TABLE ledger_entries DROP COLUMN reason_code;
  `;
  const violations = lintMigrationSql('V004__unsafe.sql', unsafeSql);
  assert.equal(violations.length, 4);
});

test('async schema guard allows additive optional fields and catches renames, removals, floats, and PII', () => {
  const baseline = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    required: ['eventId', 'accountMasked'],
    properties: {
      eventId: { type: 'string' },
      accountMasked: { type: 'string' },
    },
  };

  const additive = structuredClone(baseline);
  additive.properties.traceId = { type: 'string' };
  assert.deepEqual(compareAsyncSchema('settlement.v1.schema.json', baseline, additive), []);

  const breaking = structuredClone(baseline);
  breaking.properties.maskedAccount = breaking.properties.accountMasked;
  delete breaking.properties.accountMasked;
  assert.ok(compareAsyncSchema('settlement.v1.schema.json', baseline, breaking).length > 0);

  const badPiiAndFloat = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    required: ['iban', 'amount'],
    properties: {
      iban: { type: 'string' },
      amount: { type: 'number' },
    },
  };
  assert.equal(validateAsyncSchemaStructure('bad.v1.schema.json', badPiiAndFloat).length, 2);
});

test('config guard catches disabled TS safeguards and Spring Boot 4 virtual-thread pool trap', () => {
  assert.deepEqual(
    validateTsRuntimeConfig({
      outboundTimeoutMs: 2500,
      maxRetries: 2,
      idempotencyTtlSeconds: 86400,
      piiMaskingEnabled: true,
    }),
    []
  );

  assert.equal(
    validateTsRuntimeConfig({
      outboundTimeoutMs: 0,
      maxRetries: 10,
      idempotencyTtlSeconds: 60,
      piiMaskingEnabled: false,
    }).length,
    4
  );

  const trappedYaml = `
spring:
  threads:
    virtual:
      enabled: true
  task:
    execution:
      pool:
        max-size: 32
payments:
  safeguards:
    outbound-timeout-ms: 2500
    max-retries: 2
    pii-masking-enabled: true
`;
  const yamlViolations = validateSpringBootYaml(trappedYaml);
  assert.equal(yamlViolations.length, 2);
  assert.match(yamlViolations[0], /orphaned Spring Boot 4 config/i);
});

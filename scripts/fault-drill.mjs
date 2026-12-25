#!/usr/bin/env node
/**
 * Step 3 Exit Gate — 3-Fault Injection Drill
 *
 * Injects three intentional defects into in-memory copies of real repository
 * artifacts and asserts that the deterministic Andon Cord halts every single one
 * with an explicit diagnostic before a human reviewer gets pinged.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compareAsyncSchema } from './andon/check-contracts.mjs';
import { validateSpringBootYaml, validateTsRuntimeConfig } from './andon/check-config-guards.mjs';
import { lintMigrationSql } from './andon/check-migrations.mjs';

const repoRoot = resolve(process.cwd());

const drills = [
  {
    name: 'Fault 1 — Breaking async event rename (accountMasked -> maskedAccount)',
    run() {
      const schemaPath = resolve(repoRoot, 'contracts/async/settlement-posted.v1.schema.json');
      const baseline = JSON.parse(readFileSync(schemaPath, 'utf8'));
      const mutated = structuredClone(baseline);
      mutated.properties.maskedAccount = mutated.properties.accountMasked;
      delete mutated.properties.accountMasked;
      mutated.required = mutated.required.map((f) => (f === 'accountMasked' ? 'maskedAccount' : f));

      return compareAsyncSchema('settlement-posted.v1.schema.json', baseline, mutated);
    },
  },
  {
    name: 'Fault 2 — Runtime safeguard regression (TS masking off + Spring Boot 4 virtual-thread pool trap)',
    run() {
      const tsConfig = JSON.parse(
        readFileSync(resolve(repoRoot, 'examples/ts-payments-service/config/runtime.json'), 'utf8')
      );
      tsConfig.piiMaskingEnabled = false;
      tsConfig.outboundTimeoutMs = 0;

      const springYaml =
        readFileSync(
          resolve(repoRoot, 'examples/spring-boot-payments-service/src/main/resources/application.yml'),
          'utf8'
        ).replace('concurrency-limit: 32', 'concurrency-limit: -1') +
        '\nspring.task.execution.pool.max-size: 32\n';

      return [
        ...validateTsRuntimeConfig(tsConfig, 'runtime.json (fault-injected)'),
        ...validateSpringBootYaml(springYaml, 'application.yml (fault-injected)'),
      ];
    },
  },
  {
    name: 'Fault 3 — Table-locking & destructive SQL migration outside Expand-Contract',
    run() {
      const badMigration = `
        CREATE INDEX idx_ledger_account_blocking ON ledger_entries (account_id);
        ALTER TABLE ledger_entries ALTER COLUMN currency TYPE VARCHAR(10);
        ALTER TABLE ledger_entries DROP COLUMN reason_code;
      `;
      return lintMigrationSql('V003__fault_drill_bad_migration.sql', badMigration);
    },
  },
];

let allCaught = true;
console.log('Running Step 3 Exit Gate — 3-Fault Andon Cord Drill...\n');

for (const drill of drills) {
  const violations = drill.run();
  if (violations.length === 0) {
    allCaught = false;
    console.error(`[FAIL] ${drill.name}`);
    console.error('  Expected Andon Cord to halt, but check passed silently!');
  } else {
    console.log(`[CAUGHT] ${drill.name}`);
    for (const v of violations) {
      console.log(`  -> ${v}`);
    }
  }
}

if (!allCaught) {
  console.error('\nFault-injection drill FAILED: at least one defect bypassed the Andon Cord.');
  process.exit(1);
}

console.log('\nFault-injection drill PASSED: all 3 injected faults were caught deterministically.');

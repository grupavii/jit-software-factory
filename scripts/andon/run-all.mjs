#!/usr/bin/env node
import { resolve } from 'node:path';
import { checkMigrationsDir } from './check-migrations.mjs';
import { checkContractsDir } from './check-contracts.mjs';
import { checkBoundaries } from './check-boundaries.mjs';
import { checkConfigGuards } from './check-config-guards.mjs';

const repoRoot = resolve(process.argv[2] ?? process.cwd());
const started = performance.now();

const checks = [
  { name: 'migrations', run: () => checkMigrationsDir(resolve(repoRoot, 'db', 'migration')) },
  { name: 'contracts', run: () => checkContractsDir(resolve(repoRoot, 'contracts')) },
  { name: 'boundaries', run: () => checkBoundaries(repoRoot) },
  { name: 'config-guards', run: () => checkConfigGuards(repoRoot) },
];

let failedCount = 0;

for (const check of checks) {
  const t0 = performance.now();
  const violations = check.run();
  const ms = Math.round(performance.now() - t0);
  if (violations.length > 0) {
    failedCount++;
    console.error(`[ANDON:${check.name.toUpperCase()}] PULL THE CORD (${ms}ms):`);
    for (const v of violations) {
      console.error(`  - ${v}`);
    }
  } else {
    console.log(`[ANDON:${check.name.toUpperCase()}] PASS (${ms}ms)`);
  }
}

const totalMs = Math.round(performance.now() - started);
if (failedCount > 0) {
  console.error(`\nAndon Cord halted the line: ${failedCount}/${checks.length} checks failed in ${totalMs}ms.`);
  process.exit(1);
}

console.log(`\nAndon Cord clear: ${checks.length}/${checks.length} deterministic gates passed in ${totalMs}ms.`);

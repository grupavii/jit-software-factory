import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyLane, countLogicLines, evaluateWipSlot } from '../pull-gate-lib.mjs';

test('slot-based WIP allows oldest WIP_LIMIT PRs to drain the queue and blocks newer overflow PRs', () => {
  const openPrs = [
    { number: 10, isDraft: false, createdAt: '2026-12-20T09:00:00Z' },
    { number: 11, isDraft: false, createdAt: '2026-12-20T10:00:00Z' },
    { number: 12, isDraft: true, createdAt: '2026-12-20T10:30:00Z' }, // drafts do not consume slots
    { number: 13, isDraft: false, createdAt: '2026-12-20T11:00:00Z' },
  ];

  // Queue cap = 2: PR #10 and #11 stay unblocked so review fixes can merge; PR #13 must wait.
  assert.equal(evaluateWipSlot({ openPrs, currentPrNumber: 10, wipLimit: 2 }).allowed, true);
  assert.equal(evaluateWipSlot({ openPrs, currentPrNumber: 11, wipLimit: 2 }).allowed, true);
  assert.equal(evaluateWipSlot({ openPrs, currentPrNumber: 13, wipLimit: 2 }).allowed, false);

  // Hotfix bypasses WIP cap while staying auditable
  const hotfix = evaluateWipSlot({ openPrs, currentPrNumber: 13, wipLimit: 2, isHotfix: true });
  assert.equal(hotfix.allowed, true);
  assert.equal(hotfix.bypassedByHotfix, true);
});

test('Heijunka logic line counter excludes lockfiles, snapshots, fixtures, and binary diffs', () => {
  const numstat = [
    '42\t8\texamples/ts-payments-service/src/jit/settlement-exception-workbench.ts',
    '1200\t400\tpackage-lock.json',
    '500\t0\texamples/ts-payments-service/fixtures/sample-batch.json',
    '80\t20\tsnapshot.snap',
    '-\t-\tassets/diagram.png',
  ].join('\n');

  const result = countLogicLines(numstat);
  assert.equal(result.total, 50);
  assert.equal(result.countedFiles.length, 1);
  assert.equal(result.excludedFiles.length, 4);
});

test('Two-lane classifier routes reversible Golden Path changes to Green Lane and boundary edits to Red Lane', () => {
  const green = classifyLane([
    'examples/ts-payments-service/src/jit/settlement-exception-workbench.ts',
    'examples/ts-payments-service/src/tests/jit-workbench.test.ts',
  ]);
  assert.equal(green.lane, 'green');
  assert.equal(green.label, 'lane:green');

  const redMigration = classifyLane([
    'examples/ts-payments-service/src/jit/settlement-exception-workbench.ts',
    'db/migration/V003__add_index.sql',
  ]);
  assert.equal(redMigration.lane, 'red');
  assert.equal(redMigration.label, 'lane:red-owner-required');
  assert.equal(redMigration.matchedBoundaries[0].boundary, 'database-migrations');

  const redGuardrail = classifyLane(['.agents/skills/db-migrations/SKILL.md']);
  assert.equal(redGuardrail.lane, 'red');
  assert.equal(redGuardrail.matchedBoundaries[0].boundary, 'agent-guardrails');

  const redRuntime = classifyLane(['examples/spring-boot-payments-service/src/main/resources/application.yml']);
  assert.equal(redRuntime.lane, 'red');
  assert.equal(redRuntime.matchedBoundaries[0].boundary, 'runtime-safeguard-config');
});

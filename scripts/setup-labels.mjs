#!/usr/bin/env node
/**
 * Creates or updates the three required Pull Gate labels in the current GitHub repo via `gh`.
 */
import { execFileSync } from 'node:child_process';

const LABELS = [
  {
    name: 'lane:green',
    color: '0E8A16',
    description: 'Reversible change inside Golden Path with green Andon Cord',
  },
  {
    name: 'lane:red-owner-required',
    color: 'B60205',
    description: 'Touches an irreversible boundary; requires named CODEOWNERS sign-off',
  },
  {
    name: 'hotfix',
    color: 'D93F0B',
    description: 'Audited emergency production fix bypassing WIP queue and batch caps',
  },
];

for (const label of LABELS) {
  execFileSync(
    'gh',
    ['label', 'create', label.name, '--color', label.color, '--description', label.description, '--force'],
    { stdio: 'inherit' }
  );
}

console.log('Pull Gate labels synced successfully.');

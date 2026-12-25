#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { classifyLane, countLogicLines, evaluateWipSlot } from './pull-gate-lib.mjs';

function parseArgs(argv) {
  const args = {
    base: process.env.BASE_REF ? `origin/${process.env.BASE_REF}` : 'HEAD~1',
    pr: process.env.PR_NUM ? Number(process.env.PR_NUM) : null,
    wipLimit: Number(process.env.WIP_LIMIT ?? 6),
    maxLogicLines: Number(process.env.MAX_LOGIC_LINES ?? 350),
    isHotfix: process.env.IS_HOTFIX === 'true',
    applyGithubLabels: false,
  };

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--base' && argv[i + 1]) args.base = argv[++i];
    else if (arg === '--pr' && argv[i + 1]) args.pr = Number(argv[++i]);
    else if (arg === '--wip-limit' && argv[i + 1]) args.wipLimit = Number(argv[++i]);
    else if (arg === '--max-lines' && argv[i + 1]) args.maxLogicLines = Number(argv[++i]);
    else if (arg === '--hotfix') args.isHotfix = true;
    else if (arg === '--apply-github-labels') args.applyGithubLabels = true;
  }
  return args;
}

function runGit(gitArgs) {
  return execFileSync('git', gitArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function resolveDiffRange(base) {
  try {
    runGit(['rev-parse', '--verify', base]);
    return `${base}...HEAD`;
  } catch {
    return null;
  }
}

function main() {
  const args = parseArgs(process.argv);
  let failed = false;

  // 1. Slot-based WIP check (when OPEN_PRS_JSON is provided by CI)
  if (process.env.OPEN_PRS_JSON) {
    const openPrs = JSON.parse(process.env.OPEN_PRS_JSON);
    const wip = evaluateWipSlot({
      openPrs,
      currentPrNumber: args.pr,
      wipLimit: args.wipLimit,
      isHotfix: args.isHotfix,
    });
    console.log(`[WIP] ${wip.reason}`);
    if (!wip.allowed) {
      console.error(`::error::${wip.reason}`);
      failed = true;
    }
  } else {
    console.log(`[WIP] Local dry-run (pass OPEN_PRS_JSON in CI to enforce slot cap of ${args.wipLimit}).`);
  }

  // 2. Heijunka batch-size check
  const range = resolveDiffRange(args.base);
  const numstat = range
    ? runGit(['diff', '--numstat', range])
    : runGit(['diff', '--numstat', 'HEAD']);
  const changedNamesRaw = range
    ? runGit(['diff', '--name-only', range])
    : runGit(['diff', '--name-only', 'HEAD']);

  const { total, excludedFiles } = countLogicLines(numstat);
  console.log(
    `[Heijunka] Logic diff size: ${total} lines (limit: ${args.maxLogicLines}, excluded files: ${excludedFiles.length})`
  );
  if (!args.isHotfix && total > args.maxLogicLines) {
    const msg = `PR exceeds Heijunka batch cap (${total} > ${args.maxLogicLines} logic lines). Split into single-concern diffs.`;
    console.error(`::error::${msg}`);
    failed = true;
  }

  // 3. Two-lane routing
  const changedFiles = changedNamesRaw.split(/\r?\n/).filter(Boolean);
  const routing = classifyLane(changedFiles);
  if (routing.lane === 'red') {
    const details = routing.matchedBoundaries.map((m) => `${m.file} (${m.boundary})`).join(', ');
    console.log(`[Lane] RED LANE (${routing.label}): irreversible boundary touched -> ${details}`);
  } else {
    console.log(`[Lane] GREEN LANE (${routing.label}): reversible scope inside Golden Path.`);
  }

  if (args.applyGithubLabels && args.pr) {
    try {
      execFileSync(
        'gh',
        ['pr', 'edit', String(args.pr), '--add-label', routing.label, '--remove-label', routing.removeLabel],
        { stdio: 'inherit' }
      );
    } catch (err) {
      console.warn(`[Lane] Warning: could not update PR labels via gh (${err.message}).`);
    }
  }

  if (failed) {
    process.exit(1);
  }
}

main();

#!/usr/bin/env node
/**
 * Step 0 & Step 5 — JIT Flow Metrics Collector
 *
 * Computes real flow and quality signals from Git history (no external deps):
 * - Batch size distribution (p50 / p90 logic lines per commit, excluding lockfiles/fixtures)
 * - 14-day rework / churn proxy (lines modified in files touched again within 14 days, or reverts)
 * - Optional GitHub PR metrics via `gh` (--github): median time-to-first-review & open non-draft WIP
 */
import { execFileSync } from 'node:child_process';
import { isExcludedFromHeijunka } from './pull-gate-lib.mjs';

function parseArgs(argv) {
  const args = { days: 30, includeGithub: false, baseBranch: 'main' };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--days' && argv[i + 1]) args.days = Number(argv[++i]);
    else if (argv[i] === '--github') args.includeGithub = true;
    else if (argv[i] === '--base' && argv[i + 1]) args.baseBranch = argv[++i];
  }
  return args;
}

function percentile(sortedNumbers, p) {
  if (sortedNumbers.length === 0) return 0;
  const idx = Math.min(sortedNumbers.length - 1, Math.ceil((p / 100) * sortedNumbers.length) - 1);
  return sortedNumbers[idx];
}

function collectGitMetrics(days) {
  let raw = '';
  try {
    raw = execFileSync(
      'git',
      ['log', `--since=${days}.days`, '--no-merges', '--numstat', '--format=@@@%H|%ct|%s'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
  } catch {
    return { commits: 0, p50Lines: 0, p90Lines: 0, reworkRatePct: 0, revertCount: 0 };
  }

  const commits = [];
  let current = null;

  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('@@@')) {
      if (current) commits.push(current);
      const [hash, ts, ...subjectParts] = line.slice(3).split('|');
      current = {
        hash,
        timestamp: Number(ts),
        subject: subjectParts.join('|'),
        logicLines: 0,
        files: new Map(),
      };
    } else if (current && line.trim()) {
      const parts = line.split('\t');
      if (parts.length >= 3 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
        const filePath = parts.slice(2).join('\t').replaceAll('\\', '/');
        if (!isExcludedFromHeijunka(filePath)) {
          const lines = Number(parts[0]) + Number(parts[1]);
          current.logicLines += lines;
          current.files.set(filePath, (current.files.get(filePath) ?? 0) + lines);
        }
      }
    }
  }
  if (current) commits.push(current);

  if (commits.length === 0) {
    return { commits: 0, p50Lines: 0, p90Lines: 0, reworkRatePct: 0, revertCount: 0 };
  }

  // Chronological order (oldest -> newest)
  commits.reverse();

  const batchSizes = commits.map((c) => c.logicLines).sort((a, b) => a - b);
  const FOURTEEN_DAYS_SEC = 14 * 24 * 60 * 60;
  const lastTouchByFile = new Map();
  let totalLogicLines = 0;
  let reworkLines = 0;
  let revertCount = 0;

  for (const commit of commits) {
    const isRevert = /^revert\b/i.test(commit.subject);
    if (isRevert) revertCount++;

    for (const [file, lines] of commit.files.entries()) {
      totalLogicLines += lines;
      const prevTs = lastTouchByFile.get(file);
      if (isRevert || (prevTs !== undefined && commit.timestamp - prevTs <= FOURTEEN_DAYS_SEC)) {
        reworkLines += lines;
      }
      lastTouchByFile.set(file, commit.timestamp);
    }
  }

  const reworkRatePct = totalLogicLines > 0 ? Number(((reworkLines / totalLogicLines) * 100).toFixed(1)) : 0;

  return {
    commits: commits.length,
    p50Lines: percentile(batchSizes, 50),
    p90Lines: percentile(batchSizes, 90),
    reworkRatePct,
    revertCount,
  };
}

function collectGithubPrMetrics(baseBranch) {
  try {
    const openJson = execFileSync(
      'gh',
      ['pr', 'list', '--state', 'open', '--base', baseBranch, '--limit', '100', '--json', 'number,isDraft,createdAt'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const openPrs = JSON.parse(openJson).filter((p) => !p.isDraft);

    const closedJson = execFileSync(
      'gh',
      ['pr', 'list', '--state', 'merged', '--base', baseBranch, '--limit', '50', '--json', 'createdAt,reviews'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const mergedPrs = JSON.parse(closedJson);
    const reviewWaitsHrs = [];

    for (const pr of mergedPrs) {
      const created = new Date(pr.createdAt).getTime();
      const firstReview = (pr.reviews ?? [])
        .map((r) => new Date(r.submittedAt).getTime())
        .filter((t) => Number.isFinite(t) && t >= created)
        .sort((a, b) => a - b)[0];
      if (firstReview) {
        reviewWaitsHrs.push(Number(((firstReview - created) / 3_600_000).toFixed(2)));
      }
    }
    reviewWaitsHrs.sort((a, b) => a - b);

    return {
      openNonDraftWip: openPrs.length,
      mergedSampled: mergedPrs.length,
      medianFirstReviewHrs: percentile(reviewWaitsHrs, 50),
      p90FirstReviewHrs: percentile(reviewWaitsHrs, 90),
    };
  } catch (err) {
    return { error: `gh CLI unavailable or not authenticated (${err.message.trim()})` };
  }
}

const args = parseArgs(process.argv);
const gitStats = collectGitMetrics(args.days);

console.log(`=== JIT Flow Telemetry (last ${args.days} days) ===`);
console.log(`Commits analyzed (non-merge): ${gitStats.commits}`);
console.log(`Batch size (logic lines):     p50=${gitStats.p50Lines}  p90=${gitStats.p90Lines}  (healthy: p50<150, p90<350)`);
console.log(`14-day rework / churn proxy:  ${gitStats.reworkRatePct}%  (reverts: ${gitStats.revertCount})`);

if (args.includeGithub) {
  const ghStats = collectGithubPrMetrics(args.baseBranch);
  if (ghStats.error) {
    console.log(`GitHub PR metrics:            skipped (${ghStats.error})`);
  } else {
    console.log(`Open non-draft PR WIP:        ${ghStats.openNonDraftWip}`);
    console.log(
      `Time to first review (hrs):   p50=${ghStats.medianFirstReviewHrs}h  p90=${ghStats.p90FirstReviewHrs}h (n=${ghStats.mergedSampled})`
    );
  }
} else {
  console.log('Tip: pass --github to include live GitHub PR WIP and time-to-first-review via gh CLI.');
}

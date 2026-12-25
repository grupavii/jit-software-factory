// Pure, zero-dependency Pull Gate logic (Step 4: WIP cap, Heijunka batch cap, Green/Red lane routing).

export const HEIJUNKA_EXCLUDED_PATTERNS = [
  /(^|\/)package-lock\.json$/,
  /(^|\/)pnpm-lock\.yaml$/,
  /(^|\/)yarn\.lock$/,
  /(^|\/)gradle\.lockfile$/,
  /\.snap$/,
  /(^|\/)fixtures\//,
  /(^|\/)gradle\/wrapper\//,
  /(^|\/)gradlew(\.bat)?$/,
];

export const RED_LANE_PATTERNS = [
  { name: 'database-migrations', regex: /(^|\/)db\/migration\// },
  { name: 'external-contracts', regex: /(^|\/)contracts\// },
  { name: 'terraform-iac', regex: /(^|\/)terraform\// },
  { name: 'security-boundaries', regex: /(^|\/)security\// },
  { name: 'github-guardrails', regex: /^\.github\// },
  { name: 'agent-guardrails', regex: /^\.agents\// },
  { name: 'root-agent-rules', regex: /^AGENTS\.md$/ },
  { name: 'andon-cord-scripts', regex: /^scripts\/andon\// },
  { name: 'pull-gate-scripts', regex: /^scripts\/pull-gate/ },
  { name: 'boundary-map', regex: /^docs\/BOUNDARY-MAP\.md$/ },
  { name: 'runtime-safeguard-config', regex: /(^|\/)(config\/runtime\.json|application\.ya?ml)$/ },
  { name: 'build-definitions', regex: /(^|\/)(build\.gradle(\.kts)?|settings\.gradle(\.kts)?|pom\.xml|package\.json)$/ },
];

/**
 * Slot-based Pull WIP check.
 * Oldest `wipLimit` non-draft PRs keep their slots so review fixes can merge and drain the queue.
 * Newer PRs beyond the cap are blocked until older slots clear (unless `isHotfix` is true).
 */
export function evaluateWipSlot({ openPrs, currentPrNumber, wipLimit, isHotfix = false }) {
  const nonDraft = [...openPrs]
    .filter((pr) => !pr.isDraft)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const activeSlots = nonDraft.slice(0, wipLimit);
  const openCount = nonDraft.length;

  if (isHotfix) {
    return {
      allowed: true,
      bypassedByHotfix: true,
      openCount,
      wipLimit,
      slotPosition: nonDraft.findIndex((pr) => pr.number === currentPrNumber) + 1,
      reason: `Hotfix bypass active (open non-draft PRs: ${openCount}/${wipLimit}).`,
    };
  }

  // If currentPrNumber is not in openPrs (e.g. local dry-run before opening PR),
  // allow only if openCount < wipLimit.
  const index = nonDraft.findIndex((pr) => pr.number === currentPrNumber);
  if (index === -1) {
    const allowed = openCount < wipLimit;
    return {
      allowed,
      bypassedByHotfix: false,
      openCount,
      wipLimit,
      slotPosition: openCount + 1,
      reason: allowed
        ? `WIP slot available (${openCount}/${wipLimit} open non-draft PRs).`
        : `Review WIP queue is full (${openCount}/${wipLimit}). Clear older open PRs before pulling new work.`,
    };
  }

  const inSlot = activeSlots.some((pr) => pr.number === currentPrNumber);
  return {
    allowed: inSlot,
    bypassedByHotfix: false,
    openCount,
    wipLimit,
    slotPosition: index + 1,
    reason: inSlot
      ? `PR #${currentPrNumber} holds WIP slot ${index + 1}/${wipLimit} (${openCount} open non-draft PRs).`
      : `PR #${currentPrNumber} is at queue position ${index + 1} (cap: ${wipLimit}). Clear older open PRs before pulling new work.`,
  };
}

export function isExcludedFromHeijunka(filePath) {
  const normalized = filePath.replaceAll('\\', '/');
  return HEIJUNKA_EXCLUDED_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Parse `git diff --numstat` output and sum added + removed logic lines,
 * excluding lockfiles, snapshots, fixtures, wrapper scripts, and binary files.
 */
export function countLogicLines(numstatText) {
  let total = 0;
  const countedFiles = [];
  const excludedFiles = [];

  for (const rawLine of numstatText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const [addedStr, removedStr, ...pathParts] = parts;
    const filePath = pathParts.join('\t').replaceAll('\\', '/');

    if (isExcludedFromHeijunka(filePath)) {
      excludedFiles.push(filePath);
      continue;
    }

    if (!/^\d+$/.test(addedStr) || !/^\d+$/.test(removedStr)) {
      // Binary file ("-\t-\t...")
      excludedFiles.push(filePath);
      continue;
    }

    const lines = Number(addedStr) + Number(removedStr);
    total += lines;
    countedFiles.push({ file: filePath, lines });
  }

  return { total, countedFiles, excludedFiles };
}

export function classifyLane(changedFiles) {
  const matched = [];

  for (const rawFile of changedFiles) {
    const file = rawFile.trim().replaceAll('\\', '/');
    if (!file) continue;
    for (const rule of RED_LANE_PATTERNS) {
      if (rule.regex.test(file)) {
        matched.push({ file, boundary: rule.name });
        break;
      }
    }
  }

  if (matched.length > 0) {
    return {
      lane: 'red',
      label: 'lane:red-owner-required',
      removeLabel: 'lane:green',
      matchedBoundaries: matched,
    };
  }

  return {
    lane: 'green',
    label: 'lane:green',
    removeLabel: 'lane:red-owner-required',
    matchedBoundaries: [],
  };
}

#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function walkFiles(dir, extensions, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry === 'node_modules' || entry === 'build' || entry === '.gradle') continue;
      walkFiles(full, extensions, out);
    } else if (extensions.some((ext) => entry.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

export function checkBoundaries(repoRoot) {
  const violations = [];

  // 1. Keep root AGENTS.md concise (Step 2: Just-in-Time context, not 40-page handbook)
  const agentsPath = join(repoRoot, 'AGENTS.md');
  if (existsSync(agentsPath)) {
    const lineCount = readFileSync(agentsPath, 'utf8').split(/\r?\n/).length;
    if (lineCount > 80) {
      violations.push(
        `AGENTS.md is ${lineCount} lines (cap: 80 lines). Move domain details into scoped .agents/skills/*/SKILL.md files.`
      );
    }
  } else {
    violations.push('Missing root AGENTS.md workstation rules.');
  }

  // 2. TypeScript Golden Path boundary checks
  const tsRoot = join(repoRoot, 'examples', 'ts-payments-service', 'src');
  if (existsSync(tsRoot)) {
    const primitiveFiles = walkFiles(join(tsRoot, 'primitives'), ['.ts']);
    for (const file of primitiveFiles) {
      const content = readFileSync(file, 'utf8');
      const rel = relative(repoRoot, file).replaceAll('\\', '/');
      if (/from\s+['"][^'"]*\/jit(\/|$|['"])/.test(content)) {
        violations.push(`${rel}: Durable Primitive imports from jit/ (boundary inversion forbidden).`);
      }
    }

    const jitFiles = walkFiles(join(tsRoot, 'jit'), ['.ts']);
    for (const file of jitFiles) {
      const content = readFileSync(file, 'utf8');
      const rel = relative(repoRoot, file).replaceAll('\\', '/');
      // JIT surfaces must import primitives only through ../primitives/index.ts
      const deepPrimitiveImports = content.match(/from\s+['"]\.\.\/primitives\/(?!index\.ts['"])[^'"]+['"]/g);
      if (deepPrimitiveImports) {
        violations.push(
          `${rel}: JIT surface bypasses primitives/index.ts barrel (${deepPrimitiveImports.join(', ')}).`
        );
      }
      if (/\bparseFloat\s*\(/.test(content)) {
        violations.push(`${rel}: raw parseFloat() forbidden in payment paths; use Money.fromMinorUnits().`);
      }
    }
  }

  // 3. Kotlin / Spring Boot Golden Path boundary checks
  const ktRoot = join(
    repoRoot,
    'examples',
    'spring-boot-payments-service',
    'src',
    'main',
    'kotlin'
  );
  if (existsSync(ktRoot)) {
    const ktFiles = walkFiles(ktRoot, ['.kt']);
    for (const file of ktFiles) {
      const content = readFileSync(file, 'utf8');
      const rel = relative(repoRoot, file).replaceAll('\\', '/');
      const isPrimitive = /\/primitives\//.test(rel);

      if (isPrimitive && /^\s*import\s+[\w.]+\.jit\b/m.test(content)) {
        violations.push(`${rel}: Durable Primitive Kotlin class imports from .jit package.`);
      }
      if (/\b(?:amount|minorUnits|fee|balance)\s*:\s*(?:Double|Float)\b/.test(content)) {
        violations.push(
          `${rel}: floating-point Double/Float used for monetary value. Use Money (BigDecimal + Currency).`
        );
      }
    }
  }

  return violations;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.argv[2] ?? process.cwd());
  const violations = checkBoundaries(root);
  if (violations.length > 0) {
    console.error('[ANDON:BOUNDARIES] FAILED:');
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
  }
  console.log(`[ANDON:BOUNDARIES] OK (${root})`);
}

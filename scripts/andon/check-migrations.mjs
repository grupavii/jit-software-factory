#!/usr/bin/env node
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MIGRATION_FILE_PATTERN = /^V\d+__[a-z0-9_]+\.sql$/;

/**
 * Strip line comments (-- ...) while preserving explicit Andon directives for checks.
 */
function stripSqlComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--.*$/gm, ' ');
}

export function lintMigrationSql(filename, sql) {
  const violations = [];

  if (!MIGRATION_FILE_PATTERN.test(filename)) {
    violations.push(
      `${filename}: invalid migration filename (expected V###__snake_case_description.sql).`
    );
  }

  const allowContractDrop = /--\s*andon:allow-contract-drop\s+[A-Z0-9-]+/i.test(sql);
  const cleaned = stripSqlComments(sql);
  const statements = cleaned
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    // 1. CREATE INDEX without CONCURRENTLY
    if (/^CREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(stmt) && !/\bCONCURRENTLY\b/i.test(stmt)) {
      violations.push(
        `${filename}: table-locking CREATE INDEX detected. Use CREATE INDEX CONCURRENTLY.`
      );
    }

    // 2. ALTER TABLE ... ALTER COLUMN ... TYPE (rewrites table under AccessExclusiveLock)
    if (/\bALTER\s+TABLE\b[\s\S]*\bALTER\s+COLUMN\b[\s\S]*\bTYPE\b/i.test(stmt)) {
      violations.push(
        `${filename}: locking ALTER COLUMN ... TYPE detected. Use Expand-Contract (add column, backfill, switch, contract).`
      );
    }

    // 3. ALTER TABLE ... ADD CONSTRAINT (CHECK / FOREIGN KEY) without NOT VALID
    if (
      /\bALTER\s+TABLE\b[\s\S]*\bADD\s+CONSTRAINT\b[\s\S]*\b(CHECK|FOREIGN\s+KEY)\b/i.test(stmt) &&
      !/\bNOT\s+VALID\b/i.test(stmt)
    ) {
      violations.push(
        `${filename}: ALTER TABLE ADD CONSTRAINT without NOT VALID blocks writes during full table scan.`
      );
    }

    // 4. ALTER TABLE ... ADD COLUMN ... NOT NULL without DEFAULT
    if (
      /\bALTER\s+TABLE\b[\s\S]*\bADD\s+(?:COLUMN\s+)?[\s\S]*\bNOT\s+NULL\b/i.test(stmt) &&
      !/\bDEFAULT\b/i.test(stmt)
    ) {
      violations.push(
        `${filename}: ADD COLUMN ... NOT NULL without DEFAULT fails on populated tables. Add nullable first, backfill, then validate NOT NULL.`
      );
    }

    // 5. Destructive DROP TABLE / DROP COLUMN / TRUNCATE without contract-phase approval directive
    if (!allowContractDrop && (/\bDROP\s+TABLE\b/i.test(stmt) || /\bDROP\s+COLUMN\b/i.test(stmt) || /\bTRUNCATE\b/i.test(stmt))) {
      violations.push(
        `${filename}: destructive DROP/TRUNCATE detected without Expand-Contract directive (-- andon:allow-contract-drop TICKET-ID).`
      );
    }
  }

  return violations;
}

export function checkMigrationsDir(dirPath) {
  if (!existsSync(dirPath)) {
    return [`Migration directory not found: ${dirPath}`];
  }

  const files = readdirSync(dirPath)
    .filter((name) => name.endsWith('.sql'))
    .sort();

  if (files.length === 0) {
    return [`No SQL migrations found in ${dirPath}`];
  }

  const violations = [];
  for (const file of files) {
    const sql = readFileSync(join(dirPath, file), 'utf8');
    violations.push(...lintMigrationSql(file, sql));
  }
  return violations;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = resolve(process.argv[2] ?? 'db/migration');
  const violations = checkMigrationsDir(dir);
  if (violations.length > 0) {
    console.error('[ANDON:MIGRATIONS] FAILED:');
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
  }
  console.log(`[ANDON:MIGRATIONS] OK (${dir})`);
}

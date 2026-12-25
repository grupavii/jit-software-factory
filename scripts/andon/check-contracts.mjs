#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MONETARY_FIELD_NAMES = new Set([
  'minorunits',
  'amount',
  'fee',
  'price',
  'balance',
  'totalamount',
]);

const FORBIDDEN_RAW_PII_FIELDS = new Set([
  'iban',
  'pan',
  'cardnumber',
  'ssn',
  'pesel',
  'email',
  'rawaccount',
  'accountnumber',
]);

function walkSchemaProperties(schema, pathPrefix = '', violations = []) {
  const props = schema?.properties;
  if (!props || typeof props !== 'object') return violations;

  for (const [key, def] of Object.entries(props)) {
    const fullPath = pathPrefix ? `${pathPrefix}.${key}` : key;
    const lowerKey = key.toLowerCase();

    if (FORBIDDEN_RAW_PII_FIELDS.has(lowerKey)) {
      violations.push(
        `Async contract exposes raw PII field "${fullPath}". Use an opaque token or masked field instead.`
      );
    }

    if (MONETARY_FIELD_NAMES.has(lowerKey) && def?.type === 'number') {
      violations.push(
        `Monetary field "${fullPath}" uses IEEE-754 "number". Use integer minorUnits or { minorUnits: integer, currency: string }.`
      );
    }

    if (def?.type === 'object') {
      walkSchemaProperties(def, fullPath, violations);
    }
  }
  return violations;
}

export function validateAsyncSchemaStructure(filename, schema) {
  const violations = [];
  if (!schema || typeof schema !== 'object') {
    return [`${filename}: schema must be a JSON object.`];
  }
  if (!schema.$schema) {
    violations.push(`${filename}: missing "$schema" declaration.`);
  }
  if (!Array.isArray(schema.required) || schema.required.length === 0) {
    violations.push(`${filename}: must declare non-empty "required" fields.`);
  }
  if (!schema.properties || typeof schema.properties !== 'object') {
    violations.push(`${filename}: missing "properties" map.`);
  } else {
    violations.push(...walkSchemaProperties(schema, filename));
  }
  return violations;
}

/**
 * Compare a candidate async JSON schema against its baseline (same major version)
 * to catch breaking field removals, renames, type shifts, or new required fields.
 */
export function compareAsyncSchema(filename, baseline, candidate) {
  const violations = [];
  const baseProps = baseline?.properties ?? {};
  const candProps = candidate?.properties ?? {};

  for (const [field, baseDef] of Object.entries(baseProps)) {
    if (!(field in candProps)) {
      violations.push(
        `${filename}: breaking change — published field "${field}" was removed or renamed. Bump major schema version instead.`
      );
      continue;
    }
    const candDef = candProps[field];
    if (baseDef.type && candDef.type && baseDef.type !== candDef.type) {
      violations.push(
        `${filename}: breaking change — field "${field}" changed type from "${baseDef.type}" to "${candDef.type}".`
      );
    }
    if (baseDef.type === 'object' && candDef.type === 'object') {
      violations.push(...compareAsyncSchema(`${filename}#${field}`, baseDef, candDef));
    }
  }

  const baseReq = new Set(baseline?.required ?? []);
  const candReq = new Set(candidate?.required ?? []);

  for (const reqField of baseReq) {
    if (!candReq.has(reqField)) {
      violations.push(
        `${filename}: breaking change — required field "${reqField}" was dropped from "required".`
      );
    }
  }
  for (const reqField of candReq) {
    if (!baseReq.has(reqField)) {
      violations.push(
        `${filename}: breaking change — new required field "${reqField}" added without bumping major version.`
      );
    }
  }

  return violations;
}

export function validateSyncOpenApi(filename, yamlText) {
  const violations = [];
  if (!/^openapi:\s*3\./m.test(yamlText)) {
    violations.push(`${filename}: missing OpenAPI 3.x header.`);
  }
  if (!/^paths:/m.test(yamlText)) {
    violations.push(`${filename}: missing top-level "paths:" section.`);
  }
  if (/post:/m.test(yamlText) && !/Idempotency-Key/i.test(yamlText)) {
    violations.push(`${filename}: write endpoint missing Idempotency-Key header contract.`);
  }
  if (/minorUnits:\s*\r?\n\s+type:\s*number\b/m.test(yamlText)) {
    violations.push(`${filename}: minorUnits must use type: integer, never floating-point number.`);
  }
  return violations;
}

function readBaselineFileFromGit(baseRef, repoRelPath) {
  try {
    const normalized = repoRelPath.replaceAll('\\', '/');
    const content = execFileSync('git', ['show', `${baseRef}:${normalized}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return JSON.parse(content);
  } catch {
    return null;
  }
}

export function checkContractsDir(contractsRoot, { baseRef = process.env.ANDON_BASE_REF || '' } = {}) {
  const violations = [];
  const asyncDir = join(contractsRoot, 'async');
  const syncDir = join(contractsRoot, 'sync');

  if (!existsSync(asyncDir)) {
    violations.push(`Missing async contracts directory: ${asyncDir}`);
  } else {
    const files = readdirSync(asyncDir).filter((f) => f.endsWith('.json')).sort();
    if (files.length === 0) violations.push(`No JSON Schema files found in ${asyncDir}`);

    for (const file of files) {
      const fullPath = join(asyncDir, file);
      let candidate;
      try {
        candidate = JSON.parse(readFileSync(fullPath, 'utf8'));
      } catch (err) {
        violations.push(`${file}: invalid JSON (${err.message})`);
        continue;
      }

      violations.push(...validateAsyncSchemaStructure(file, candidate));

      if (baseRef) {
        const relPath = relative(process.cwd(), fullPath);
        const baseline = readBaselineFileFromGit(baseRef, relPath);
        if (baseline) {
          violations.push(...compareAsyncSchema(file, baseline, candidate));
        }
      }
    }
  }

  if (!existsSync(syncDir)) {
    violations.push(`Missing sync contracts directory: ${syncDir}`);
  } else {
    const files = readdirSync(syncDir).filter((f) => /\.ya?ml$/i.test(f)).sort();
    if (files.length === 0) violations.push(`No OpenAPI YAML files found in ${syncDir}`);

    for (const file of files) {
      const content = readFileSync(join(syncDir, file), 'utf8');
      violations.push(...validateSyncOpenApi(file, content));
    }
  }

  return violations;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.argv[2] ?? 'contracts');
  const violations = checkContractsDir(root);
  if (violations.length > 0) {
    console.error('[ANDON:CONTRACTS] FAILED:');
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
  }
  console.log(`[ANDON:CONTRACTS] OK (${root})`);
}

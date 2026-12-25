#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function validateTsRuntimeConfig(config, label = 'runtime.json') {
  const violations = [];
  if (!config || typeof config !== 'object') {
    return [`${label}: config must be a JSON object.`];
  }
  if (typeof config.outboundTimeoutMs !== 'number' || config.outboundTimeoutMs <= 0 || config.outboundTimeoutMs > 10_000) {
    violations.push(
      `${label}: outboundTimeoutMs must be within 1..10000 ms (got ${config.outboundTimeoutMs}).`
    );
  }
  if (typeof config.maxRetries !== 'number' || config.maxRetries < 1 || config.maxRetries > 3) {
    violations.push(
      `${label}: maxRetries must be bounded to 1..3 (got ${config.maxRetries}).`
    );
  }
  if (typeof config.idempotencyTtlSeconds !== 'number' || config.idempotencyTtlSeconds < 86_400) {
    violations.push(
      `${label}: idempotencyTtlSeconds must be >= 86400s (24h) to prevent duplicate settlement replay (got ${config.idempotencyTtlSeconds}).`
    );
  }
  if (config.piiMaskingEnabled !== true) {
    violations.push(
      `${label}: piiMaskingEnabled must remain true on all operational read views.`
    );
  }
  return violations;
}

/**
 * Deterministic YAML safeguard check for Spring Boot 4 application.yml.
 * Catches disabled safeguards AND the real Spring Boot 4 virtual-threads trap
 * where setting spring.task.execution.pool.max-size alongside
 * spring.threads.virtual.enabled: true leaves the pool limit silently unread
 * while SimpleAsyncTaskExecutor runs with UNBOUNDED_CONCURRENCY (-1).
 */
export function validateSpringBootYaml(yamlText, label = 'application.yml') {
  const violations = [];
  const virtualThreadsEnabled =
    /virtual:\s*\r?\n\s+enabled:\s*true\b/m.test(yamlText) ||
    /spring\.threads\.virtual\.enabled:\s*true\b/m.test(yamlText);
  const taskPoolMaxSizeSet =
    /execution:\s*\r?\n(?:\s+.*\r?\n)*?\s+pool:\s*\r?\n(?:\s+.*\r?\n)*?\s+max-size:\s*\d+/m.test(yamlText) ||
    /spring\.task\.execution\.pool\.max-size:\s*\d+/m.test(yamlText);
  const simpleConcurrencyLimitMatch = yamlText.match(/concurrency-limit:\s*(-?\d+)/);

  if (virtualThreadsEnabled && taskPoolMaxSizeSet) {
    violations.push(
      `${label}: orphaned Spring Boot 4 config — spring.threads.virtual.enabled=true swaps ThreadPoolTaskExecutor for SimpleAsyncTaskExecutor and ignores spring.task.execution.pool.max-size. Use spring.task.execution.simple.concurrency-limit instead.`
    );
  }

  if (virtualThreadsEnabled && (!simpleConcurrencyLimitMatch || Number(simpleConcurrencyLimitMatch[1]) <= 0)) {
    violations.push(
      `${label}: spring.threads.virtual.enabled=true requires a positive spring.task.execution.simple.concurrency-limit bulkhead.`
    );
  }

  const timeoutMatch = yamlText.match(/outbound-timeout-ms:\s*(-?\d+)/);
  if (!timeoutMatch) {
    violations.push(`${label}: missing payments.safeguards.outbound-timeout-ms.`);
  } else {
    const ms = Number(timeoutMatch[1]);
    if (ms <= 0 || ms > 10_000) {
      violations.push(`${label}: outbound-timeout-ms must be within 1..10000 ms (got ${ms}).`);
    }
  }

  const retriesMatch = yamlText.match(/max-retries:\s*(-?\d+)/);
  if (!retriesMatch) {
    violations.push(`${label}: missing payments.safeguards.max-retries.`);
  } else {
    const retries = Number(retriesMatch[1]);
    if (retries < 1 || retries > 3) {
      violations.push(`${label}: max-retries must be bounded to 1..3 (got ${retries}).`);
    }
  }

  if (!/pii-masking-enabled:\s*true\b/.test(yamlText)) {
    violations.push(`${label}: payments.safeguards.pii-masking-enabled must be true.`);
  }

  return violations;
}

export function checkConfigGuards(repoRoot) {
  const violations = [];

  const tsConfigPath = join(repoRoot, 'examples', 'ts-payments-service', 'config', 'runtime.json');
  if (existsSync(tsConfigPath)) {
    const parsed = JSON.parse(readFileSync(tsConfigPath, 'utf8'));
    violations.push(...validateTsRuntimeConfig(parsed, 'examples/ts-payments-service/config/runtime.json'));
  }

  const springYamlPath = join(
    repoRoot,
    'examples',
    'spring-boot-payments-service',
    'src',
    'main',
    'resources',
    'application.yml'
  );
  if (existsSync(springYamlPath)) {
    const yaml = readFileSync(springYamlPath, 'utf8');
    violations.push(
      ...validateSpringBootYaml(yaml, 'examples/spring-boot-payments-service/src/main/resources/application.yml')
    );
  }

  return violations;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = resolve(process.argv[2] ?? process.cwd());
  const violations = checkConfigGuards(root);
  if (violations.length > 0) {
    console.error('[ANDON:CONFIG] FAILED:');
    for (const v of violations) console.error(`  - ${v}`);
    process.exit(1);
  }
  console.log(`[ANDON:CONFIG] OK (${root})`);
}

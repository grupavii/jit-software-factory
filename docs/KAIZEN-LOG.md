# Step 5 — Kaizen Automation Log

**Rule:** Whenever a human reviewer leaves the same architectural, contract, or domain review comment **twice in a quarter**, convert it in the same sprint into either:
1. A deterministic **Poka-Yoke / Andon Cord check** (compiler type, architecture test, migration/contract rule), OR
2. A short (<= 10-line) update to the matching JIT skill under `.agents/skills/`.

| Date | Recurring PR Comment (2x in Quarter) | Root Cause | Automated Fix Implemented | Target File |
|---|---|---|---|---|
| 2026-12-25 | "Do not use raw JS `number` or Kotlin `Double` for settlement amounts." | Agents defaulted to floating-point math in new JIT helpers. | Added `Money` Poka-Yoke check in `check-boundaries.mjs` + Kotlin `ArchitectureBoundaryTest` + rule #3 in `domain-types/SKILL.md`. | `scripts/andon/check-boundaries.mjs` |
| 2026-12-25 | "Missing `CONCURRENTLY` on new Postgres index migration." | Generated SQL copied standard `CREATE INDEX` syntax. | Added deterministic regex rule in `check-migrations.mjs` + rule #2 in `db-migrations/SKILL.md`. | `scripts/andon/check-migrations.mjs` |
| 2026-12-25 | "Enabling virtual threads silently made `spring.task.execution.pool.max-size` inactive." | Spring Boot 4 swapped `ThreadPoolTaskExecutor` for `SimpleAsyncTaskExecutor` (`UNBOUNDED_CONCURRENCY`). | Added `check-config-guards.mjs` + `LiveRuntimeSafeguardsTest.kt` verifying live `SimpleAsyncTaskExecutor.concurrencyLimit`. | `LiveRuntimeSafeguardsTest.kt` |

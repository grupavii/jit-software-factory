# Just-in-Time Software Factory Template (`jit-software-factory`)

Stack-agnostic **GitHub Template Repository** implementing the six-step blueprint from [**Pulling the Line: How to Build a Just-in-Time Software Factory**](https://grupavii.eu/blog/pulling-the-line-just-in-time-software-factory/) by [Grupa VII](https://grupavii.eu).

It ships with zero external npm dependencies at the root (Node 22.6+), runnable Pull Gate & Andon Cord checks, a 3-fault verification drill, JIT flow metrics, and **two runnable Golden Path reference services**:
- **TypeScript (`examples/ts-payments-service/`)** — zero-dependency Node 22+ TypeScript service
- **Kotlin + Spring Boot 4 (`examples/spring-boot-payments-service/`)** — Java 21 / Gradle 9.3 service with live Spring Boot 4 runtime safeguard verification

---

## Quick Start (Under 60 Seconds)

```bash
# 1. Run all deterministic Andon Cord checks (migrations, contracts, boundaries, runtime config)
npm run andon

# 2. Run Pull Gate + Andon unit tests and the TypeScript Golden Path suite
npm test

# 3. Run the Step 3 Exit Gate: 3-fault injection drill (verifies all 3 Andon checks halt)
npm run drill

# 4. Run the Kotlin + Spring Boot 4 Golden Path suite (requires Java 21)
cd examples/spring-boot-payments-service && ./gradlew test

# 5. Collect Step 0 / Step 5 Git flow telemetry (14-day rework & batch p50/p90)
npm run metrics
```

---

## How Each Step Maps to This Repository

| Step | Blueprint Objective | Concrete Files & Commands |
|---|---|---|
| **Step 0** | Measure the constraint (CI, PR wait, WIP, 14-day rework) | `docs/BASELINE.md`, `npm run metrics` (`scripts/flow-metrics.mjs`) |
| **Step 1** | Split Durable Primitives from Just-in-Time Surfaces | `docs/BOUNDARY-MAP.md`, `primitives/` vs `jit/` in both examples, `npm run andon:boundaries` |
| **Step 2** | Build the Workstation (Poka-Yoke + JIT Context) | `AGENTS.md` (<80 lines), `.github/CODEOWNERS`, `.agents/skills/*/SKILL.md`, `docs/COLD-AGENT-TEST.md` |
| **Step 3** | Shorten setup (SMED) & wire the Andon Cord (Jidoka) | `.github/workflows/andon-cord.yml`, `scripts/andon/*`, `npm run drill` (`scripts/fault-drill.mjs`) |
| **Step 4** | Switch Push to Pull (WIP cap, Heijunka, Two-Lane Review) | `.github/workflows/pull-gate.yml`, `scripts/pull-gate-lib.mjs`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/labels.yml` |
| **Step 5** | Instrument Flow & automate recurring comments (Kaizen) | `scripts/flow-metrics.mjs` (`--github`), `docs/KAIZEN-LOG.md` |

---

## Repository Structure

```text
jit-software-factory/
├── AGENTS.md                           # <80 lines: build commands, module map, hard boundaries
├── .github/
│   ├── CODEOWNERS                      # Locks contracts/, db/migration/, .github/, .agents/, scripts/andon/, build files
│   ├── PULL_REQUEST_TEMPLATE.md        # Single-concern checklist + Red Lane comprehension check
│   ├── labels.yml                      # lane:green, lane:red-owner-required, hotfix
│   └── workflows/
│       ├── pull-gate.yml               # Slot-based WIP cap, Heijunka batch cap, Green/Red lane routing
│       └── andon-cord.yml              # Deterministic Andon Cord + TS & Kotlin Spring Boot 4 verification
├── .agents/skills/
│   ├── db-migrations/SKILL.md          # Loaded JIT only when editing db/migration/
│   ├── async-events/SKILL.md           # Loaded JIT only when editing contracts/async/
│   └── domain-types/SKILL.md           # Loaded JIT only when editing primitives/ or jit/
├── contracts/
│   ├── sync/payments-api.openapi.yaml              # Durable sync OpenAPI 3.1 contract
│   └── async/settlement-posted.v1.schema.json      # Durable async JSON Schema contract
├── db/migration/
│   ├── V001__create_ledger_entries.sql             # Append-only durable ledger
│   └── V002__add_masked_settlement_view.sql        # Masked read-only view for JIT surfaces
├── docs/
│   ├── BASELINE.md                     # Step 0 Exit Gate template
│   ├── BOUNDARY-MAP.md                 # Step 1 Exit Gate boundary map
│   ├── COLD-AGENT-TEST.md              # Step 2 Exit Gate cold-agent verification prompt
│   └── KAIZEN-LOG.md                   # Step 5 recurring-comment automation log
├── scripts/
│   ├── pull-gate-lib.mjs               # Slot-based WIP, Heijunka line counting, lane classifier
│   ├── pull-gate-check.mjs             # CLI used in CI and local pre-PR dry runs
│   ├── andon/                          # check-migrations, check-contracts, check-boundaries, check-config-guards
│   ├── fault-drill.mjs                 # Step 3 Exit Gate: 3-fault Andon verification drill
│   ├── flow-metrics.mjs                # Step 0 & Step 5 Git/GitHub flow telemetry
│   └── setup-labels.mjs                # One-command `gh` label sync
└── examples/
    ├── ts-payments-service/            # Golden Path #1: TypeScript (Money, Result, IdempotentLedger, JIT Workbench)
    └── spring-boot-payments-service/   # Golden Path #2: Kotlin + Spring Boot 4 (Money, DomainResult, LiveRuntimeSafeguardsTest)
```

---

## Adopting This Repository as a GitHub Template

1. Click **Use this template** on GitHub (or clone this repo into your pilot repository).
2. Replace `@your-org/*` team handles in `.github/CODEOWNERS` and enable **Require review from Code Owners** on your default branch protection rule.
3. Sync the three Pull Gate labels once using the GitHub CLI:
   ```bash
   npm run labels:setup
   ```
4. Set `WIP_LIMIT` in `.github/workflows/pull-gate.yml` to **`2 × active human reviewers`** in your pilot squad (default: `6` for 3 reviewers) and pin official GitHub Actions to full 40-character commit SHAs.
5. Keep whichever Golden Path example matches your stack (`examples/ts-payments-service/` or `examples/spring-boot-payments-service/`), remove the other, and replace it with a real extracted service layout from your domain.
6. Run the **Cold Agent Test** (`docs/COLD-AGENT-TEST.md`) and the **3-Fault Drill** (`npm run drill`) before opening parallel coding-agent sessions.

---

## Related Reading & Tools
- Article: [Pulling the Line: How to Build a Just-in-Time Software Factory](https://grupavii.eu/blog/pulling-the-line-just-in-time-software-factory/)
- Part 1: [Laying the Track Before the Factory](https://grupavii.eu/blog/laying-the-track-before-the-factory/)
- Part 2: [Lost in Ghost Trails: Seasonal Architecture](https://grupavii.eu/blog/lost-in-ghost-trails-seasonal-architecture/)
- Live Spring Boot 4 Bean Verification: [`grupavii/boot-truth`](https://github.com/grupavii/boot-truth)

## License
Apache License 2.0 — Copyright 2026 Szymon Kaczorowski / Grupa VII ([grupavii.eu](https://grupavii.eu)).

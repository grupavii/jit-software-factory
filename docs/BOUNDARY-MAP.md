# Step 1 — Architectural Boundary Map

One-page boundary contract separating **Durable Primitives** (built for permanence and full verification) from **Just-in-Time Surfaces** (assembled on demand, wired strictly through durable primitives, and retired cleanly when demand ends).

## 1. Durable Primitives (Bases — Build for Permanence)
Owned by the core domain team. High verification bar, strict typing, backward-compatible contracts.

| Primitive | Path(s) | Responsibility |
|---|---|---|
| **Domain Value Types & Errors** | `examples/*/src/**/primitives/` | `Money` (integer minor units / `BigDecimal` + ISO currency), explicit `Result` types, invariant checks. |
| **Idempotent Ledger Write** | `db/migration/V001*`, `primitives/*Ledger*` | Append-only settlement writes protected by `Idempotency-Key` conflict checks. |
| **Masked Read-Only View** | `db/migration/V002*`, `contracts/sync/` | `v_settlements_masked` exposing masked accounts (`****4821`) without raw PII. |
| **Versioned External Contracts** | `contracts/sync/`, `contracts/async/` | OpenAPI 3.1 sync contract and JSON Schema async events (`SettlementPostedV1`). |
| **Runtime Safeguards** | `config/runtime.json`, `application.yml` | Explicit timeouts, bounded retry caps, PII masking flags, and live wiring invariants. |

## 2. Just-in-Time Surfaces (Trails / Outposts — Assemble on Demand)
Built only when a real operational or partner ticket pulls them. Must depend **only** on Durable Primitives' public contract surface—never on raw tables or internal primitive state.

| Surface | Path(s) | Allowed Dependencies | Retirement Rule |
|---|---|---|---|
| **Settlement Exception Workbench** | `examples/*/src/**/jit/` | Public `primitives` API + masked read view only | Retire or graduate once exception volume stabilizes (pair with Seasonal TTL / Seed Pack). |
| **Partner Adapters & One-Off Migrations** | `jit/` (per service) | Public `primitives` API + versioned contracts | Remove code after cutover; keep contract tests in Base. |

## 3. Irreversible Boundaries (Always Red Lane)
Any PR touching these paths automatically receives `lane:red-owner-required` and requires named `CODEOWNERS` sign-off plus a human-written failure-mode and rollback explanation:

- `db/migration/` (database schemas and indexes)
- `contracts/` (external REST/gRPC/async event schemas)
- `security/`, `terraform/` (IAM, RBAC, PII isolation, stateful infra)
- `.github/`, `.agents/`, `AGENTS.md`, `scripts/andon/`, `scripts/pull-gate*` (factory guardrails)
- `build.gradle.kts`, `settings.gradle.kts`, `pom.xml`, `package.json` (build & dependency graph)
- `config/runtime.json`, `application.yml` (timeouts, retries, pool/concurrency safeguards)

## Step 1 Exit Gate
- [ ] `Durable Primitives`, `Just-in-Time Surfaces`, and `Irreversible Boundaries` listed above match `.github/CODEOWNERS` and `scripts/pull-gate-lib.mjs`
- [ ] Automated boundary check (`npm run andon:boundaries`) enforces zero `primitives -> jit` imports

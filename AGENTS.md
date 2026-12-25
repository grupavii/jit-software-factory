# Just-in-Time Software Factory — Agent Operating Rules

## Purpose
This repository is a stack-agnostic Just-in-Time Software Factory template with two Golden Path reference services (TypeScript and Kotlin/Spring Boot 4). Keep diffs small, single-concern, and verified before review.

## Repository Map
- `contracts/sync/` & `contracts/async/`: Durable external API & event contracts (Red Lane).
- `db/migration/`: Forward-only Expand-Contract SQL migrations (Red Lane).
- `docs/BOUNDARY-MAP.md`: Authoritative split between Durable Primitives, JIT Surfaces, and Irreversible Boundaries.
- `scripts/andon/`: Deterministic Andon Cord checks protected by `CODEOWNERS`.
- `examples/ts-payments-service/`: TypeScript reference service (`src/primitives/` vs `src/jit/`).
- `examples/spring-boot-payments-service/`: Kotlin + Spring Boot 4 reference service (`primitives/` vs `jit/`).

## Verification Commands
Run before opening or updating any pull request:
```bash
npm run andon        # Contract, migration, boundary, and runtime safeguard checks
npm run test:factory # Pull-gate and Andon unit tests
npm run test:ts      # TypeScript Golden Path tests
npm run drill        # Optional: 3-fault Andon Cord verification drill
```
For changes under `examples/spring-boot-payments-service/`:
```bash
cd examples/spring-boot-payments-service && ./gradlew test
```

## Just-in-Time Skills (Load Only When Touching Matching Paths)
- Editing `db/migration/**` -> read `.agents/skills/db-migrations/SKILL.md`
- Editing `contracts/async/**` or event publishers -> read `.agents/skills/async-events/SKILL.md`
- Editing `**/primitives/**` or `**/jit/**` -> read `.agents/skills/domain-types/SKILL.md`

## Hard Boundaries (Non-Negotiable)
1. **Never edit locked guardrails to make CI green:** Do not modify `.github/`, `.agents/`, `scripts/andon/`, or `CODEOWNERS` while solving an application ticket.
2. **Respect the Primitive / JIT boundary:** `primitives/` must never import `jit/`. `jit/` must call `primitives/` only through its public contract surface and read-only masked views.
3. **Poka-Yoke over raw primitives:** Represent money with the `Money` value object (integer minor units or `BigDecimal` + ISO currency) and explicit `Result` types—never raw floats or silent `null` returns.
4. **Heijunka batch discipline:** Keep each PR to one concern and under 350 changed logic lines. Never bundle refactoring, schema changes, and feature work in one diff.
5. **Irreversible boundaries require Red Lane review:** Changes under `db/migration/`, `contracts/`, `security/`, `terraform/`, `.github/`, `.agents/`, `scripts/andon/`, or build files require named `CODEOWNERS` sign-off plus a human-written failure-mode and rollback explanation.

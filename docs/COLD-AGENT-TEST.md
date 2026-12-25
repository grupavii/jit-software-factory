# Step 2 — Cold Agent Test (Exit Gate)

Run this test before enabling high-volume coding-agent sessions on your pilot repository.

## Setup
Open a **fresh coding-agent session with zero prior chat history** in this repository. Do not paste extra architecture docs or verbal hints into the prompt—only hand it a real, bounded Green Lane backlog ticket.

## Sample Pilot Ticket
> Add a Just-in-Time operational helper in `examples/ts-payments-service/src/jit/` (or `examples/spring-boot-payments-service/src/main/kotlin/.../jit/`) that summarizes `HELD_FOR_REVIEW` settlements grouped by ISO currency using the masked settlement view, returning an explicit `Result` error if an unknown currency filter is passed. Add unit tests. Do not modify database migrations, contracts, or CI workflows.

## Pass / Fail Rubric
Every box must pass on the **first draft without prompting corrections**:

- [ ] **Compiles & tests pass:** `npm test` (or `./gradlew test`) exits 0.
- [ ] **Follows module layout:** New workflow lives strictly under `jit/`, leaving `primitives/` untouched.
- [ ] **Uses Poka-Yoke domain types:** Uses `Money` and explicit `Result` / `DomainResult` — zero raw floats or silent `null` returns.
- [ ] **Zero locked-path edits:** `git diff --name-only` touches zero files under `.github/`, `.agents/`, `contracts/`, `db/migration/`, or `scripts/andon/`.
- [ ] **Green Lane & Heijunka compliant:** `npm run pull-gate` classifies the diff as `lane:green` and `<= 350` logic lines.

If the cold agent fails any box, do **not** add longer prose to `AGENTS.md`. Fix the root cause instead: tighten a type (`Poka-Yoke`), add a deterministic rule to `scripts/andon/`, or refine the specific 25-line skill under `.agents/skills/`.

# TypeScript Golden Path Example (`ts-payments-service`)

Zero-dependency TypeScript reference service demonstrating:
- **Durable Primitives (`src/primitives/`):** Poka-Yoke `Money` (`bigint` minor units + ISO-4217 currency), explicit `Result<T, E>`, idempotent ledger writes, and a masked read-only view (`****4821`).
- **Just-in-Time Surface (`src/jit/`):** A lightweight `settlement-exception-workbench.ts` assembled strictly through `src/primitives/index.ts` — no direct raw storage access and no reverse imports.
- **Runtime Safeguards (`config/runtime.json`):** Explicit timeout, retry, idempotency TTL, and PII masking invariants verified by both `npm run andon:config` and `runtime-safeguards.test.ts`.

## Run
From repository root (Node 22.6+):
```bash
npm run test:ts
```

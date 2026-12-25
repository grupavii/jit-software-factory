---
name: domain-types
description: Poka-Yoke domain typing and Durable Primitive vs JIT Surface boundary rules. Load only when editing primitives/ or jit/ code.
---

# Domain Types & Boundary Rules (Poka-Yoke)

1. **Durable Primitives stay pure:** Code in `primitives/` owns core invariants, idempotent ledger writes, masked read views, and domain types. `primitives/` must **never** import from `jit/`.
2. **JIT Surfaces stay thin and replaceable:** Tactical workbenches, partner adapters, and exception handlers live in `jit/` and call `primitives/` only through its public entrypoint (`primitives/index.ts` in TS or public service APIs in Kotlin).
3. **Make illegal states unrepresentable:**
   - Use `Money` (`minorUnits: bigint` / `BigDecimal` + ISO-4217 `Currency`) — never raw `number`, `Double`, or `Float` for monetary amounts.
   - Return explicit `Result<T, DomainError>` / `DomainResult` instead of `null` or swallowed exceptions for expected business rejections.
   - Require an explicit `idempotencyKey` on every ledger write primitive.
4. **Keep runtime safeguards explicit:** Do not disable timeouts, retry caps, PII masking, or virtual-thread/pool invariants in `config/runtime.json` or `application.yml`.
5. **Verify before PR:** Run `npm run andon:boundaries && npm run andon:config` plus the service test suite.

---
name: async-events
description: Backward-compatible async event schema evolution rules. Load only when editing contracts/async/ or event publishers.
---

# Async Event Contract Rules

1. **Additive evolution only within a major version:** You may add optional fields to an existing `*.v1.schema.json` event, never remove, rename, or tighten the type of an existing property.
2. **Never break `required` fields:** Existing fields in `required` must stay present with the same JSON type. Never add a brand-new field to `required` on an existing version unless every producer is upgraded first (prefer optional fields or bump to `.v2.schema.json`).
3. **Keep money and timestamps explicit:** Represent monetary values as `{ "minorUnits": integer, "currency": "EUR" }` (or decimal string + ISO-4217 currency) — never IEEE-754 floating-point numbers. Use ISO-8601 UTC strings for timestamps.
4. **No raw PII in event payloads:** Never emit raw IBANs, card PANs, emails, or government IDs in async events. Emit opaque tokens or masked tails (`accountMasked`).
5. **Verify before PR:** Run `npm run andon:contracts` to verify structural rules and backward compatibility against `main`.

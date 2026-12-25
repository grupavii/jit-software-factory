---
name: db-migrations
description: Forward-only Expand-Contract database migration rules. Load only when creating or editing files under db/migration/.
---

# Database Migration Rules (Expand-Contract)

1. **Forward-only files:** Never edit an already-merged `V###__*.sql` migration. Add a new sequentially numbered file instead.
2. **No table-locking DDL on live tables:**
   - Never run `CREATE INDEX` without `CONCURRENTLY` on existing production tables.
   - Never run `ALTER TABLE ... ALTER COLUMN ... TYPE` directly (expand a new column, backfill in batches, switch readers/writers, contract in a later release).
   - Never add a `CHECK` or `FOREIGN KEY` constraint without `NOT VALID` followed by a separate `VALIDATE CONSTRAINT`.
   - Never run `ADD COLUMN ... NOT NULL` without a safe `DEFAULT` or nullable expand step first.
3. **No destructive drops in the same release:** `DROP TABLE`, `DROP COLUMN`, and `TRUNCATE` are blocked by the Andon Cord unless the preceding release already removed all readers/writers and the migration header explicitly states `-- andon:allow-contract-drop TICKET-ID`.
4. **JIT surfaces read masked views only:** Expose read-only masked views (`v_*_masked`) for operational or analytical JIT tools; never grant JIT workflows raw PII columns.
5. **Verify before PR:** Run `npm run andon:migrations` and fill out the Red Lane comprehension check in the PR description.

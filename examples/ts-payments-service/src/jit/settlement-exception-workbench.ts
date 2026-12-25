/**
 * Just-in-Time Surface (Trail / Outpost):
 * Tactical Settlement Exception Workbench assembled strictly on top of
 * Durable Primitives (../primitives/index.ts). Retire or replace cleanly
 * once exception handling changes.
 */
import { addMoney, err, ok } from '../primitives/index.ts';
import type {
  DomainError,
  IdempotentLedger,
  IsoCurrency,
  MaskedSettlementView,
  Money,
  Result,
} from '../primitives/index.ts';

export interface HeldCurrencySummary {
  readonly currency: IsoCurrency;
  readonly count: number;
  readonly total: Money;
  readonly items: readonly MaskedSettlementView[];
}

export function summarizeHeldExceptions(ledger: IdempotentLedger): readonly HeldCurrencySummary[] {
  const held = ledger.listMaskedSettlements('HELD_FOR_REVIEW');
  const grouped = new Map<IsoCurrency, { items: MaskedSettlementView[]; total: Money }>();

  for (const row of held) {
    const existing = grouped.get(row.amount.currency);
    if (!existing) {
      grouped.set(row.amount.currency, { items: [row], total: row.amount });
    } else {
      const summed = addMoney(existing.total, row.amount);
      if (summed.ok) {
        existing.total = summed.value;
        existing.items.push(row);
      }
    }
  }

  return [...grouped.entries()].map(([currency, bucket]) =>
    Object.freeze({
      currency,
      count: bucket.items.length,
      total: bucket.total,
      items: bucket.items,
    })
  );
}

/**
 * Releases a held settlement by posting an idempotent EXCEPTION_RELEASE entry
 * through the durable write primitive without ever reading raw PII.
 */
export function releaseHeldException(
  ledger: IdempotentLedger,
  heldEntryId: string,
  operatorTicketId: string
): Result<{ readonly releaseEntryId: string; readonly replayed: boolean }, DomainError> {
  const held = ledger.listMaskedSettlements('HELD_FOR_REVIEW').find((r) => r.entryId === heldEntryId);
  if (!held) {
    return err({
      code: 'ENTRY_NOT_FOUND',
      message: `No HELD_FOR_REVIEW settlement found for entryId "${heldEntryId}".`,
    });
  }

  const posted = ledger.postEntry({
    idempotencyKey: `release-${operatorTicketId}-${held.entryId}`,
    accountId: held.accountMasked,
    amount: held.amount,
    reasonCode: 'EXCEPTION_RELEASE',
    status: 'POSTED',
  });

  if (!posted.ok) return posted;
  return ok({ releaseEntryId: posted.value.entry.entryId, replayed: posted.value.replayed });
}

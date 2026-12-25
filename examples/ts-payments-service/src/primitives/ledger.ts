import { randomUUID } from 'node:crypto';
import { err, ok } from './result.ts';
import type { DomainError, Result } from './result.ts';
import type { Money } from './money.ts';

export type ReasonCode = 'SETTLEMENT' | 'FEE_ADJUSTMENT' | 'EXCEPTION_RELEASE';
export type SettlementStatus = 'POSTED' | 'HELD_FOR_REVIEW' | 'REVERSED';

export interface RuntimeSafeguards {
  readonly outboundTimeoutMs: number;
  readonly maxRetries: number;
  readonly idempotencyTtlSeconds: number;
  readonly piiMaskingEnabled: boolean;
}

export interface PostLedgerEntryCommand {
  readonly idempotencyKey: string;
  readonly accountId: string;
  readonly amount: Money;
  readonly reasonCode: ReasonCode;
  readonly status?: SettlementStatus;
}

export interface LedgerEntry {
  readonly entryId: string;
  readonly idempotencyKey: string;
  readonly accountId: string;
  readonly amount: Money;
  readonly reasonCode: ReasonCode;
  readonly status: SettlementStatus;
  readonly recordedAt: string;
}

export interface MaskedSettlementView {
  readonly entryId: string;
  readonly accountMasked: string;
  readonly amount: Money;
  readonly status: SettlementStatus;
  readonly recordedAt: string;
}

export interface SettlementPostedEventV1 {
  readonly eventId: string;
  readonly eventVersion: 1;
  readonly occurredAt: string;
  readonly entryId: string;
  readonly accountMasked: string;
  readonly amount: { readonly minorUnits: number; readonly currency: string };
  readonly status: SettlementStatus;
}

export function maskAccountId(accountId: string): string {
  const tail = accountId.slice(-4).padStart(4, '0');
  return `****${tail}`;
}

/**
 * Durable Primitive: append-only idempotent settlement ledger with a masked
 * read-only view for Just-in-Time operational tools.
 */
export class IdempotentLedger {
  readonly #byIdempotencyKey = new Map<string, LedgerEntry>();
  readonly #byEntryId = new Map<string, LedgerEntry>();
  readonly #events: SettlementPostedEventV1[] = [];
  readonly #safeguards: RuntimeSafeguards;

  constructor(safeguards: RuntimeSafeguards) {
    this.#safeguards = Object.freeze({ ...safeguards });
  }

  postEntry(
    cmd: PostLedgerEntryCommand
  ): Result<{ readonly entry: LedgerEntry; readonly replayed: boolean; readonly event: SettlementPostedEventV1 | null }, DomainError> {
    if (!this.#safeguards.piiMaskingEnabled) {
      return err({
        code: 'SAFEGUARD_VIOLATION',
        message: 'Refusing ledger write while piiMaskingEnabled safeguard is disabled.',
      });
    }

    if (!cmd.idempotencyKey || cmd.idempotencyKey.trim().length < 8) {
      return err({
        code: 'INVALID_IDEMPOTENCY_KEY',
        message: 'Idempotency key must be at least 8 characters.',
      });
    }

    const existing = this.#byIdempotencyKey.get(cmd.idempotencyKey);
    if (existing) {
      const samePayload =
        existing.accountId === cmd.accountId &&
        existing.amount.minorUnits === cmd.amount.minorUnits &&
        existing.amount.currency === cmd.amount.currency &&
        existing.reasonCode === cmd.reasonCode;

      if (!samePayload) {
        return err({
          code: 'IDEMPOTENCY_CONFLICT',
          message: `Idempotency key "${cmd.idempotencyKey}" already used for a different settlement payload.`,
        });
      }
      return ok({ entry: existing, replayed: true, event: null });
    }

    const recordedAt = new Date().toISOString();
    const entry: LedgerEntry = Object.freeze({
      entryId: randomUUID(),
      idempotencyKey: cmd.idempotencyKey,
      accountId: cmd.accountId,
      amount: cmd.amount,
      reasonCode: cmd.reasonCode,
      status: cmd.status ?? 'POSTED',
      recordedAt,
    });

    this.#byIdempotencyKey.set(entry.idempotencyKey, entry);
    this.#byEntryId.set(entry.entryId, entry);

    const event: SettlementPostedEventV1 = Object.freeze({
      eventId: randomUUID(),
      eventVersion: 1,
      occurredAt: recordedAt,
      entryId: entry.entryId,
      accountMasked: maskAccountId(entry.accountId),
      amount: {
        minorUnits: Number(entry.amount.minorUnits),
        currency: entry.amount.currency,
      },
      status: entry.status,
    });
    this.#events.push(event);

    return ok({ entry, replayed: false, event });
  }

  /**
   * Durable Masked Read View (mirrors db/migration/V002__add_masked_settlement_view.sql).
   * Never leaks raw account identifiers to Just-in-Time surfaces.
   */
  listMaskedSettlements(statusFilter?: SettlementStatus): readonly MaskedSettlementView[] {
    const out: MaskedSettlementView[] = [];
    for (const entry of this.#byEntryId.values()) {
      if (statusFilter && entry.status !== statusFilter) continue;
      out.push(
        Object.freeze({
          entryId: entry.entryId,
          accountMasked: maskAccountId(entry.accountId),
          amount: entry.amount,
          status: entry.status,
          recordedAt: entry.recordedAt,
        })
      );
    }
    return out;
  }

  getPublishedEvents(): readonly SettlementPostedEventV1[] {
    return [...this.#events];
  }
}

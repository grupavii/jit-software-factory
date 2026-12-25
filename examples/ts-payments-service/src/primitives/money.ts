import { err, ok } from './result.ts';
import type { DomainError, Result } from './result.ts';

export type IsoCurrency = 'EUR' | 'USD' | 'GBP' | 'PLN' | 'CHF';

const ALLOWED_CURRENCIES: ReadonlySet<string> = new Set(['EUR', 'USD', 'GBP', 'PLN', 'CHF']);

/**
 * Poka-Yoke value object: makes floating-point rounding bugs and silent
 * cross-currency addition unrepresentable in the type system.
 */
export interface Money {
  readonly minorUnits: bigint;
  readonly currency: IsoCurrency;
}

export function createMoney(minorUnits: bigint | number, currency: string): Result<Money, DomainError> {
  if (!ALLOWED_CURRENCIES.has(currency)) {
    return err({
      code: 'INVALID_CURRENCY',
      message: `Unsupported ISO-4217 currency: "${currency}".`,
    });
  }

  let units: bigint;
  if (typeof minorUnits === 'bigint') {
    units = minorUnits;
  } else {
    if (!Number.isSafeInteger(minorUnits)) {
      return err({
        code: 'INVALID_AMOUNT',
        message: `Monetary minorUnits must be a safe integer (received ${minorUnits}).`,
      });
    }
    units = BigInt(minorUnits);
  }

  if (units <= 0n) {
    return err({
      code: 'INVALID_AMOUNT',
      message: `Monetary amount must be strictly positive (received ${units}).`,
    });
  }

  return ok(Object.freeze({ minorUnits: units, currency: currency as IsoCurrency }));
}

export function addMoney(left: Money, right: Money): Result<Money, DomainError> {
  if (left.currency !== right.currency) {
    return err({
      code: 'CURRENCY_MISMATCH',
      message: `Cannot add ${left.currency} and ${right.currency} without an explicit FX quote.`,
    });
  }
  return ok(Object.freeze({ minorUnits: left.minorUnits + right.minorUnits, currency: left.currency }));
}

export function formatMoney(money: Money): string {
  const whole = money.minorUnits / 100n;
  const fraction = (money.minorUnits % 100n).toString().padStart(2, '0');
  return `${whole}.${fraction} ${money.currency}`;
}

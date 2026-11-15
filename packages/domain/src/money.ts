import { DomainError } from './errors';

/**
 * Largest amount accepted: 10,000,000.00. Amounts are stored as 32-bit integers of minor units,
 * so anything far above this would overflow the database column.
 */
export const MAX_AMOUNT_MINOR = 1_000_000_000;

/** Parses a user-entered decimal like "1,250.5" into integer minor units (cents). */
export function toMinorUnits(input: string): number {
  const cleaned = input.replace(/,/g, '').trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(cleaned)) {
    throw new DomainError('INVALID_AMOUNT', `"${input}" is not a valid amount`);
  }
  const [whole, frac = ''] = cleaned.split('.');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (minor <= 0) throw new DomainError('INVALID_AMOUNT', 'Amount must be greater than zero');
  if (minor > MAX_AMOUNT_MINOR) throw new DomainError('INVALID_AMOUNT', 'Amount must be 10,000,000.00 or less');
  return minor;
}

export function formatMoney(minor: number, currency: string, locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 100);
}

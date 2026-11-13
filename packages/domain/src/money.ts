import { DomainError } from './errors';

/** Parses a user-entered decimal like "1,250.5" into integer minor units (cents). */
export function toMinorUnits(input: string): number {
  const cleaned = input.replace(/,/g, '').trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(cleaned)) {
    throw new DomainError('INVALID_AMOUNT', `"${input}" is not a valid amount`);
  }
  const [whole, frac = ''] = cleaned.split('.');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (minor <= 0) throw new DomainError('INVALID_AMOUNT', 'Amount must be greater than zero');
  return minor;
}

export function formatMoney(minor: number, currency: string, locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 100);
}

export interface CategoryPolicy {
  /** Largest amount a MANAGER may approve. Above it, an ADMIN or OWNER must approve. null = no cap. */
  maxAmountMinor: number | null;
  requiresReceipt: boolean;
}

export interface ExpenseFacts {
  amountMinor: number;
  hasReceipt: boolean;
  spentOn: Date;
}

export type PolicyViolation =
  | { code: 'RECEIPT_REQUIRED' }
  | { code: 'FUTURE_DATE' }
  | { code: 'TOO_OLD'; maxAgeDays: number };

export interface PolicyResult {
  violations: PolicyViolation[];
  needsElevatedApproval: boolean;
}

export const MAX_EXPENSE_AGE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Rules that must hold before an expense can be submitted. */
export function evaluatePolicy(expense: ExpenseFacts, policy: CategoryPolicy, now = new Date()): PolicyResult {
  const violations: PolicyViolation[] = [];
  if (policy.requiresReceipt && !expense.hasReceipt) violations.push({ code: 'RECEIPT_REQUIRED' });

  const ageDays = Math.floor((startOfUtcDay(now) - startOfUtcDay(expense.spentOn)) / DAY_MS);
  if (ageDays < 0) violations.push({ code: 'FUTURE_DATE' });
  if (ageDays > MAX_EXPENSE_AGE_DAYS) violations.push({ code: 'TOO_OLD', maxAgeDays: MAX_EXPENSE_AGE_DAYS });

  const needsElevatedApproval = policy.maxAmountMinor !== null && expense.amountMinor > policy.maxAmountMinor;
  return { violations, needsElevatedApproval };
}

function startOfUtcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  availableActions,
  createOrgSchema,
  can,
  canAssignRole,
  createExpenseSchema,
  DomainError,
  escapeCell,
  evaluatePolicy,
  inviteSchema,
  isEditable,
  toCsv,
  toMinorUnits,
  transition,
  updateCategorySchema,
  updateExpenseSchema,
  type WorkflowExpense,
} from '../src/index';

const submitted = (over: Partial<WorkflowExpense> = {}): WorkflowExpense => ({
  status: 'SUBMITTED',
  submitterId: 'u-member',
  needsElevatedApproval: false,
  ...over,
});
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof DomainError) return e.code;
    throw e;
  }
  return 'NO_ERROR';
};

describe('roles', () => {
  it('gives members only expense:create', () => {
    assert.equal(can('MEMBER', 'expense:create'), true);
    assert.equal(can('MEMBER', 'expense:read-all'), false);
    assert.equal(can('MEMBER', 'expense:approve'), false);
  });

  it('lets managers approve but not reimburse or manage members', () => {
    assert.equal(can('MANAGER', 'expense:approve'), true);
    assert.equal(can('MANAGER', 'expense:reimburse'), false);
    assert.equal(can('MANAGER', 'member:invite'), false);
  });

  it('limits admins to granting roles below their own', () => {
    assert.equal(canAssignRole('ADMIN', 'MEMBER', 'MANAGER'), true);
    assert.equal(canAssignRole('ADMIN', 'MEMBER', 'ADMIN'), false);
    assert.equal(canAssignRole('ADMIN', 'ADMIN', 'MEMBER'), false);
    assert.equal(canAssignRole('MANAGER', 'MEMBER', 'MANAGER'), false);
    assert.equal(canAssignRole('OWNER', 'ADMIN', 'OWNER'), true);
  });
});

describe('expense workflow', () => {
  const manager = { userId: 'u-manager', role: 'MANAGER' as const };
  const admin = { userId: 'u-admin', role: 'ADMIN' as const };
  const member = { userId: 'u-member', role: 'MEMBER' as const };

  it('lets the submitter submit a draft or a rejected expense', () => {
    assert.equal(transition(submitted({ status: 'DRAFT' }), 'submit', member), 'SUBMITTED');
    assert.equal(transition(submitted({ status: 'REJECTED' }), 'submit', member), 'SUBMITTED');
  });

  it('stops anyone else submitting on the submitter’s behalf', () => {
    assert.equal(code(() => transition(submitted({ status: 'DRAFT' }), 'submit', manager)), 'FORBIDDEN');
  });

  it('blocks self-approval even for owners', () => {
    const owner = { userId: 'u-member', role: 'OWNER' as const };
    assert.equal(code(() => transition(submitted(), 'approve', owner)), 'SELF_APPROVAL');
  });

  it('requires an admin for amounts over the category limit', () => {
    const over = submitted({ needsElevatedApproval: true });
    assert.equal(code(() => transition(over, 'approve', manager)), 'ELEVATED_APPROVAL_REQUIRED');
    assert.equal(transition(over, 'approve', admin), 'APPROVED');
  });

  it('requires a reason to reject', () => {
    assert.equal(code(() => transition(submitted(), 'reject', manager)), 'REASON_REQUIRED');
    assert.equal(transition(submitted(), 'reject', manager, { reason: 'Missing receipt' }), 'REJECTED');
  });

  it('refuses illegal jumps', () => {
    assert.equal(code(() => transition(submitted({ status: 'DRAFT' }), 'approve', manager)), 'INVALID_TRANSITION');
    assert.equal(code(() => transition(submitted({ status: 'REIMBURSED' }), 'reject', admin, { reason: 'x y z' })), 'INVALID_TRANSITION');
  });

  it('only lets admins reimburse approved expenses', () => {
    const approved = submitted({ status: 'APPROVED' });
    assert.equal(code(() => transition(approved, 'reimburse', manager)), 'FORBIDDEN');
    assert.equal(transition(approved, 'reimburse', admin), 'REIMBURSED');
  });

  it('reports the actions each actor can take', () => {
    assert.deepEqual(availableActions(submitted(), manager), ['approve', 'reject']);
    assert.deepEqual(availableActions(submitted(), member), []);
  });

  it('allows edits only by the submitter while draft or rejected', () => {
    assert.equal(isEditable({ status: 'DRAFT', submitterId: 'u-member' }, member), true);
    assert.equal(isEditable({ status: 'SUBMITTED', submitterId: 'u-member' }, member), false);
    assert.equal(isEditable({ status: 'DRAFT', submitterId: 'u-member' }, admin), false);
  });
});

describe('policy', () => {
  const now = new Date('2026-11-13T12:00:00Z');
  const policy = { maxAmountMinor: 50_000, requiresReceipt: true };

  it('flags a missing receipt and the over-limit approval path', () => {
    const r = evaluatePolicy({ amountMinor: 60_000, hasReceipt: false, spentOn: new Date('2026-11-10') }, policy, now);
    assert.deepEqual(r.violations, [{ code: 'RECEIPT_REQUIRED' }]);
    assert.equal(r.needsElevatedApproval, true);
  });

  it('rejects future and too-old dates', () => {
    const future = evaluatePolicy({ amountMinor: 1, hasReceipt: true, spentOn: new Date('2026-11-14') }, policy, now);
    const old = evaluatePolicy({ amountMinor: 1, hasReceipt: true, spentOn: new Date('2026-07-01') }, policy, now);
    assert.equal(future.violations[0]?.code, 'FUTURE_DATE');
    assert.equal(old.violations[0]?.code, 'TOO_OLD');
  });

  it('treats a null cap as unlimited', () => {
    const r = evaluatePolicy({ amountMinor: 9e8, hasReceipt: true, spentOn: now }, { maxAmountMinor: null, requiresReceipt: false }, now);
    assert.equal(r.needsElevatedApproval, false);
    assert.equal(r.violations.length, 0);
  });
});

describe('money', () => {
  it('parses decimals into minor units without float drift', () => {
    assert.equal(toMinorUnits('0.1'), 10);
    assert.equal(toMinorUnits('1,250.55'), 125_055);
    assert.equal(toMinorUnits('19.99'), 1999);
  });

  it('rejects zero, negatives and junk', () => {
    for (const bad of ['0', '-5', '1.234', 'abc', '']) assert.equal(code(() => toMinorUnits(bad)), 'INVALID_AMOUNT');
    assert.equal(toMinorUnits('10,000,000.00'), 1_000_000_000);
    for (const tooBig of ['10000000.01', '999999999.99', '999,999,999']) assert.equal(code(() => toMinorUnits(tooBig)), 'INVALID_AMOUNT');
  });
});

describe('csv', () => {
  it('quotes commas and quotes, and neutralises formulas', () => {
    assert.equal(escapeCell('a,b'), '"a,b"');
    assert.equal(escapeCell('say "hi"'), '"say ""hi"""');
    assert.equal(escapeCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
    assert.equal(escapeCell(-5), '-5');
  });

  it('builds CRLF-terminated rows', () => {
    const out = toCsv([{ m: 'Uber', a: 12 }], [
      { header: 'Merchant', value: (r) => r.m },
      { header: 'Amount', value: (r) => r.a },
    ]);
    assert.equal(out, 'Merchant,Amount\r\nUber,12\r\n');
  });
});

describe('schemas', () => {
  it('never lets an invite grant OWNER', () => {
    assert.equal(inviteSchema.safeParse({ email: 'a@b.co', role: 'OWNER' }).success, false);
    assert.equal(inviteSchema.parse({ email: 'A@B.co' }).role, 'MEMBER');
  });

  it('validates expense input', () => {
    const ok = createExpenseSchema.safeParse({
      categoryId: '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90',
      amount: '125.50',
      spentOn: '2026-11-01',
      merchant: 'PIA',
    });
    assert.equal(ok.success, true);
    assert.equal(createExpenseSchema.safeParse({ amount: '12.345' }).success, false);
  });

  it('reserves slugs that collide with web routes', () => {
    assert.equal(createOrgSchema.safeParse({ name: 'App', slug: 'app' }).success, false);
    assert.equal(createOrgSchema.safeParse({ name: 'Acme', slug: 'acme' }).success, true);
  });

  it('leaves missing fields alone on update instead of resetting them to defaults', () => {
    assert.deepEqual(updateExpenseSchema.parse({ merchant: 'PIA' }), { merchant: 'PIA' });
    assert.deepEqual(updateCategorySchema.parse({ name: 'Travel' }), { name: 'Travel' });
    assert.equal(createExpenseSchema.shape.description.parse(undefined), '');
  });

  it('only accepts http(s) receipt links', () => {
    const base = { categoryId: '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90', amount: '5', spentOn: '2026-11-01', merchant: 'x' };
    assert.equal(createExpenseSchema.safeParse({ ...base, receiptUrl: 'javascript:alert(1)' }).success, false);
    assert.equal(createExpenseSchema.safeParse({ ...base, receiptUrl: 'https://files.example.com/r.pdf' }).success, true);
  });
});

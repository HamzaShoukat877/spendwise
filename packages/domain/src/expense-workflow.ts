import { DomainError } from './errors';
import { can, type Role } from './roles';

export const EXPENSE_STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'REIMBURSED'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export type ExpenseAction = 'submit' | 'approve' | 'reject' | 'reimburse';

export interface WorkflowExpense {
  status: ExpenseStatus;
  submitterId: string;
  needsElevatedApproval: boolean;
}

export interface Actor {
  userId: string;
  role: Role;
}

const TRANSITIONS: Record<ExpenseAction, { from: ExpenseStatus[]; to: ExpenseStatus }> = {
  submit: { from: ['DRAFT', 'REJECTED'], to: 'SUBMITTED' },
  approve: { from: ['SUBMITTED'], to: 'APPROVED' },
  reject: { from: ['SUBMITTED'], to: 'REJECTED' },
  reimburse: { from: ['APPROVED'], to: 'REIMBURSED' },
};

/**
 * Single source of truth for who can move an expense where.
 * Returns the next status or throws a DomainError explaining why not.
 */
export function transition(
  expense: WorkflowExpense,
  action: ExpenseAction,
  actor: Actor,
  opts: { reason?: string } = {},
): ExpenseStatus {
  const rule = TRANSITIONS[action];
  if (!rule.from.includes(expense.status)) {
    throw new DomainError('INVALID_TRANSITION', `Cannot ${action} an expense that is ${expense.status}`);
  }

  const isSubmitter = expense.submitterId === actor.userId;

  switch (action) {
    case 'submit':
      if (!isSubmitter) throw new DomainError('FORBIDDEN', 'Only the submitter can submit this expense');
      break;
    case 'approve':
    case 'reject':
      if (!can(actor.role, 'expense:approve')) {
        throw new DomainError('FORBIDDEN', 'Your role cannot review expenses');
      }
      if (isSubmitter) throw new DomainError('SELF_APPROVAL', 'You cannot review your own expense');
      if (action === 'approve' && expense.needsElevatedApproval && !can(actor.role, 'expense:approve-over-limit')) {
        throw new DomainError('ELEVATED_APPROVAL_REQUIRED', 'This amount is over the category limit and needs an admin');
      }
      if (action === 'reject' && (!opts.reason || opts.reason.trim().length < 3)) {
        throw new DomainError('REASON_REQUIRED', 'A rejection needs a reason');
      }
      break;
    case 'reimburse':
      if (!can(actor.role, 'expense:reimburse')) {
        throw new DomainError('FORBIDDEN', 'Your role cannot mark expenses as reimbursed');
      }
      break;
  }
  return rule.to;
}

export function isEditable(expense: Pick<WorkflowExpense, 'status' | 'submitterId'>, actor: Actor): boolean {
  return expense.submitterId === actor.userId && (expense.status === 'DRAFT' || expense.status === 'REJECTED');
}

export function availableActions(expense: WorkflowExpense, actor: Actor): ExpenseAction[] {
  return (Object.keys(TRANSITIONS) as ExpenseAction[]).filter((a) => {
    try {
      transition(expense, a, actor, { reason: 'probe' });
      return true;
    } catch {
      return false;
    }
  });
}

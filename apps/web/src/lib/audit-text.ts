import type { AuditItem } from './types';

const VERBS: Record<string, string> = {
  'org.created': 'created the organisation',
  'org.updated': 'renamed the organisation',
  'member.invited': 'invited',
  'member.joined': 'joined',
  'member.role_changed': 'changed a role',
  'member.removed': 'removed a member',
  'category.created': 'created category',
  'category.updated': 'updated category',
  'expense.created': 'created an expense',
  'expense.updated': 'edited an expense',
  'expense.submitted': 'submitted an expense',
  'expense.approved': 'approved an expense',
  'expense.rejected': 'rejected an expense',
  'expense.reimbursed': 'marked an expense reimbursed',
};

export function describeAudit(item: AuditItem): string {
  const m = item.metadata as Record<string, string | undefined>;
  const verb = VERBS[item.action] ?? item.action;
  const detail =
    item.action === 'member.invited' ? ` ${m.email} as ${m.role?.toLowerCase()}` :
    item.action === 'member.role_changed' ? ` from ${m.from?.toLowerCase()} to ${m.to?.toLowerCase()}` :
    item.action.startsWith('category.') && m.name ? ` “${m.name}”` :
    item.action === 'expense.rejected' && m.reason ? `: “${m.reason}”` : '';
  return `${item.actorName} ${verb}${detail}`;
}

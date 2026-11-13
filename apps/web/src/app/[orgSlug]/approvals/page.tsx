'use client';

import { useApi } from '@/lib/hooks';
import { useOrg } from '@/lib/org-context';
import type { Expense, Page } from '@/lib/types';
import { Card, ErrorBanner, PageHeader } from '@/components/ui';
import { ExpenseTable } from '@/components/expenses';

export default function ApprovalsPage() {
  const { org, can } = useOrg();
  const queue = useApi<Page<Expense>>(`/orgs/${org.slug}/expenses?status=SUBMITTED&pageSize=100`);
  const reviewable = queue.data?.items.filter((e) => e.actions.includes('approve') || e.actions.includes('reject')) ?? [];
  const blocked = (queue.data?.items.length ?? 0) - reviewable.length;

  return (
    <>
      <PageHeader title="Approvals" subtitle="Submitted expenses waiting for a decision. You cannot review your own." />
      <ErrorBanner message={queue.error?.message} />
      <Card title={`${reviewable.length} to review`}>
        <ExpenseTable items={reviewable} onChange={queue.reload} />
        {blocked > 0 && (
          <p className="mt-4 text-xs text-slate-500">
            {blocked} more {blocked === 1 ? 'is' : 'are'} hidden: your own, or over a category limit{can('expense:approve-over-limit') ? '' : ' that needs an admin'}.
          </p>
        )}
      </Card>
    </>
  );
}

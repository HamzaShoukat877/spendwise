'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useApi } from '@/lib/hooks';
import { useOrg } from '@/lib/org-context';
import type { AuditItem, Expense, Page } from '@/lib/types';
import { Card, ErrorBanner, Money, PageHeader, StatusBadge } from '@/components/ui';
import { ExpenseActions, ExpenseForm } from '@/components/expenses';
import { describeAudit } from '@/lib/audit-text';

export default function ExpenseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { org, can } = useOrg();
  const expense = useApi<Expense>(`/orgs/${org.slug}/expenses/${id}`);
  const history = useApi<Page<AuditItem>>(can('audit:read') ? `/orgs/${org.slug}/audit?entityId=${id}` : null);
  const e = expense.data;

  const reload = () => {
    expense.reload();
    history.reload();
  };

  if (expense.error) return <ErrorBanner message={expense.error.message} />;
  if (!e) return <p className="text-sm text-slate-500">Loading…</p>;

  return (
    <>
      <Link href={`/${org.slug}/expenses`} className="text-sm text-slate-500 hover:text-slate-800">← Expenses</Link>
      <PageHeader title={e.merchant} subtitle={`${e.category.name} · ${e.spentOn} · filed by ${e.submitter.name}`} actions={<StatusBadge status={e.status} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Details">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div><dt className="text-slate-500">Amount</dt><dd className="text-lg font-semibold"><Money minor={e.amountMinor} currency={e.currency} /></dd></div>
              <div><dt className="text-slate-500">Receipt</dt><dd>{e.receiptUrl ? <a className="text-brand-600" href={e.receiptUrl} target="_blank" rel="noreferrer noopener">Open receipt</a> : 'None'}</dd></div>
              <div className="col-span-2"><dt className="text-slate-500">Notes</dt><dd>{e.description || '—'}</dd></div>
              {e.rejectionReason && <div className="col-span-2 rounded-lg bg-red-50 p-3 text-red-800"><dt className="font-medium">Rejected</dt><dd>{e.rejectionReason}</dd></div>}
              {e.needsElevatedApproval && <div className="col-span-2 rounded-lg bg-amber-50 p-3 text-amber-900">Over the category limit, so an admin or owner has to approve it.</div>}
            </dl>
            <div className="mt-5"><ExpenseActions expense={e} onDone={reload} /></div>
          </Card>
          {e.editable && (
            <Card title="Edit">
              <ExpenseForm key={e.id + e.status} initial={e} onSaved={reload} />
            </Card>
          )}
        </div>
        {history.data && (
          <Card title="History">
            <ol className="space-y-3 text-sm">
              {history.data.items.map((h) => (
                <li key={h.id}>
                  <p>{describeAudit(h)}</p>
                  <p className="text-xs text-slate-500">{new Date(h.createdAt).toLocaleString()}</p>
                </li>
              ))}
            </ol>
          </Card>
        )}
      </div>
    </>
  );
}

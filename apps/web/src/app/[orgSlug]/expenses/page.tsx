'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { EXPENSE_STATUSES, type ExpenseStatus } from '@spendwise/domain';
import { useApi } from '@/lib/hooks';
import { useOrg } from '@/lib/org-context';
import type { Expense, Page } from '@/lib/types';
import { Button, Card, ErrorBanner, PageHeader } from '@/components/ui';
import { ExpenseForm, ExpenseTable } from '@/components/expenses';

function ExpensesView() {
  const { org, can } = useOrg();
  const router = useRouter();
  const params = useSearchParams();
  const [creating, setCreating] = useState(params.get('new') === '1');
  const [status, setStatus] = useState<ExpenseStatus | ''>('');
  const [mine, setMine] = useState(params.get('mine') === 'true' || !can('expense:read-all'));
  const [page, setPage] = useState(1);

  const qs = new URLSearchParams({ page: String(page), pageSize: '20', ...(status ? { status } : {}), ...(mine ? { mine: 'true' } : {}) });
  const list = useApi<Page<Expense>>(`/orgs/${org.slug}/expenses?${qs}`);
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  return (
    <>
      <PageHeader
        title="Expenses"
        subtitle={can('expense:read-all') ? 'Everything filed in this organisation' : 'Expenses you have filed'}
        actions={<Button onClick={() => setCreating((c) => !c)}>{creating ? 'Close' : 'New expense'}</Button>}
      />
      {creating && (
        <Card title="New expense" className="mb-6">
          <ExpenseForm onSaved={(e) => router.push(`/${org.slug}/expenses/${e.id}`)} />
        </Card>
      )}
      <Card
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {can('expense:read-all') && (
              <label className="flex items-center gap-1.5 text-sm text-slate-600">
                <input type="checkbox" checked={mine} onChange={(e) => (setMine(e.target.checked), setPage(1))} /> Only mine
              </label>
            )}
          </div>
        }
        title={list.data ? `${list.data.total} expense${list.data.total === 1 ? '' : 's'}` : 'Expenses'}
      >
        <div className="mb-4 flex flex-wrap gap-1.5">
          {(['', ...EXPENSE_STATUSES] as const).map((s) => (
            <button
              key={s || 'all'}
              onClick={() => (setStatus(s), setPage(1))}
              className={`rounded-full px-3 py-1 text-xs font-medium ${status === s ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
            >
              {s ? s.charAt(0) + s.slice(1).toLowerCase() : 'All'}
            </button>
          ))}
        </div>
        <ErrorBanner message={list.error?.message} />
        {list.data && <ExpenseTable items={list.data.items} onChange={list.reload} />}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span className="text-slate-500">Page {page} of {pages}</span>
            <Button variant="secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        )}
      </Card>
    </>
  );
}

export default function ExpensesPage() {
  return (
    <Suspense>
      <ExpensesView />
    </Suspense>
  );
}

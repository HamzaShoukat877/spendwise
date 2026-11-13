'use client';

import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { useOrg } from '@/lib/org-context';
import type { Expense, MonthlyReport, Page } from '@/lib/types';
import { Button, Card, Empty, Money, PageHeader } from '@/components/ui';
import { ExpenseTable } from '@/components/expenses';

export default function OverviewPage() {
  const { org, me, can } = useOrg();
  const month = new Date().toISOString().slice(0, 7);
  const report = useApi<MonthlyReport>(can('report:read') ? `/orgs/${org.slug}/reports/monthly?month=${month}` : null);
  const mine = useApi<Page<Expense>>(`/orgs/${org.slug}/expenses?mine=true&pageSize=5`);
  const queue = useApi<Page<Expense>>(can('expense:approve') ? `/orgs/${org.slug}/expenses?status=SUBMITTED&pageSize=5` : null);
  const max = Math.max(1, ...(report.data?.byCategory.map((c) => c.totalMinor) ?? []));

  return (
    <>
      <PageHeader
        title={`Hello, ${me.name.split(' ')[0]}`}
        subtitle={`${org.name} · ${org._count.memberships} member${org._count.memberships === 1 ? '' : 's'}`}
        actions={<Link href={`/${org.slug}/expenses?new=1`}><Button>New expense</Button></Link>}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        {report.data && (
          <Card title={`Spend this month · ${month}`}>
            <p className="text-3xl font-semibold tracking-tight"><Money minor={report.data.totalMinor} currency={org.currency} /></p>
            <p className="text-sm text-slate-500">Submitted, approved and reimbursed expenses</p>
            {report.data.byCategory.length ? (
              <ul className="mt-5 space-y-3">
                {report.data.byCategory.map((c) => (
                  <li key={c.categoryId}>
                    <div className="flex justify-between text-sm">
                      <span>{c.name} <span className="text-slate-400">· {c.count}</span></span>
                      <Money minor={c.totalMinor} currency={org.currency} />
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full bg-brand-600" style={{ width: `${(c.totalMinor / max) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Nothing submitted this month" />
            )}
          </Card>
        )}
        {queue.data && (
          <Card title={`Waiting for review · ${queue.data.total}`} actions={<Link className="text-sm text-brand-600" href={`/${org.slug}/approvals`}>Open queue</Link>}>
            <ExpenseTable items={queue.data.items} onChange={queue.reload} />
          </Card>
        )}
        <Card title="Your latest expenses" className="lg:col-span-2" actions={<Link className="text-sm text-brand-600" href={`/${org.slug}/expenses?mine=true`}>See all</Link>}>
          {mine.data && <ExpenseTable items={mine.data.items} onChange={mine.reload} />}
        </Card>
      </div>
    </>
  );
}

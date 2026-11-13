'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { useOrg } from '@/lib/org-context';
import type { AuditItem, Page } from '@/lib/types';
import { describeAudit } from '@/lib/audit-text';
import { Button, Card, ErrorBanner, PageHeader } from '@/components/ui';

export default function AuditPage() {
  const { org } = useOrg();
  const [page, setPage] = useState(1);
  const log = useApi<Page<AuditItem>>(`/orgs/${org.slug}/audit?page=${page}&pageSize=50`);
  const pages = log.data ? Math.max(1, Math.ceil(log.data.total / log.data.pageSize)) : 1;

  return (
    <>
      <PageHeader title="Audit log" subtitle="Every change, who made it and when. Entries cannot be edited or deleted." />
      <ErrorBanner message={log.error?.message} />
      <Card>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            {log.data?.items.map((i) => (
              <tr key={i.id}>
                <td className="whitespace-nowrap py-2.5 pr-4 text-xs text-slate-500">{new Date(i.createdAt).toLocaleString()}</td>
                <td className="py-2.5">
                  {i.entityType === 'expense' ? <Link className="hover:text-brand-700" href={`/${org.slug}/expenses/${i.entityId}`}>{describeAudit(i)}</Link> : describeAudit(i)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex items-center justify-end gap-2 text-sm">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Newer</Button>
          <span className="text-slate-500">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Older</Button>
        </div>
      </Card>
    </>
  );
}

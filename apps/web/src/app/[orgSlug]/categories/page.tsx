'use client';

import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { useOrg } from '@/lib/org-context';
import type { Category } from '@/lib/types';
import { Button, Card, Empty, ErrorBanner, Field, Input, Money, PageHeader } from '@/components/ui';

export default function CategoriesPage() {
  const { org, can } = useOrg();
  const list = useApi<Category[]>(`/orgs/${org.slug}/categories`);
  const [form, setForm] = useState({ name: '', maxAmount: '', requiresReceipt: false });
  const create = useAction(async () => {
    await api(`/orgs/${org.slug}/categories`, { method: 'POST', json: { ...form, maxAmount: form.maxAmount.trim() || null } });
    setForm({ name: '', maxAmount: '', requiresReceipt: false });
    list.reload();
  });
  const archive = useAction(async (id: string) => {
    await api(`/orgs/${org.slug}/categories/${id}`, { method: 'PATCH', json: { archived: true } });
    list.reload();
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void create.run();
  };

  return (
    <>
      <PageHeader title="Categories" subtitle="Each category sets who can approve and whether a receipt is required." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Policies" className="lg:col-span-2">
          <ErrorBanner message={archive.error?.message} />
          {list.data?.length === 0 && <Empty title="No categories yet" />}
          <ul className="divide-y divide-slate-100">
            {list.data?.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-slate-500">
                    {c.maxAmountMinor === null ? 'Any manager can approve any amount' : <>Managers approve up to <Money minor={c.maxAmountMinor} currency={org.currency} />, admins above</>}
                    {c.requiresReceipt && ' · receipt required'}
                  </p>
                </div>
                {can('category:manage') && <Button variant="ghost" onClick={() => void archive.run(c.id)}>Archive</Button>}
              </li>
            ))}
          </ul>
        </Card>
        {can('category:manage') && (
          <Card title="Add a category">
            <form onSubmit={onSubmit} className="space-y-4">
              <ErrorBanner message={create.error && !create.error.body.fields ? create.error.message : undefined} />
              <Field label="Name" error={create.error?.fieldError('name')}>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Travel" />
              </Field>
              <Field label={`Manager approval limit (${org.currency})`} hint="Leave empty for no limit" error={create.error?.fieldError('maxAmount')}>
                <Input inputMode="decimal" value={form.maxAmount} onChange={(e) => setForm({ ...form, maxAmount: e.target.value })} placeholder="500" />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.requiresReceipt} onChange={(e) => setForm({ ...form, requiresReceipt: e.target.checked })} /> Require a receipt
              </label>
              <Button type="submit" disabled={create.pending}>Add category</Button>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}

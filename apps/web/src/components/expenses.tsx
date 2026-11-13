'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import type { ExpenseAction } from '@spendwise/domain';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { useOrg } from '@/lib/org-context';
import type { Category, Expense } from '@/lib/types';
import { Button, Empty, ErrorBanner, Field, Input, Money, Select, StatusBadge } from './ui';

const VIOLATION_TEXT: Record<string, string> = {
  RECEIPT_REQUIRED: 'This category needs a receipt link before you can submit.',
  FUTURE_DATE: 'The date is in the future.',
  TOO_OLD: 'Expenses older than 90 days cannot be submitted.',
};

export function ExpenseTable({ items, onChange }: { items: Expense[]; onChange: () => void }) {
  const { org } = useOrg();
  if (!items.length) return <Empty title="No expenses here yet" hint="New expenses start as drafts until you submit them." />;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {['Date', 'Merchant', 'Category', 'Submitted by', 'Amount', 'Status', ''].map((h) => (
              <th key={h} className="px-5 pb-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((e) => (
            <tr key={e.id} className="align-top">
              <td className="whitespace-nowrap px-5 py-3 text-slate-600">{e.spentOn}</td>
              <td className="px-5 py-3">
                <Link href={`/${org.slug}/expenses/${e.id}`} className="font-medium text-slate-900 hover:text-brand-700">{e.merchant}</Link>
                {e.needsElevatedApproval && e.status === 'SUBMITTED' && <p className="text-xs text-amber-700">Over limit: needs an admin</p>}
              </td>
              <td className="px-5 py-3 text-slate-600">{e.category.name}</td>
              <td className="px-5 py-3 text-slate-600">{e.submitter.name}</td>
              <td className="px-5 py-3 font-medium"><Money minor={e.amountMinor} currency={e.currency} /></td>
              <td className="px-5 py-3"><StatusBadge status={e.status} /></td>
              <td className="px-5 py-3"><ExpenseActions expense={e} onDone={onChange} compact /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const LABEL: Record<ExpenseAction, string> = { submit: 'Submit', approve: 'Approve', reject: 'Reject', reimburse: 'Mark reimbursed' };

export function ExpenseActions({ expense, onDone, compact }: { expense: Expense; onDone: () => void; compact?: boolean }) {
  const { org } = useOrg();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const act = useAction(async (action: ExpenseAction) => {
    await api(`/orgs/${org.slug}/expenses/${expense.id}/${action}`, { method: 'POST', json: action === 'reject' ? { reason } : {} });
    setRejecting(false);
    onDone();
  });

  if (!expense.actions.length) return null;
  const violations = act.error?.body.violations?.map((v) => VIOLATION_TEXT[v.code] ?? v.code).join(' ');

  return (
    <div className="space-y-2">
      <div className={`flex flex-wrap gap-2 ${compact ? 'justify-end' : ''}`}>
        {expense.actions.map((a) =>
          a === 'reject' ? (
            <Button key={a} variant="danger" disabled={act.pending} onClick={() => setRejecting((r) => !r)}>Reject</Button>
          ) : (
            <Button key={a} variant={a === 'approve' || a === 'submit' ? 'primary' : 'secondary'} disabled={act.pending} onClick={() => void act.run(a)}>
              {LABEL[a]}
            </Button>
          ),
        )}
      </div>
      {rejecting && (
        <div className="flex gap-2">
          <Input autoFocus placeholder="Reason, shown to the submitter" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button variant="danger" disabled={reason.trim().length < 3 || act.pending} onClick={() => void act.run('reject')}>Confirm</Button>
        </div>
      )}
      <ErrorBanner message={violations || act.error?.message} />
    </div>
  );
}

export function ExpenseForm({ initial, onSaved }: { initial?: Expense; onSaved: (e: Expense) => void }) {
  const { org } = useOrg();
  const categories = useApi<Category[]>(`/orgs/${org.slug}/categories`);
  const [form, setForm] = useState({
    categoryId: initial?.category.id ?? '',
    amount: initial ? (initial.amountMinor / 100).toFixed(2) : '',
    spentOn: initial?.spentOn ?? new Date().toISOString().slice(0, 10),
    merchant: initial?.merchant ?? '',
    description: initial?.description ?? '',
    receiptUrl: initial?.receiptUrl ?? '',
  });
  const save = useAction(async () => {
    const json = { ...form, receiptUrl: form.receiptUrl.trim() || null };
    const saved = initial
      ? await api<Expense>(`/orgs/${org.slug}/expenses/${initial.id}`, { method: 'PATCH', json })
      : await api<Expense>(`/orgs/${org.slug}/expenses`, { method: 'POST', json });
    onSaved(saved);
  });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const selected = categories.data?.find((c) => c.id === form.categoryId);
  const fe = (p: string) => save.error?.fieldError(p);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };

  if (categories.data && categories.data.length === 0) {
    return <Empty title="No categories yet" hint="An admin needs to add at least one category before expenses can be filed." />;
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><ErrorBanner message={save.error && !save.error.body.fields ? save.error.message : undefined} /></div>
      <Field label="Merchant" error={fe('merchant')}>
        <Input required value={form.merchant} onChange={set('merchant')} placeholder="e.g. Lufthansa" />
      </Field>
      <Field label="Category" error={fe('categoryId')} hint={selected ? policyHint(selected, org.currency) : undefined}>
        <Select required value={form.categoryId} onChange={set('categoryId')}>
          <option value="" disabled>Choose…</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label={`Amount (${org.currency})`} error={fe('amount')}>
        <Input required inputMode="decimal" value={form.amount} onChange={set('amount')} placeholder="125.50" />
      </Field>
      <Field label="Date" error={fe('spentOn')}>
        <Input required type="date" value={form.spentOn} onChange={set('spentOn')} max={new Date().toISOString().slice(0, 10)} />
      </Field>
      <Field label="Receipt link" error={fe('receiptUrl')} hint={selected?.requiresReceipt ? 'Required for this category' : 'Optional'}>
        <Input type="url" value={form.receiptUrl} onChange={set('receiptUrl')} placeholder="https://…" />
      </Field>
      <Field label="Notes" error={fe('description')}>
        <Input value={form.description} onChange={set('description')} placeholder="Who, what, why" />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={save.pending}>{save.pending ? 'Saving…' : initial ? 'Save changes' : 'Save draft'}</Button>
      </div>
    </form>
  );
}

function policyHint(c: Category, currency: string) {
  const parts = [];
  if (c.maxAmountMinor !== null) parts.push(`Managers approve up to ${(c.maxAmountMinor / 100).toFixed(2)} ${currency}`);
  if (c.requiresReceipt) parts.push('receipt required');
  return parts.join(' · ') || undefined;
}

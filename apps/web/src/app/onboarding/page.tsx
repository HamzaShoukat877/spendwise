'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { Button, ErrorBanner, Field, Input, Select } from '@/components/ui';

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const create = useAction(async () => {
    const org = await api<{ slug: string }>('/orgs', { method: 'POST', json: { name, slug: slug || slugify(name), currency } });
    router.push(`/${org.slug}`);
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void create.run();
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={onSubmit} className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div>
          <h1 className="text-xl font-semibold">Set up your organisation</h1>
          <p className="mt-1 text-sm text-slate-500">You will be its owner. You can invite your team next.</p>
        </div>
        <ErrorBanner message={create.error && !create.error.body.fields ? create.error.message : undefined} />
        <Field label="Organisation name" error={create.error?.fieldError('name')}>
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Studio" />
        </Field>
        <Field label="URL" error={create.error?.fieldError('slug')} hint={`spendwise.app/${slug || slugify(name) || 'your-team'}`}>
          <Input value={slug} onChange={(e) => setSlug(slugify(e.target.value))} placeholder={slugify(name) || 'acme'} />
        </Field>
        <Field label="Currency">
          <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {['EUR', 'USD', 'GBP', 'PKR', 'AED'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Button type="submit" className="w-full" disabled={create.pending || name.length < 2}>
          {create.pending ? 'Creating…' : 'Create organisation'}
        </Button>
      </form>
    </main>
  );
}

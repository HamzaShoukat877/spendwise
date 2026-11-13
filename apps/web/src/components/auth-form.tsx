'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import type { Me } from '@/lib/types';
import { Button, ErrorBanner, Field, Input } from './ui';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const submit = useAction(async () => {
    await api(`/auth/${mode}`, { method: 'POST', json: mode === 'login' ? { email: form.email, password: form.password } : form });
    if (next?.startsWith('/')) return router.push(next);
    const me = await api<Me>('/auth/me');
    router.push(me.memberships[0] ? `/${me.memberships[0].org.slug}` : '/onboarding');
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit.run();
  };
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-ledger px-4 py-10">
      <Link href="/" className="text-lg font-bold tracking-tight text-paper">Spendwise</Link>
      <form onSubmit={onSubmit} className="w-full max-w-sm space-y-5 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div>
          <h1 className="text-xl font-semibold">{mode === 'login' ? 'Sign in' : 'Create your account'}</h1>
        </div>
        <ErrorBanner message={submit.error && !submit.error.body.fields ? submit.error.message : undefined} />
        {mode === 'register' && (
          <Field label="Full name" error={submit.error?.fieldError('name')}>
            <Input autoComplete="name" required value={form.name} onChange={set('name')} />
          </Field>
        )}
        <Field label="Work email" error={submit.error?.fieldError('email')}>
          <Input type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Password" error={submit.error?.fieldError('password')} hint={mode === 'register' ? 'At least 10 characters, with a letter and a number' : undefined}>
          <Input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required value={form.password} onChange={set('password')} />
        </Field>
        <Button type="submit" className="w-full" disabled={submit.pending}>
          {submit.pending ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </Button>
        <p className="text-center text-sm text-slate-500">
          {mode === 'login' ? (
            <>No account? <Link className="font-medium text-brand-600" href={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create one</Link></>
          ) : (
            <>Already have one? <Link className="font-medium text-brand-600" href="/login">Sign in</Link></>
          )}
        </p>
      </form>
    </main>
  );
}

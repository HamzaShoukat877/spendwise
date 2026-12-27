'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { safeNext } from '@/lib/safe-next';
import type { Me } from '@/lib/types';
import { Button, Field, Input } from './ui';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  // Someone who is already signed in has no reason to see this form: send them on.
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const signedIn = await isSignedIn();
      if (cancelled) return;
      if (signedIn) router.replace(next ?? '/app');
      else setChecking(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [next, router]);

  const submit = useAction(async () => {
    await api(`/auth/${mode}`, { method: 'POST', json: mode === 'login' ? { email: form.email, password: form.password } : form });
    if (next) return router.replace(next);
    const me = await api<Me>('/auth/me');
    router.replace(me.memberships[0] ? `/${me.memberships[0].org.slug}` : '/onboarding');
  }, { success: mode === 'login' ? 'Welcome back' : 'Your account is ready' });

  const demo = useAction(async () => {
    await api('/auth/demo', { method: 'POST' });
    const me = await api<Me>('/auth/me');
    router.replace(`/${me.memberships[0]!.org.slug}`);
  }, { success: 'Your demo workspace is ready' });

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-ledger px-4">
        <p className="text-sm text-paper/80" role="status">Checking your session…</p>
      </main>
    );
  }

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
        {mode === 'login' && (
          <div className="space-y-2 border-t border-slate-200 pt-5">
            <Button type="button" variant="secondary" className="w-full" disabled={demo.pending} onClick={() => void demo.run()}>
              {demo.pending ? 'Setting up your demo…' : 'Try the demo'}
            </Button>
            <p className="text-center text-xs text-slate-500">No sign-up. You get a private sample workspace that is deleted after 24 hours.</p>
          </div>
        )}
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

/** Valid access token, or a refresh token that can still be exchanged for one. */
async function isSignedIn(): Promise<boolean> {
  try {
    const session = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' }).then((r) => r.json() as Promise<{ authenticated: boolean }>);
    if (session.authenticated) return true;
    const refreshed = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
    return refreshed.ok;
  } catch {
    return false;
  }
}

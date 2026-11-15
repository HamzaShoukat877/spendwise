'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { Button, ErrorBanner } from '@/components/ui';

function AcceptInvite() {
  const router = useRouter();
  const token = useSearchParams().get('token') ?? '';
  const accept = useAction(async () => {
    const res = await api<{ org: { slug: string } }>('/invitations/accept', { method: 'POST', json: { token } });
    router.replace(`/${res.org.slug}`);
  }, { success: 'Welcome to the team', errorToast: false });

  useEffect(() => {
    if (token) void accept.run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const needsLogin = accept.error instanceof ApiError && accept.error.status === 401;
  const here = `/invite?token=${encodeURIComponent(token)}`;

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-lg font-semibold">Joining your team</h1>
        {!token && <ErrorBanner message="This link is missing its invitation token." />}
        {accept.pending && <p className="text-sm text-slate-500">Accepting invitation…</p>}
        {needsLogin ? (
          <>
            <p className="text-sm text-slate-600">Sign in or create an account with the email the invitation was sent to.</p>
            <div className="flex justify-center gap-2">
              <Link href={`/login?next=${encodeURIComponent(here)}`}><Button>Sign in</Button></Link>
              <Link href={`/register?next=${encodeURIComponent(here)}`}><Button variant="secondary">Create account</Button></Link>
            </div>
          </>
        ) : (
          <ErrorBanner message={accept.error?.message} />
        )}
      </div>
    </main>
  );
}

export default function InvitePage() {
  return (
    <Suspense>
      <AcceptInvite />
    </Suspense>
  );
}

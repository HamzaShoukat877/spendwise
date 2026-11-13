'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useApi } from '@/lib/hooks';
import type { Me } from '@/lib/types';

/** /app: sends people to their first organisation, onboarding, or sign-in. */
export default function AppEntry() {
  const router = useRouter();
  const { data, error } = useApi<Me>('/auth/me');

  useEffect(() => {
    if (error) router.replace('/login');
    else if (data) router.replace(data.memberships[0] ? `/${data.memberships[0].org.slug}` : '/onboarding');
  }, [data, error, router]);

  return <p className="p-10 text-sm text-slate-500">Loading…</p>;
}

'use client';

import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, type ReactNode } from 'react';
import type { Permission } from '@spendwise/domain';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { OrgProvider } from '@/lib/org-context';
import type { Me, Org } from '@/lib/types';

const NAV: { href: string; label: string; needs?: Permission }[] = [
  { href: '', label: 'Overview' },
  { href: '/expenses', label: 'Expenses' },
  { href: '/approvals', label: 'Approvals', needs: 'expense:approve' },
  { href: '/members', label: 'Members' },
  { href: '/categories', label: 'Categories' },
  { href: '/audit', label: 'Audit log', needs: 'audit:read' },
];

export default function OrgLayout({ children }: { children: ReactNode }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const me = useApi<Me>('/auth/me');
  const org = useApi<Org>(`/orgs/${orgSlug}`);

  useEffect(() => {
    if (me.error?.status === 401 || org.error?.status === 401) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [me.error, org.error, pathname, router]);

  const value = useMemo(
    () => (me.data && org.data ? { me: me.data, org: org.data, can: (p: Permission) => org.data!.permissions.includes(p) } : null),
    [me.data, org.data],
  );

  if (org.error?.status === 404) return <p className="p-10 text-sm text-slate-600">Organisation not found, or you are not a member. <Link className="text-brand-600" href="/">Go home</Link></p>;
  if (!value) return <p className="p-10 text-sm text-slate-500">Loading…</p>;

  const signOut = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
      toast.success('You are signed out');
    } catch {
      // The cookies may survive if the server could not be reached; say so rather than pretend.
      toast.error("We couldn't reach the server to sign you out", { description: 'Close this browser window to end the session on this device.', duration: 8000 });
    }
    router.replace('/login');
  };

  return (
    <OrgProvider value={value}>
      <div className="flex min-h-screen">
        <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
          <div className="border-b border-slate-100 px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Spendwise</p>
            <select
              aria-label="Switch organisation"
              className="mt-1 w-full truncate bg-transparent text-sm font-semibold focus:outline-none"
              value={orgSlug}
              onChange={(e) => router.push(e.target.value === '__new' ? '/onboarding' : `/${e.target.value}`)}
            >
              {value.me.memberships.map((m) => (
                <option key={m.org.id} value={m.org.slug}>{m.org.name}</option>
              ))}
              <option value="__new">+ New organisation</option>
            </select>
          </div>
          <nav className="flex-1 space-y-0.5 p-3">
            {NAV.filter((n) => !n.needs || value.can(n.needs)).map((n) => {
              const href = `/${orgSlug}${n.href}`;
              const active = n.href === '' ? pathname === href : pathname.startsWith(href);
              return (
                <Link key={n.label} href={href} className={`block rounded-lg px-3 py-2 text-sm ${active ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="border-t border-slate-100 p-4 text-sm">
            <p className="truncate font-medium">{value.me.name}</p>
            <p className="text-xs text-slate-500">{value.org.role.toLowerCase()}</p>
            <button onClick={signOut} className="mt-2 text-xs text-slate-500 hover:text-slate-800">Sign out</button>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">
          <nav aria-label="Sections" className="-mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pb-2 md:hidden">
            {NAV.filter((n) => !n.needs || value.can(n.needs)).map((n) => (
              <Link key={n.label} href={`/${orgSlug}${n.href}`} className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
                {n.label}
              </Link>
            ))}
          </nav>
          {children}
        </main>
      </div>
    </OrgProvider>
  );
}

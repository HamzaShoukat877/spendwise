'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { canAssignRole, ROLES, type Role } from '@spendwise/domain';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { useOrg } from '@/lib/org-context';
import type { Member } from '@/lib/types';
import { Button, Card, ErrorBanner, Field, Input, PageHeader, Select } from '@/components/ui';

interface Invitation { id: string; email: string; role: Role; expiresAt: string }

export default function MembersPage() {
  const { org, me, can } = useOrg();
  const router = useRouter();
  const members = useApi<Member[]>(`/orgs/${org.slug}/members`);
  const invites = useApi<Invitation[]>(can('member:invite') ? `/orgs/${org.slug}/invitations` : null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('MEMBER');
  const [link, setLink] = useState<string>();

  const invite = useAction(async () => {
    const res = await api<{ token: string }>(`/orgs/${org.slug}/invitations`, { method: 'POST', json: { email, role } });
    setLink(`${window.location.origin}/invite?token=${res.token}`);
    setEmail('');
    invites.reload();
  }, { success: 'Invite link created. Copy it below and send it.' });
  const change = useAction(async (userId: string, next: Role) => {
    await api(`/orgs/${org.slug}/members/${userId}`, { method: 'PATCH', json: { role: next } });
    members.reload();
  }, { success: (_r, _id, next) => `Role changed to ${next.toLowerCase()}` });
  const remove = useAction(async (userId: string) => {
    await api(`/orgs/${org.slug}/members/${userId}`, { method: 'DELETE' });
    if (userId === me.id) return router.replace('/app');
    members.reload();
  }, { success: (_r, userId) => (userId === me.id ? `You left ${org.name}` : 'Removed from the team') });

  const onInvite = (e: FormEvent) => {
    e.preventDefault();
    void invite.run();
  };
  const grantable = ROLES.filter((r) => r !== 'OWNER' && (r === 'MEMBER' || canAssignRole(org.role, 'MEMBER', r)));

  return (
    <>
      <PageHeader title="Members" subtitle={`${members.data?.length ?? '…'} people in ${org.name}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Team" className="lg:col-span-2">
          <ErrorBanner message={members.error?.message} />
          <ul className="divide-y divide-slate-100">
            {members.data?.map((m) => {
              const options = ROLES.filter((r) => r === m.role || canAssignRole(org.role, m.role, r));
              const editable = m.user.id !== me.id && options.length > 1;
              return (
                <li key={m.user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium">{m.user.name}{m.user.id === me.id && <span className="text-slate-400"> (you)</span>}</p>
                    <p className="text-xs text-slate-500">{m.user.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {editable ? (
                      <Select aria-label={`Role for ${m.user.name}`} className="w-32" value={m.role} disabled={change.pending} onChange={(e) => void change.run(m.user.id, e.target.value as Role)}>
                        {options.map((r) => <option key={r} value={r}>{r.toLowerCase()}</option>)}
                      </Select>
                    ) : (
                      <span className="text-sm text-slate-600">{m.role.toLowerCase()}</span>
                    )}
                    {(m.user.id === me.id || (can('member:remove') && editable)) && (
                      <Button variant="ghost" disabled={remove.pending} onClick={() => void remove.run(m.user.id)}>{m.user.id === me.id ? 'Leave' : 'Remove'}</Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
        {can('member:invite') && (
          <Card title="Invite someone">
            <form onSubmit={onInvite} className="space-y-4">
              <Field label="Email" error={invite.error?.fieldError('email')}>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Role">
                <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  {grantable.map((r) => <option key={r} value={r}>{r.toLowerCase()}</option>)}
                </Select>
              </Field>
              <Button type="submit" disabled={invite.pending}>Create invite link</Button>
            </form>
            {link && (
              <div className="mt-4 space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                <p className="font-medium text-slate-700">Send this link. It works once and expires in 7 days.</p>
                <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
              </div>
            )}
            {!!invites.data?.length && (
              <div className="mt-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pending</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {invites.data.map((i) => <li key={i.id}>{i.email} <span className="text-slate-400">· {i.role.toLowerCase()}</span></li>)}
                </ul>
              </div>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

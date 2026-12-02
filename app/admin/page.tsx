'use client';

import { useCallback, useState } from 'react';
import { useLoad } from '@/lib/use-load';
import PageShell from '@/components/PageShell';
import Avatar from '@/components/Avatar';
import { Button, Card, Field, Notice } from '@/components/ui';
import { api, errorMessage } from '@/lib/api-client';
import { useMe } from '@/lib/use-me';

interface InviteRow {
  id: string;
  email: string | null;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  maxUses: number;
  useCount: number;
  status: 'active' | 'used' | 'expired' | 'revoked';
}

interface MemberRow {
  id: string;
  username: string | null;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  role: 'OWNER' | 'MEMBER';
  disabled: boolean;
  isYou: boolean;
}

interface NewInvite {
  link: string;
  expiresAt: string;
  emailed: boolean;
  emailError: string | null;
}

const STATUS_STYLE: Record<InviteRow['status'], string> = {
  active: 'text-emerald-400',
  used: 'text-gray-400',
  expired: 'text-gray-500',
  revoked: 'text-gray-500',
};

function InvitesCard() {
  const [invites, setInvites] = useState<InviteRow[] | null>(null);
  const [email, setEmail] = useState('');
  const [days, setDays] = useState(7);
  const [maxUses, setMaxUses] = useState(1);
  const [sendEmail, setSendEmail] = useState(true);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<NewInvite | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ invites: InviteRow[] }>('/api/admin/invites');
      setInvites(data.invites);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useLoad(load);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setCreated(null);
    setCopied(false);
    try {
      const data = await api<Omit<NewInvite, 'link'> & { path: string }>('/api/admin/invites', {
        method: 'POST',
        body: { email: email || undefined, expiresInDays: days, maxUses, sendEmail },
      });
      setCreated({ ...data, link: `${window.location.origin}${data.path}` });
      setEmail('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const copy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const revoke = async (id: string) => {
    setError(null);
    try {
      await api(`/api/admin/invites/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card title="Invites">
      <p className="text-sm text-gray-400 mb-4">
        An invite link is the only way to get an account. Anyone holding a link can use it, so send it privately.
      </p>
      <form onSubmit={create} className="space-y-4">
        <Field
          id="invite-email"
          label="Email (optional)"
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          hint="With an email, the invite only works for that address."
        />
        <div className="flex flex-wrap gap-4">
          <div>
            <label htmlFor="invite-days" className="block text-sm font-medium mb-1.5 text-gray-200">
              Expires in
            </label>
            <select
              id="invite-days"
              value={days}
              onChange={e => setDays(Number(e.target.value))}
              className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 focus:outline-none focus:border-red-500"
            >
              <option value={1}>1 day</option>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
            </select>
          </div>
          {!email && (
            <div>
              <label htmlFor="invite-uses" className="block text-sm font-medium mb-1.5 text-gray-200">
                Can be used by
              </label>
              <select
                id="invite-uses"
                value={maxUses}
                onChange={e => setMaxUses(Number(e.target.value))}
                className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 focus:outline-none focus:border-red-500"
              >
                <option value={1}>1 person</option>
                <option value={5}>5 people</option>
                <option value={10}>10 people</option>
              </select>
            </div>
          )}
        </div>
        {email && (
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input type="checkbox" checked={sendEmail} onChange={e => setSendEmail(e.target.checked)} />
            Email the invite to them
          </label>
        )}
        <Button type="submit" disabled={creating}>
          {creating ? 'Creating…' : 'Create invite'}
        </Button>
      </form>

      {error && (
        <div className="mt-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {created && (
        <div className="mt-5 border border-emerald-800 bg-emerald-950/40 rounded-lg p-4">
          <p className="text-sm text-emerald-200 mb-2">
            {created.emailed ? 'Invite emailed. ' : ''}Copy the link now: it is not shown again.
          </p>
          {created.emailError && <p className="text-sm text-amber-300 mb-2">{created.emailError}</p>}
          <div className="flex gap-2">
            <input
              readOnly
              value={created.link}
              aria-label="Invite link"
              onFocus={e => e.target.select()}
              className="flex-1 min-w-0 bg-black/50 border border-gray-700 rounded-lg px-3 py-2 text-sm font-mono"
            />
            <Button variant="secondary" small onClick={() => copy(created.link)}>
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </div>
      )}

      <div className="mt-6">
        {!invites ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : invites.length === 0 ? (
          <p className="text-sm text-gray-500">No invites yet.</p>
        ) : (
          <ul className="divide-y divide-gray-800">
            {invites.map(invite => (
              <li key={invite.id} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">
                    {invite.email ?? (invite.maxUses > 1 ? `Link for ${invite.maxUses} people` : 'Link')}
                    <span className={`ml-2 text-xs capitalize ${STATUS_STYLE[invite.status]}`}>{invite.status}</span>
                  </div>
                  <div className="text-xs text-gray-500">
                    Used {invite.useCount} of {invite.maxUses} ·{' '}
                    {invite.status === 'active' ? 'expires' : 'expiry'} {new Date(invite.expiresAt).toLocaleDateString()}
                  </div>
                </div>
                {invite.status === 'active' && (
                  <Button variant="danger" small onClick={() => revoke(invite.id)}>
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function MembersCard() {
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ members: MemberRow[] }>('/api/admin/members');
      setMembers(data.members);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useLoad(load);

  const update = async (member: MemberRow, body: { role?: string; disabled?: boolean }) => {
    setError(null);
    if (body.disabled && !window.confirm(`Disable ${member.displayName}? They are signed out everywhere and can't sign in until you enable them again.`)) {
      return;
    }
    if (body.role === 'OWNER' && !window.confirm(`Make ${member.displayName} an owner? Owners can invite people, manage members and do everything you can.`)) {
      return;
    }
    try {
      await api(`/api/admin/members/${member.id}`, { method: 'PATCH', body });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card title="Members">
      {error && (
        <div className="mb-4">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      {!members ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : (
        <ul className="divide-y divide-gray-800">
          {members.map(member => (
            <li key={member.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={member.displayName} url={member.avatarUrl} />
                <div className="min-w-0">
                  <div className={`text-sm font-medium truncate ${member.disabled ? 'text-gray-500 line-through' : ''}`}>
                    {member.displayName}
                    {member.isYou && <span className="ml-2 text-xs text-gray-400 no-underline">You</span>}
                  </div>
                  <div className="text-xs text-gray-500 truncate">
                    {member.username ? `@${member.username} · ` : ''}
                    {member.email} · {member.role === 'OWNER' ? 'Owner' : 'Member'}
                    {member.disabled ? ' · Disabled' : ''}
                  </div>
                </div>
              </div>
              {!member.isYou && (
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    small
                    onClick={() => update(member, { role: member.role === 'OWNER' ? 'MEMBER' : 'OWNER' })}
                  >
                    {member.role === 'OWNER' ? 'Make member' : 'Make owner'}
                  </Button>
                  <Button
                    variant={member.disabled ? 'secondary' : 'danger'}
                    small
                    onClick={() => update(member, { disabled: !member.disabled })}
                  >
                    {member.disabled ? 'Enable' : 'Disable'}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function AdminPage() {
  const { me } = useMe();
  return (
    <PageShell title="Admin" me={me}>
      {!me ? (
        <p className="text-gray-400">Loading…</p>
      ) : me.role !== 'OWNER' ? (
        <Notice kind="error">Only owners can open this page.</Notice>
      ) : (
        <div className="space-y-6">
          <InvitesCard />
          <MembersCard />
        </div>
      )}
    </PageShell>
  );
}

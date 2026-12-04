'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useLoad } from '@/lib/use-load';
import PageShell from '@/components/PageShell';
import Avatar from '@/components/Avatar';
import { BrowseIcon } from '@/components/icons';
import { Button, Card, Notice, StatTile } from '@/components/ui';
import { api, errorMessage } from '@/lib/api-client';
import { useMe, type Me } from '@/lib/use-me';
import { PERMISSIONS, permissionChangeError, type PermissionKey, type PermissionSet } from '@/lib/permissions';

interface MemberRow {
  id: string;
  username: string | null;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  role: 'OWNER' | 'MEMBER';
  disabled: boolean;
  isYou: boolean;
  permissions: PermissionSet;
}

/** The viewer in the shape the permission rules want. */
function asActor(me: Me) {
  return {
    id: me.id,
    role: me.role,
    canManageUsers: me.permissions.manageUsers,
    canDownload: me.permissions.download,
    canUpload: me.permissions.upload,
    canCreateParties: me.permissions.createParties,
  };
}

function Switch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative shrink-0 h-6 w-11 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-40 disabled:cursor-not-allowed ${
        checked ? 'bg-red-600' : 'bg-gray-700'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-5' : ''
        }`}
      />
    </button>
  );
}

function MemberCard({ member, me, onChanged }: { member: MemberRow; me: Me; onChanged: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isOwner = me.role === 'OWNER';
  const actor = asActor(me);

  const patch = async (body: Record<string, unknown>) => {
    setError(null);
    setBusy(true);
    try {
      await api(`/api/admin/members/${member.id}`, { method: 'PATCH', body });
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const setPermission = (key: PermissionKey, granted: boolean) => patch({ permissions: { [key]: granted } });

  const toggleDisabled = () => {
    if (
      !member.disabled &&
      !window.confirm(
        `Disable ${member.displayName}? They are signed out everywhere and can't sign in until they are enabled again.`
      )
    ) {
      return;
    }
    return patch({ disabled: !member.disabled });
  };

  const toggleRole = () => {
    if (
      member.role !== 'OWNER' &&
      !window.confirm(
        `Make ${member.displayName} an owner? Owners can invite people, manage everyone and do everything you can.`
      )
    ) {
      return;
    }
    return patch({ role: member.role === 'OWNER' ? 'MEMBER' : 'OWNER' });
  };

  // Mirrors disableError() in lib/users.ts; the server decides.
  const mayDisable = !member.isYou && (isOwner || (member.role !== 'OWNER' && !member.permissions.manageUsers));

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar name={member.displayName} url={member.avatarUrl} size={44} />
          <div className="min-w-0">
            <div className={`font-semibold truncate ${member.disabled ? 'text-gray-500 line-through' : ''}`}>
              {member.displayName}
              {member.isYou && <span className="ml-2 text-xs text-gray-400">You</span>}
            </div>
            <div className="text-xs text-gray-500 truncate">
              {[
                member.username ? `@${member.username}` : null,
                member.email,
                member.role === 'OWNER' ? 'Owner' : 'Member',
                member.disabled ? 'Disabled' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {isOwner && !member.isYou && (
            <Button variant="secondary" small disabled={busy} onClick={toggleRole}>
              {member.role === 'OWNER' ? 'Make member' : 'Make owner'}
            </Button>
          )}
          {mayDisable && (
            <Button variant={member.disabled ? 'secondary' : 'danger'} small disabled={busy} onClick={toggleDisabled}>
              {member.disabled ? 'Enable' : 'Disable'}
            </Button>
          )}
        </div>
      </div>

      {member.role === 'OWNER' ? (
        <p className="mt-4 text-sm text-gray-400">Owners can do everything.</p>
      ) : (
        <ul className="mt-4 divide-y divide-gray-800 border-t border-gray-800">
          {PERMISSIONS.map(permission => {
            const blocked = permissionChangeError(actor, member, permission.key);
            return (
              <li key={permission.key} className="py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-medium">{permission.label}</div>
                  <div className="text-xs text-gray-400">{blocked ?? permission.description}</div>
                </div>
                <Switch
                  checked={member.permissions[permission.key]}
                  disabled={busy || blocked !== null}
                  label={`${permission.label}: ${member.displayName}`}
                  onChange={value => setPermission(permission.key, value)}
                />
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <div className="mt-3">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
    </Card>
  );
}

function Members({ me }: { me: Me }) {
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [filter, setFilter] = useState('');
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

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!members) return <p className="text-gray-400">Loading…</p>;

  const needle = filter.trim().toLowerCase();
  const shown = members.filter(
    member =>
      !needle ||
      member.displayName.toLowerCase().includes(needle) ||
      (member.username ?? '').includes(needle) ||
      (member.email ?? '').toLowerCase().includes(needle)
  );
  const active = members.filter(member => !member.disabled);
  const owners = members.filter(member => member.role === 'OWNER').length;
  const count = (key: PermissionKey) => active.filter(member => member.role === 'OWNER' || member.permissions[key]).length;

  return (
    <div>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <StatTile label="People" value={active.length} hint={owners === 1 ? '1 owner' : `${owners} owners`} />
        <StatTile label="Can download shows" value={count('download')} hint="owners included" />
        <StatTile label="Can upload" value={count('upload')} hint="owners included" />
        <StatTile
          label="Disabled"
          value={members.length - active.length}
          hint={members.length === active.length ? 'everyone can sign in' : 'cannot sign in'}
        />
      </div>

      <div className="mt-7 mb-4 flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full sm:w-80">
          <span className="sr-only">Filter people</span>
          <BrowseIcon
            width={18}
            height={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
          />
          <input
            value={filter}
            onChange={event => setFilter(event.target.value)}
            placeholder="Filter by name, username or email"
            className="w-full h-10 pl-10 pr-3 rounded-lg bg-gray-900 border border-gray-700 text-sm focus:outline-none focus:border-gray-400"
          />
        </label>
        {me.role === 'OWNER' && (
          <Link href="/admin" className="inline-flex items-center h-10 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-sm font-semibold">
            Invite someone
          </Link>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-gray-400">Nobody matches that.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 items-start">
          {shown.map(member => (
            <MemberCard key={member.id} member={member} me={me} onChanged={load} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function UsersPage() {
  const { me } = useMe();
  return (
    <PageShell
      title="Users"
      subtitle="Choose what each person may do. New accounts can create watch parties and nothing else on this list."
      me={me}
      width="max-w-6xl"
    >
      {!me ? (
        <p className="text-gray-400">Loading…</p>
      ) : !me.permissions.manageUsers ? (
        <Notice kind="error">You don&apos;t have permission to configure users.</Notice>
      ) : (
        <Members me={me} />
      )}
    </PageShell>
  );
}

'use client';

import { useCallback, useState } from 'react';
import { useLoad } from '@/lib/use-load';
import PageShell from '@/components/PageShell';
import AvatarPicker from '@/components/AvatarPicker';
import { Button, Card, Field, Notice } from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { useMe, type Me } from '@/lib/use-me';
import { PASSWORD_MIN } from '@/lib/account-rules';

type Saved = { kind: 'success' | 'error'; text: string } | null;

function ProfileCard({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [displayName, setDisplayName] = useState(me.displayName);
  const [username, setUsername] = useState(me.username ?? '');
  const [email, setEmail] = useState(me.email);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Saved>(null);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setSaved(null);
    try {
      await api('/api/me', { method: 'PATCH', body: { displayName, email, ...(username ? { username } : {}) } });
      await reload();
      setSaved({ kind: 'success', text: 'Profile saved.' });
    } catch (error) {
      if (error instanceof ApiError && error.field) {
        setErrors({ [error.field]: error.message });
      } else {
        setSaved({ kind: 'error', text: errorMessage(error) });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Profile">
      <div className="mb-6">
        <AvatarPicker name={me.displayName} url={me.avatarUrl} onChanged={reload} />
      </div>
      <form onSubmit={save} className="space-y-4" noValidate>
        <Field
          id="displayName"
          label="Display name"
          value={displayName}
          onChange={e => setDisplayName(e.target.value)}
          error={errors.displayName}
          hint="The name shown on your comments and in watch parties."
        />
        <Field
          id="username"
          label="Username"
          value={username}
          onChange={e => setUsername(e.target.value)}
          autoCapitalize="none"
          spellCheck={false}
          error={errors.username}
          hint={
            me.username
              ? 'You sign in with this, and friends find you by it.'
              : 'Pick one so you can sign in with your own password and friends can find you.'
          }
        />
        <Field
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          error={errors.email}
          hint="Never shown to other people."
        />
        {saved && <Notice kind={saved.kind}>{saved.text}</Notice>}
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save profile'}
        </Button>
      </form>
    </Card>
  );
}

function PasswordCard({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Saved>(null);
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setSaved(null);
    try {
      await api('/api/me/password', { method: 'POST', body: { currentPassword, newPassword } });
      setCurrentPassword('');
      setNewPassword('');
      await reload();
      setSaved({ kind: 'success', text: 'Password saved. Your other devices were signed out.' });
    } catch (error) {
      if (error instanceof ApiError && error.field) {
        setErrors({ [error.field]: error.message });
      } else {
        setSaved({ kind: 'error', text: errorMessage(error) });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title={me.hasPassword ? 'Change password' : 'Set a password'}>
      {!me.hasPassword && (
        <p className="text-sm text-gray-400 mb-4">
          This account has no password of its own yet. Set one (and a username above) to sign in without the
          household password.
        </p>
      )}
      <form onSubmit={save} className="space-y-4" noValidate>
        {me.hasPassword && (
          <Field
            id="currentPassword"
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={e => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            error={errors.currentPassword}
          />
        )}
        <Field
          id="newPassword"
          label="New password"
          type="password"
          value={newPassword}
          onChange={e => setNewPassword(e.target.value)}
          autoComplete="new-password"
          error={errors.newPassword}
          hint={`At least ${PASSWORD_MIN} characters.`}
        />
        {saved && <Notice kind={saved.kind}>{saved.text}</Notice>}
        <Button type="submit" disabled={saving || !newPassword}>
          {saving ? 'Saving…' : 'Save password'}
        </Button>
      </form>
    </Card>
  );
}

interface SessionRow {
  id: string;
  userAgent: string | null;
  ip: string | null;
  lastSeenAt: string;
  current: boolean;
}

function describeDevice(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device';
  const browser =
    /Edg\//.test(userAgent) ? 'Edge' :
    /Firefox\//.test(userAgent) ? 'Firefox' :
    /Chrome\//.test(userAgent) ? 'Chrome' :
    /Safari\//.test(userAgent) ? 'Safari' : 'Browser';
  const system =
    /iPhone/.test(userAgent) ? 'iPhone' :
    /iPad/.test(userAgent) ? 'iPad' :
    /Android/.test(userAgent) ? 'Android' :
    /Windows/.test(userAgent) ? 'Windows' :
    /Mac OS X/.test(userAgent) ? 'Mac' :
    /Linux/.test(userAgent) ? 'Linux' : 'unknown system';
  return `${browser} on ${system}`;
}

function SessionsCard() {
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ sessions: SessionRow[] }>('/api/me/sessions');
      setSessions(data.sessions);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useLoad(load);

  const revoke = async (id: string) => {
    setError(null);
    try {
      await api(`/api/me/sessions/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Card title="Signed-in devices">
      {error && <Notice kind="error">{error}</Notice>}
      {!sessions ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : (
        <ul className="divide-y divide-gray-800">
          {sessions.map(session => (
            <li key={session.id} className="py-3 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-medium">
                  {describeDevice(session.userAgent)}
                  {session.current && <span className="ml-2 text-xs text-emerald-400">This device</span>}
                </div>
                <div className="text-xs text-gray-500">
                  Last active {new Date(session.lastSeenAt).toLocaleString()}
                  {session.ip ? ` · ${session.ip}` : ''}
                </div>
              </div>
              {!session.current && (
                <Button variant="secondary" small onClick={() => revoke(session.id)}>
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function PrivacyCard({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (shareActivity: boolean) => {
    setSaving(true);
    setError(null);
    try {
      await api('/api/me', { method: 'PATCH', body: { shareActivity } });
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Privacy">
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={me.shareActivity}
          disabled={saving}
          onChange={e => toggle(e.target.checked)}
          className="mt-1 w-4 h-4 accent-red-600"
        />
        <span>
          <span className="block text-sm font-medium">Show friends what I watch</span>
          <span className="block text-xs text-gray-500 mt-0.5">
            Your picture appears under a show for your friends while you are watching it and after you have
            watched it. Your ratings, comments and recommendations are always visible.
          </span>
        </span>
      </label>
      {error && (
        <div className="mt-3">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
    </Card>
  );
}

export default function SettingsPage() {
  const { me, reload } = useMe();
  return (
    <PageShell title="Settings" me={me}>
      {!me ? (
        <p className="text-gray-400">Loading…</p>
      ) : (
        <div className="space-y-6">
          <ProfileCard me={me} reload={reload} />
          <PrivacyCard me={me} reload={reload} />
          <PasswordCard me={me} reload={reload} />
          <SessionsCard />
        </div>
      )}
    </PageShell>
  );
}

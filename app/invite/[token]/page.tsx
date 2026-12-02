'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError } from '@/lib/api-client';
import { normalizeUsername, passwordError, usernameError, PASSWORD_MIN } from '@/lib/account-rules';
import { Button, Field, Notice } from '@/components/ui';

type InviteState = { status: 'loading' } | { status: 'invalid'; message: string } | { status: 'valid'; email: string | null };

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const [invite, setInvite] = useState<InviteState>({ status: 'loading' });
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<{ email: string | null }>(`/api/auth/invite/${encodeURIComponent(token)}`, { authRedirect: false })
      .then(data => {
        if (cancelled) return;
        setInvite({ status: 'valid', email: data.email });
        if (data.email) setEmail(data.email);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const tooMany = error instanceof ApiError && error.status === 429;
        setInvite({
          status: 'invalid',
          message: tooMany
            ? error.message
            : 'This invite link has expired, was already used, or was cancelled. Ask the person who sent it for a new one.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const found: Record<string, string> = {};
    const usernameProblem = usernameError(normalizeUsername(username));
    if (usernameProblem) found.username = usernameProblem;
    const passwordProblem = passwordError(password);
    if (passwordProblem) found.password = passwordProblem;
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await api(`/api/auth/invite/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: { username, email, password },
        authRedirect: false,
      });
      window.location.href = '/';
    } catch (error) {
      if (error instanceof ApiError && error.field) {
        setErrors({ [error.field]: error.message });
      } else {
        setFormError(error instanceof Error ? error.message : 'Could not create the account');
      }
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-black text-white flex items-center justify-center py-10">
      <div className="w-full max-w-md px-8">
        <div className="text-center mb-8">
          <h1 className="text-5xl font-bold text-red-500 mb-2">Streamour</h1>
          <p className="text-gray-400">
            {invite.status === 'valid' ? "You're invited. Create your account." : 'Invitation'}
          </p>
        </div>

        {invite.status === 'loading' && <p className="text-center text-gray-400">Checking your invite…</p>}

        {invite.status === 'invalid' && (
          <div className="space-y-6">
            <Notice kind="error">{invite.message}</Notice>
            <p className="text-center text-sm text-gray-400">
              Already have an account?{' '}
              <Link href="/login" className="text-red-400 hover:text-red-300 underline">
                Sign in
              </Link>
            </p>
          </div>
        )}

        {invite.status === 'valid' && (
          <form onSubmit={submit} className="space-y-5" noValidate>
            <Field
              id="username"
              label="Username"
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              error={errors.username}
              hint="3-20 letters, numbers or underscores. This is how friends find you."
              required
            />
            <Field
              id="email"
              label="Email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              error={errors.email}
              disabled={invite.email !== null}
              hint={invite.email ? 'This invite was sent to this address.' : 'Only used for account recovery. Other people never see it.'}
              required
            />
            <Field
              id="password"
              label="Password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="new-password"
              error={errors.password}
              hint={`At least ${PASSWORD_MIN} characters.`}
              required
            />

            {formError && <Notice kind="error">{formError}</Notice>}

            <Button type="submit" disabled={submitting} className="w-full py-3">
              {submitting ? 'Creating your account…' : 'Create account'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

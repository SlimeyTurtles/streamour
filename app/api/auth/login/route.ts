import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  createSession,
  destroySession,
  ensureOwner,
  isLegacyPasswordLoginEnabled,
  OwnerNotConfiguredError,
  safeEqual,
} from '@/lib/auth';
import {
  clearAttempts,
  clientIp,
  LOGIN_PER_ACCOUNT,
  LOGIN_PER_IP,
  recordAttempt,
  retryAfterSeconds,
  tooManyRequests,
} from '@/lib/rate-limit';
import { db } from '@/lib/db';
import { verifyPassword } from '@/lib/password';

// Signs in with a username (or email) and that account's own password.
async function signInWithAccount(request: NextRequest, identifier: string, password: string) {
  const normalized = identifier.trim().toLowerCase().slice(0, 254);
  const ipKey = `login:ip:${clientIp(request.headers)}`;
  const accountKey = `login:account:${normalized}`;
  const retryAfter = Math.max(
    retryAfterSeconds(ipKey, LOGIN_PER_IP),
    retryAfterSeconds(accountKey, LOGIN_PER_ACCOUNT)
  );
  if (retryAfter > 0) {
    return tooManyRequests(retryAfter);
  }

  const user = await db.user.findFirst({
    where: normalized.includes('@') ? { email: normalized } : { username: normalized },
  });
  // Always runs a hash comparison, so an unknown name takes as long as a wrong
  // password, and both get the same answer.
  const matches = await verifyPassword(password, user?.passwordHash ?? null);
  if (!user || !matches || user.disabledAt) {
    recordAttempt(ipKey, LOGIN_PER_IP);
    recordAttempt(accountKey, LOGIN_PER_ACCOUNT);
    return NextResponse.json({ error: 'Wrong username or password' }, { status: 401 });
  }
  clearAttempts(ipKey);

  await createSession(user.id);
  return NextResponse.json({ success: true });
}

// POST { identifier, password }: sign in to your own account.
// POST { password }: the legacy household login. For one release the shared
// AUTH_PASSWORD still works and signs you in as the owner account (see
// LEGACY_PASSWORD_LOGIN in lib/auth.ts).
export async function POST(request: NextRequest) {
  let password: unknown;
  let identifier: unknown;
  try {
    ({ password, identifier } = await request.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  if (typeof password !== 'string' || password.length === 0 || password.length > 1000) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  if (typeof identifier === 'string' && identifier.trim() !== '') {
    try {
      return await signInWithAccount(request, identifier, password);
    } catch (error) {
      console.error('Login failed:', error);
      return NextResponse.json({ error: 'Sign-in failed' }, { status: 500 });
    }
  }

  const sharedPassword = process.env.AUTH_PASSWORD;
  if (!isLegacyPasswordLoginEnabled() || !sharedPassword) {
    return NextResponse.json(
      { error: 'Enter your username and password' },
      { status: 403 }
    );
  }

  // Only wrong passwords count, so normal use never gets near the limits.
  // The shared password is one account ("legacy") for the per-account limit.
  const ipKey = `login:ip:${clientIp(request.headers)}`;
  const accountKey = 'login:account:legacy';
  const retryAfter = Math.max(
    retryAfterSeconds(ipKey, LOGIN_PER_IP),
    retryAfterSeconds(accountKey, LOGIN_PER_ACCOUNT)
  );
  if (retryAfter > 0) {
    return tooManyRequests(retryAfter);
  }

  if (!safeEqual(password, sharedPassword)) {
    recordAttempt(ipKey, LOGIN_PER_IP);
    recordAttempt(accountKey, LOGIN_PER_ACCOUNT);
    return NextResponse.json({ error: 'Invalid password' }, { status: 401 });
  }
  clearAttempts(ipKey);

  try {
    const owner = await ensureOwner();
    await createSession(owner.id);
  } catch (error) {
    if (error instanceof OwnerNotConfiguredError) {
      console.error('Login failed: set OWNER_EMAIL so the owner account can be created.');
      return NextResponse.json({ error: 'Sign-in is not configured' }, { status: 500 });
    }
    console.error('Login failed:', error);
    return NextResponse.json({ error: 'Sign-in failed' }, { status: 500 });
  }

  // The pre-sessions cookie; harmless, but no longer means anything.
  (await cookies()).delete('auth');

  return NextResponse.json({ success: true });
}

// DELETE: sign out this browser (revokes the session row, clears the cookie).
export async function DELETE() {
  try {
    await destroySession();
  } catch (error) {
    console.error('Logout failed:', error);
    return NextResponse.json({ error: 'Sign-out failed' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}

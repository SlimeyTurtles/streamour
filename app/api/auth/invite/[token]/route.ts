import { NextRequest, NextResponse } from 'next/server';
import { createSession } from '@/lib/auth';
import { acceptInvite, findActiveInvite, InviteError } from '@/lib/invites';
import { jsonError, readJsonObject } from '@/lib/http';
import { clientIp, recordAttempt, retryAfterSeconds, tooManyRequests, type RateLimitRule } from '@/lib/rate-limit';

// Public (the token is the credential), so cap how fast one address can try.
const ACCEPT_PER_IP: RateLimitRule = { limit: 20, windowMs: 10 * 60 * 1000 };

// GET: is this invite link still good, and is it tied to an email address?
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const key = `invite:ip:${clientIp(request.headers)}`;
  const retryAfter = retryAfterSeconds(key, ACCEPT_PER_IP);
  if (retryAfter > 0) return tooManyRequests(retryAfter);

  const invite = await findActiveInvite(token);
  if (!invite) {
    recordAttempt(key, ACCEPT_PER_IP);
    return NextResponse.json({ valid: false }, { status: 404 });
  }
  return NextResponse.json({ valid: true, email: invite.email, expiresAt: invite.expiresAt });
}

// POST { username, email, password, displayName? }: create the account and sign in.
export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const key = `invite:ip:${clientIp(request.headers)}`;
  const retryAfter = retryAfterSeconds(key, ACCEPT_PER_IP);
  if (retryAfter > 0) return tooManyRequests(retryAfter);
  recordAttempt(key, ACCEPT_PER_IP);

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  try {
    const user = await acceptInvite(token, {
      username: body.username,
      email: body.email,
      password: body.password,
      displayName: body.displayName,
    });
    await createSession(user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof InviteError) {
      return jsonError(error.message, 400, error.field ? { field: error.field } : {});
    }
    console.error('Accepting an invite failed:', error);
    return jsonError('Could not create the account', 500);
  }
}

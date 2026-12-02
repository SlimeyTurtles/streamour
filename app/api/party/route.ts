import { NextRequest, NextResponse } from 'next/server';
import { requirePermission, requireSession } from '@/lib/auth';
import { jsonError, readJsonObject } from '@/lib/http';
import { createParty, listPartiesFor, PartyError } from '@/lib/party';
import { recordAttempt, retryAfterSeconds, tooManyRequests, type RateLimitRule } from '@/lib/rate-limit';

const PARTIES_PER_USER: RateLimitRule = { limit: 20, windowMs: 60 * 60 * 1000 };

// GET: the open watch parties you host or have joined.
export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ parties: await listPartiesFor(auth.user.id) });
}

// POST { episodeKey }: start a watch party on an episode. Needs "can create
// watch parties" (on by default); joining someone else's room does not.
export async function POST(request: NextRequest) {
  const auth = await requirePermission('createParties');
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  const key = `party-create:${auth.user.id}`;
  const retryAfter = retryAfterSeconds(key, PARTIES_PER_USER);
  if (retryAfter > 0) return tooManyRequests(retryAfter);
  recordAttempt(key, PARTIES_PER_USER);

  try {
    const party = await createParty(auth.user, body.episodeKey);
    return NextResponse.json({ id: party.id });
  } catch (error) {
    if (error instanceof PartyError) return jsonError(error.message, error.status);
    console.error('Creating a watch party failed:', error);
    return jsonError('Could not start the watch party', 500);
  }
}

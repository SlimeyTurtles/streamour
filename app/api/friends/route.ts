import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError, readJsonObject } from '@/lib/http';
import { FriendError, listFriends, requestFriend } from '@/lib/friends';
import { normalizeUsername } from '@/lib/account-rules';

// GET: your friends, and the requests waiting on you or on them.
export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await listFriends(auth.user.id));
}

// POST { username } or { userId }: send a friend request (or accept theirs).
export async function POST(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  let otherId: string | null = typeof body.userId === 'string' ? body.userId : null;
  if (!otherId && typeof body.username === 'string') {
    const username = normalizeUsername(body.username).replace(/^@/, '');
    const other = await db.user.findUnique({ where: { username }, select: { id: true } });
    otherId = other?.id ?? null;
  }
  if (!otherId) return jsonError('Nobody has that username', 404);

  try {
    return NextResponse.json({ state: await requestFriend(auth.user.id, otherId) });
  } catch (error) {
    if (error instanceof FriendError) return jsonError(error.message);
    console.error('Friend request failed:', error);
    return jsonError('Could not send the request', 500);
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { safeEqual } from '@/lib/auth';
import { jsonError, readJsonObject } from '@/lib/http';
import { joinAsGuest, joinAsUser, lookupParty } from '@/lib/party';
import { cleanGuestName, isRoomCode } from '@/lib/party-rules';
import { partyErrorResponse } from '@/lib/party-route';
import {
  clientIp,
  recordAttempt,
  retryAfterSeconds,
  tooManyRequests,
  type RateLimitRule,
} from '@/lib/rate-limit';

// A 4-digit code is only 10,000 possibilities, so wrong guesses are counted
// per address and per room. The room link itself is unguessable, which is the
// first line of defence; these make the code worth something on top of it.
const WRONG_CODES_PER_IP: RateLimitRule = { limit: 8, windowMs: 10 * 60 * 1000 };
const WRONG_CODES_PER_ROOM: RateLimitRule = { limit: 30, windowMs: 60 * 60 * 1000 };

// POST: join the room.
//  - signed in: the link is enough, no body needed
//  - no account: { name, code } with the room's 4-digit code; you join as a guest
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await lookupParty(id);
  if (found.status === 'missing') {
    return jsonError('This watch party has ended or never existed', 404);
  }
  if (found.status === 'member') {
    return NextResponse.json({ success: true });
  }
  if (found.removed) {
    return jsonError('You were removed from this room', 403);
  }

  try {
    if (found.user) {
      await joinAsUser(found.party, found.user);
      return NextResponse.json({ success: true });
    }

    const body = await readJsonObject(request);
    if (!body) return jsonError('Invalid request');
    const cleaned = cleanGuestName(body.name);
    if ('error' in cleaned) return jsonError(cleaned.error, 400, { field: 'name' });

    const ipKey = `party-code:ip:${clientIp(request.headers)}`;
    const roomKey = `party-code:room:${id}`;
    const retryAfter = Math.max(
      retryAfterSeconds(ipKey, WRONG_CODES_PER_IP),
      retryAfterSeconds(roomKey, WRONG_CODES_PER_ROOM)
    );
    if (retryAfter > 0) return tooManyRequests(retryAfter);

    if (!isRoomCode(body.code) || !safeEqual(body.code, found.party.code)) {
      recordAttempt(ipKey, WRONG_CODES_PER_IP);
      recordAttempt(roomKey, WRONG_CODES_PER_ROOM);
      return jsonError('That is not the room code', 403, { field: 'code' });
    }

    const secure = process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== 'true';
    await joinAsGuest(found.party, cleaned.name, secure);
    return NextResponse.json({ success: true });
  } catch (error) {
    return partyErrorResponse(error, 'Could not join the watch party');
  }
}

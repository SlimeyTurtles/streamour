import { NextRequest, NextResponse } from 'next/server';
import { jsonError, readJsonObject } from '@/lib/http';
import { advanceAfterEnd, controlPlayback } from '@/lib/party';
import { isValidPosition } from '@/lib/party-rules';
import { partyErrorResponse, requirePartyMember } from '@/lib/party-route';
import { recordAttempt, retryAfterSeconds, type RateLimitRule } from '@/lib/rate-limit';

// Generous for scrubbing, but one stuck client can't flood the room.
const ACTIONS_PER_MEMBER: RateLimitRule = { limit: 120, windowMs: 60 * 1000 };

// POST { action: 'play' | 'pause' | 'seek', positionS }: do it for everyone.
// POST { action: 'ended', episodeKey }: this player finished the episode; the
// room moves to the next one (once, whoever reports first).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePartyMember(id);
  if (actor instanceof NextResponse) return actor;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  const key = `party-action:${actor.member.id}`;
  if (retryAfterSeconds(key, ACTIONS_PER_MEMBER) > 0) {
    return jsonError('Slow down a little', 429);
  }
  recordAttempt(key, ACTIONS_PER_MEMBER);

  try {
    if (body.action === 'ended') {
      await advanceAfterEnd(actor, body.episodeKey);
      return NextResponse.json({ success: true });
    }
    if (body.action !== 'play' && body.action !== 'pause' && body.action !== 'seek') {
      return jsonError('Unknown action');
    }
    if (!isValidPosition(body.positionS)) {
      return jsonError('Invalid position');
    }
    // An action sent for an episode the room has already left is stale.
    if (typeof body.episodeKey === 'string' && body.episodeKey !== actor.party.episodeKey) {
      return NextResponse.json({ success: true, stale: true });
    }
    await controlPlayback(actor, body.action, body.positionS);
    return NextResponse.json({ success: true });
  } catch (error) {
    return partyErrorResponse(error, 'Could not control playback');
  }
}

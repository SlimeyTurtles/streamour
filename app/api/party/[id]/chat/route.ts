import { NextRequest, NextResponse } from 'next/server';
import { jsonError, readJsonObject } from '@/lib/http';
import { sendChat } from '@/lib/party';
import { cleanChatBody } from '@/lib/party-rules';
import { partyErrorResponse, requirePartyMember } from '@/lib/party-route';
import { recordAttempt, retryAfterSeconds, type RateLimitRule } from '@/lib/rate-limit';

const MESSAGES_PER_MEMBER: RateLimitRule = { limit: 15, windowMs: 15 * 1000 };

// POST { body }: say something in the room.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePartyMember(id);
  if (actor instanceof NextResponse) return actor;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');
  const cleaned = cleanChatBody(body.body);
  if ('error' in cleaned) return jsonError(cleaned.error);

  const key = `party-chat:${actor.member.id}`;
  if (retryAfterSeconds(key, MESSAGES_PER_MEMBER) > 0) {
    return jsonError('You are sending messages very quickly. Wait a few seconds.', 429);
  }
  recordAttempt(key, MESSAGES_PER_MEMBER);

  try {
    await sendChat(actor, cleaned.body);
    return NextResponse.json({ success: true });
  } catch (error) {
    return partyErrorResponse(error, 'Could not send the message');
  }
}

// Shared by the /api/party/[id]/* routes: find the caller's place in the room
// or produce the response that says why they have none.

import { NextResponse } from 'next/server';
import { lookupParty, PartyError, type PartyActor } from './party';
import { canManage } from './party-rules';

export async function requirePartyMember(partyId: string): Promise<PartyActor | NextResponse> {
  const found = await lookupParty(partyId);
  if (found.status === 'missing') {
    return NextResponse.json({ error: 'This watch party has ended or never existed' }, { status: 404 });
  }
  if (found.status === 'outside') {
    return NextResponse.json({ error: 'You are not in this watch party' }, { status: 403 });
  }
  return found.actor;
}

/** As requirePartyMember, but only the host and room admins pass. */
export async function requirePartyManager(partyId: string): Promise<PartyActor | NextResponse> {
  const actor = await requirePartyMember(partyId);
  if (actor instanceof NextResponse) return actor;
  if (!canManage(actor.member.role)) {
    return NextResponse.json({ error: 'Only the host and room admins can do that' }, { status: 403 });
  }
  return actor;
}

export function partyErrorResponse(error: unknown, fallback: string): NextResponse {
  if (error instanceof PartyError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(`${fallback}:`, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

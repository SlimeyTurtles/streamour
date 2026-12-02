import { NextRequest, NextResponse } from 'next/server';
import { jsonError, readJsonObject } from '@/lib/http';
import {
  broadcastState,
  buildSnapshot,
  closeParty,
  leaveParty,
  lookupParty,
  recentMessages,
  updateSettings,
} from '@/lib/party';
import { touch } from '@/lib/party-hub';
import { partyErrorResponse, requirePartyManager, requirePartyMember } from '@/lib/party-route';
import { parseEpisodeKey } from '@/lib/episode-key';

type Params = { params: Promise<{ id: string }> };

// GET: the room as the caller may see it.
//  - in the room: the full state and recent chat (?after=<message id> for only
//    newer chat; ?poll=1 marks you present when the live stream is unavailable)
//  - not in it: just enough to show the join screen
export async function GET(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const found = await lookupParty(id);
  if (found.status === 'missing') {
    return jsonError('This watch party has ended or never existed', 404);
  }
  if (found.status === 'outside') {
    const info = parseEpisodeKey(found.party.episodeKey);
    return NextResponse.json({
      status: found.removed ? 'removed' : 'outside',
      signedIn: found.user !== null,
      showName: info?.showName ?? '',
    });
  }

  const { actor } = found;
  if (request.nextUrl.searchParams.get('poll') === '1' && touch(id, actor.member.id)) {
    await broadcastState(id);
  }
  return NextResponse.json({
    status: 'member',
    memberId: actor.member.id,
    snapshot: await buildSnapshot(actor.party),
    messages: await recentMessages(id, request.nextUrl.searchParams.get('after')),
  });
}

// PATCH { lockTracks?, audioTrack?, subtitleTrack? }: room settings. Host and admins.
export async function PATCH(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const actor = await requirePartyManager(id);
  if (actor instanceof NextResponse) return actor;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  const settings: { lockTracks?: boolean; audioTrack?: number; subtitleTrack?: string } = {};
  if (typeof body.lockTracks === 'boolean') settings.lockTracks = body.lockTracks;
  if (typeof body.audioTrack === 'number' && Number.isInteger(body.audioTrack) && body.audioTrack >= 0 && body.audioTrack < 100) {
    settings.audioTrack = body.audioTrack;
  }
  if (typeof body.subtitleTrack === 'string' && /^(off|auto|ext|s\d{1,3})$/.test(body.subtitleTrack)) {
    settings.subtitleTrack = body.subtitleTrack;
  }
  if (Object.keys(settings).length === 0) return jsonError('Nothing to change');

  try {
    await updateSettings(actor, settings);
    return NextResponse.json({ success: true });
  } catch (error) {
    return partyErrorResponse(error, 'Could not change the room settings');
  }
}

// DELETE: the host ends the party for everyone; anyone else leaves it.
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const actor = await requirePartyMember(id);
  if (actor instanceof NextResponse) return actor;

  try {
    if (actor.member.role === 'HOST') {
      await closeParty(actor);
      return NextResponse.json({ success: true, closed: true });
    }
    await leaveParty(actor);
    return NextResponse.json({ success: true, closed: false });
  } catch (error) {
    return partyErrorResponse(error, 'Could not leave the watch party');
  }
}

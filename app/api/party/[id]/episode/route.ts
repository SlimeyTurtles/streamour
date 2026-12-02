import { NextRequest, NextResponse } from 'next/server';
import { jsonError, readJsonObject } from '@/lib/http';
import { findShow } from '@/lib/library';
import { changeEpisode } from '@/lib/party';
import { parseEpisodeKey, episodeKeyFromVideoPath } from '@/lib/episode-key';
import { partyErrorResponse, requirePartyManager, requirePartyMember } from '@/lib/party-route';

type Params = { params: Promise<{ id: string }> };

// GET: the episodes of the show this room is watching, for the episode picker.
// (Guests can't call /api/shows, and nobody here needs the rest of the library.)
export async function GET(_request: NextRequest, { params }: Params) {
  const { id } = await params;
  const actor = await requirePartyMember(id);
  if (actor instanceof NextResponse) return actor;

  const info = parseEpisodeKey(actor.party.episodeKey);
  const show = info ? await findShow(info.showName) : null;
  return NextResponse.json({
    seasons: (show?.seasons ?? []).map(season => ({
      name: season.name,
      episodes: season.episodes.flatMap(episode => {
        const episodeKey = episodeKeyFromVideoPath(episode.path);
        return episodeKey ? [{ episodeKey, name: episode.name }] : [];
      }),
    })),
  });
}

// POST { episodeKey }: switch the room to another episode. Host and admins.
export async function POST(request: NextRequest, { params }: Params) {
  const { id } = await params;
  const actor = await requirePartyManager(id);
  if (actor instanceof NextResponse) return actor;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');
  try {
    await changeEpisode(actor, body.episodeKey);
    return NextResponse.json({ success: true });
  } catch (error) {
    return partyErrorResponse(error, 'Could not change the episode');
  }
}

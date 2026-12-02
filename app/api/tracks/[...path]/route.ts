import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { requireMediaAccess } from '@/lib/media-access';
import { resolveMediaPath } from '@/lib/media-path';
import { audioLabel, probeStreams } from '@/lib/media-probe';
import { trackLabel, type EpisodeTracks } from '@/lib/tracks';

// GET /api/tracks/<Show>/<Season>/<file>: the audio tracks and subtitles the
// player can offer for an episode.
export async function GET(_request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const denied = await requireMediaAccess(segments);
  if (denied) return denied;

  const filePath = resolveMediaPath(segments);
  if (!filePath || !/\.(mkv|mp4)$/i.test(filePath)) {
    return NextResponse.json({ error: 'Video not found' }, { status: 404 });
  }
  try {
    if (!(await fs.stat(filePath)).isFile()) throw new Error('not a file');
  } catch {
    return NextResponse.json({ error: 'Video not found' }, { status: 404 });
  }

  const mediaUrl = '/api/media/' + segments.map(s => encodeURIComponent(decodeURIComponent(s))).join('/');
  const tracks: EpisodeTracks = { audio: [], subtitles: [] };

  // A subtitle file next to the video (same name) comes first: it is what the
  // library owner put there on purpose.
  const base = filePath.replace(/\.(mkv|mp4)$/i, '');
  for (const ext of ['.vtt', '.srt']) {
    try {
      await fs.access(base + ext);
      tracks.subtitles.push({
        id: 'ext',
        label: 'Subtitle file',
        language: 'und',
        url: mediaUrl.replace(/\.(mkv|mp4)$/i, ext),
      });
      break;
    } catch {
      // no such file
    }
  }

  // Only MKV goes through ffmpeg, so only MKV can switch audio or extract
  // embedded subtitles; MP4 plays as it is.
  if (path.extname(filePath).toLowerCase() === '.mkv') {
    const probed = await probeStreams(filePath);
    tracks.audio = probed.audio.map((stream, position) => ({
      id: position,
      label: audioLabel(stream, position),
      language: stream.language,
    }));
    probed.subtitles.forEach((stream, position) => {
      tracks.subtitles.push({
        id: `s${stream.index}`,
        label: trackLabel(stream.title, stream.language, position),
        language: stream.language,
        url: `${mediaUrl}?subtitle=${stream.index}`,
      });
    });
  }

  return NextResponse.json(tracks, { headers: { 'Cache-Control': 'private, max-age=60' } });
}

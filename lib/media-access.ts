// Who may load media files. Members with a session may load anything; a watch
// party guest (no account) may only load files of the show their room is
// playing. Every route that serves media or facts about it starts here.

import { NextResponse } from 'next/server';
import { getSession } from './auth';
import { isPathInShow, resolveMediaPath } from './media-path';
import { guestShowName } from './party';

/**
 * Null when the caller may load the media path made of `segments` (the URL
 * segments after /api/media/), otherwise the 401 response to return.
 */
export async function requireMediaAccess(segments: string[]): Promise<NextResponse | null> {
  if (await getSession()) {
    return null;
  }
  const denied = NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  // A guest: allowed only inside the folder of the show their room is
  // playing. The check is on the resolved path, so `..` segments can't be used
  // to reach another show.
  const showName = await guestShowName();
  if (!showName) {
    return denied;
  }
  // HLS URLs end in a playlist or segment name (and maybe an audio folder)
  // after the video path; those extra segments stay inside the same folder,
  // so resolving the whole thing is still a sound containment check.
  const resolved = resolveMediaPath(segments);
  return resolved && isPathInShow(resolved, showName) ? null : denied;
}

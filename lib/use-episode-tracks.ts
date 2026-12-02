'use client';

import { useEffect, useState } from 'react';
import type { EpisodeTracks } from './tracks';

const NONE: EpisodeTracks = { audio: [], subtitles: [] };

/**
 * The audio tracks and subtitles of an episode (`/api/media/...` URL).
 * `loaded` turns true when the answer for this URL is in, even an empty one.
 */
export function useEpisodeTracks(videoUrl: string | null): { tracks: EpisodeTracks; loaded: boolean } {
  const [state, setState] = useState<{ url: string | null; tracks: EpisodeTracks }>({ url: null, tracks: NONE });

  useEffect(() => {
    if (!videoUrl) return;
    let cancelled = false;
    const path = videoUrl.split('?')[0].replace('/api/media/', '/api/tracks/');
    fetch(path)
      .then(response => (response.ok ? response.json() : NONE))
      .catch(() => NONE)
      .then((tracks: EpisodeTracks) => {
        if (!cancelled) {
          setState({
            url: videoUrl,
            tracks: { audio: tracks.audio ?? [], subtitles: tracks.subtitles ?? [] },
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [videoUrl]);

  const loaded = state.url === videoUrl;
  return { tracks: loaded ? state.tracks : NONE, loaded };
}

// The media library on disk: shows, seasons and episodes, discovered from the
// folder layout (see "Expected Media Structure" in CLAUDE.md).

import fs from 'fs/promises';
import path from 'path';
import { existsSync } from 'fs';
import { getMediaDir } from './media-path';
import { thumbnailCachePath } from './cache';
import { episodeKeyFromVideoPath } from './episode-key';

export interface Show {
  id: string;
  name: string;
  thumbnail: string | null;
  seasons: Season[];
  /** When something was last added to the show's folders (ms), for "recently added". */
  addedAt: number;
}

export interface Season {
  name: string;
  episodes: Episode[];
}

export interface Episode {
  name: string;
  path: string;
  subtitles?: string;
  /** URL of the episode's thumbnail when one exists (next to the video or generated). */
  thumbnail?: string;
}

// Pages ask for the library several times per view; walking the folders once
// every few seconds is plenty. Callers must not modify the result.
const SCAN_TTL_MS = 15_000;
const globalForLibrary = globalThis as unknown as {
  libraryScan?: { at: number; dir: string; shows: Promise<Show[]> };
};

export function scanLibrary(): Promise<Show[]> {
  const cached = globalForLibrary.libraryScan;
  const dir = getMediaDir();
  if (cached && cached.dir === dir && Date.now() - cached.at < SCAN_TTL_MS) {
    return cached.shows;
  }
  const shows = scanMediaFolder();
  globalForLibrary.libraryScan = { at: Date.now(), dir, shows };
  // A failed scan must not be served for the next 15 seconds.
  shows.catch(() => {
    if (globalForLibrary.libraryScan?.shows === shows) {
      globalForLibrary.libraryScan = undefined;
    }
  });
  return shows;
}

async function mtimeMs(target: string): Promise<number> {
  try {
    return (await fs.stat(target)).mtimeMs;
  } catch {
    return 0;
  }
}

async function scanMediaFolder(): Promise<Show[]> {
  const mediaPath = getMediaDir();

  try {
    await fs.access(mediaPath);
  } catch {
    return [];
  }

  const shows: Show[] = [];
  const entries = await fs.readdir(mediaPath, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory()) {
      const showPath = path.join(mediaPath, entry.name);
      const show: Show = {
        id: entry.name.toLowerCase().replace(/\s+/g, '-'),
        name: entry.name,
        thumbnail: null,
        seasons: [],
        addedAt: await mtimeMs(showPath),
      };

      const showContents = await fs.readdir(showPath, { withFileTypes: true });

      for (const item of showContents) {
        if (item.isFile() && item.name.match(/^thumbnail\.(png|jpg|jpeg)$/i)) {
          show.thumbnail = `/api/media/${encodeURIComponent(entry.name)}/${encodeURIComponent(item.name)}`;
        } else if (item.isDirectory() && item.name.match(/^season\s+\d+$/i)) {
          const seasonPath = path.join(showPath, item.name);
          const season: Season = {
            name: item.name,
            episodes: []
          };

          show.addedAt = Math.max(show.addedAt, await mtimeMs(seasonPath));

          try {
            const seasonContents = await fs.readdir(seasonPath);
            const seasonFiles = new Set(seasonContents);
            const videoFiles = seasonContents
              .filter(file => file.match(/\.(mkv|mp4)$/i))
              .sort();
            const mediaUrl = (file: string) =>
              `/api/media/${encodeURIComponent(entry.name)}/${encodeURIComponent(item.name)}/${encodeURIComponent(file)}`;

            for (const videoFile of videoFiles) {
              const baseName = path.parse(videoFile).name;

              const episode: Episode = {
                name: baseName,
                path: mediaUrl(videoFile),
              };

              // External subtitles (same base name) win over embedded tracks.
              // Without one, the player falls back to ?subtitle=auto for MKV.
              const subtitleFile =
                seasonContents.find(file => file === `${baseName}.vtt`) ??
                seasonContents.find(file => file === `${baseName}.srt`);
              if (subtitleFile) {
                episode.subtitles = mediaUrl(subtitleFile);
              }

              const thumbnailFile = `${baseName}.jpg`;
              if (
                seasonFiles.has(thumbnailFile) ||
                existsSync(thumbnailCachePath(path.join(seasonPath, thumbnailFile)))
              ) {
                episode.thumbnail = mediaUrl(thumbnailFile);
              }

              season.episodes.push(episode);
            }

            if (season.episodes.length > 0) {
              show.seasons.push(season);
            }
          } catch (error) {
            console.error(`Error scanning season ${item.name}:`, error);
          }
        }
      }

      // No poster next to the source: use a generated one from the cache volume.
      // The media route serves it from there under the same URL.
      if (!show.thumbnail) {
        const generated = ['thumbnail.jpg', 'thumbnail.png'].find(name =>
          existsSync(thumbnailCachePath(path.join(showPath, name)))
        );
        if (generated) {
          show.thumbnail = `/api/media/${encodeURIComponent(entry.name)}/${encodeURIComponent(generated)}`;
        }
      }

      if (show.seasons.length > 0) {
        shows.push(show);
      }
    }
  }

  return shows.sort((a, b) => a.name.localeCompare(b.name));
}


/** One show by its folder name, or null. */
export async function findShow(showName: string): Promise<Show | null> {
  return (await scanLibrary()).find(show => show.name === showName) ?? null;
}

/** Every episode key of a show, in watch order. */
export function episodeKeysOf(show: Show): string[] {
  return show.seasons
    .flatMap(season => season.episodes)
    .map(episode => episodeKeyFromVideoPath(episode.path))
    .filter((key): key is string => key !== null);
}

/** The episode after `episodeKey` in its show (crossing into the next season), or null. */
export function nextEpisodeKey(show: Show, episodeKey: string): string | null {
  const keys = episodeKeysOf(show);
  const index = keys.indexOf(episodeKey);
  return index >= 0 && index + 1 < keys.length ? keys[index + 1] : null;
}

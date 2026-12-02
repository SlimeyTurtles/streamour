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
}

export interface Season {
  name: string;
  episodes: Episode[];
}

export interface Episode {
  name: string;
  path: string;
  subtitles?: string;
}

export async function scanLibrary(): Promise<Show[]> {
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
        seasons: []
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

          try {
            const seasonContents = await fs.readdir(seasonPath);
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

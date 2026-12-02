// Rules for downloading shows to the server. Pure: no network, no disk, tested.

/** Why `name` can't be a show's folder name, or null if it can. */
export function showFolderError(name: unknown): string | null {
  if (typeof name !== 'string' || name.trim() === '') {
    return 'Give the show a name';
  }
  if (name !== name.trim()) {
    return "The show's name can't start or end with a space";
  }
  if (name.length > 100) {
    return "The show's name is too long";
  }
  // No path separators, no characters Windows shares choke on, no control characters.
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(name)) {
    return 'The show\'s name can\'t contain / \\ : * ? " < > |';
  }
  if (name.startsWith('.') || name.endsWith('.')) {
    return "The show's name can't start or end with a dot";
  }
  return null;
}

/** Why `season` isn't a season number, or null if it is. Season 0 is for specials. */
export function seasonError(season: unknown): string | null {
  if (typeof season !== 'number' || !Number.isInteger(season) || season < 0 || season > 99) {
    return 'The season must be a number from 0 to 99';
  }
  return null;
}

/** Where the torrent client saves a season: the layout the library scan reads. */
export function savePathFor(mediaRoot: string, showName: string, season: number): string {
  return `${mediaRoot.replace(/\/+$/, '')}/${showName}/Season ${season}`;
}

const KEPT = /\.(mkv|mp4|srt|vtt)$/i;

/** Whether a file in a torrent belongs in the library (video or subtitles, not a sample). */
export function isKeptFile(path: string): boolean {
  const base = path.split('/').pop() ?? path;
  return KEPT.test(base) && !/(^|[^a-z])sample([^a-z]|$)/i.test(path);
}

export interface TidyPlan {
  /** Indexes of files not to download (artwork, text files, samples). */
  skip: number[];
  /** Files in sub-folders to move up into the season folder. */
  renames: { from: string; to: string }[];
}

/**
 * What to do with a torrent's files so that the episodes end up directly in
 * the season folder, which is the only place the library looks.
 */
export function planTidy(files: { index: number; name: string }[]): TidyPlan {
  const plan: TidyPlan = { skip: [], renames: [] };
  const taken = new Set(files.filter(file => !file.name.includes('/')).map(file => file.name.toLowerCase()));
  for (const file of files) {
    if (!isKeptFile(file.name)) {
      plan.skip.push(file.index);
      continue;
    }
    if (!file.name.includes('/')) continue;
    const base = file.name.split('/').pop()!;
    // Two files with the same name in different folders: leave the second where it is.
    if (taken.has(base.toLowerCase())) continue;
    taken.add(base.toLowerCase());
    plan.renames.push({ from: file.name, to: base });
  }
  return plan;
}

/** Whether a torrent's tags say it holds no video. */
export function hasTag(tags: string, tag: string): boolean {
  return tags.split(',').some(value => value.trim() === tag);
}

/** A guess at the show and season from a release title like "Show.Name.S02.1080p". */
export function guessShowAndSeason(title: string, knownShows: string[] = []): { showName: string; season: number } {
  const match = title.match(/^(.*?)[\s._-]+(?:S(\d{1,2})(?:E\d{1,3})?|Season[\s._-]*(\d{1,2}))(?![a-z0-9])/i);
  const rawName = (match ? match[1] : title.replace(/[\s._-]+(19|20)\d{2}.*$/, ''))
    .replace(/[._]+/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/, '')
    .slice(0, 100);
  const season = match ? Number(match[2] ?? match[3]) : 1;
  // Reuse the folder of a show that is already in the library.
  const known = knownShows.find(name => name.toLowerCase() === rawName.toLowerCase());
  return { showName: known ?? rawName, season };
}

export type DownloadPhase = 'starting' | 'downloading' | 'stalled' | 'paused' | 'finished' | 'error';

/** The torrent client's many states, as the handful a person cares about. */
export function phaseOf(state: string, progress: number): DownloadPhase {
  if (state === 'error' || state === 'missingFiles') return 'error';
  if (progress >= 1 || /UP$/.test(state) || state === 'uploading') return 'finished';
  if (state === 'metaDL' || state === 'forcedMetaDL' || state === 'allocating' || state.startsWith('checking')) {
    return 'starting';
  }
  if (state === 'stoppedDL' || state === 'pausedDL') return 'paused';
  if (state === 'stalledDL' || state === 'queuedDL') return 'stalled';
  return 'downloading';
}

export const DOWNLOAD_TAG_PREFIX = 'streamour-';
export const TIDIED_TAG = 'streamour-tidied';
/** Marks a torrent that turned out to hold no video at all. */
export const EMPTY_TAG = 'streamour-empty';

/** The id of the download a torrent's tags point at, or null. */
export function downloadIdFromTags(tags: string): string | null {
  for (const tag of tags.split(',').map(value => value.trim())) {
    if (tag.startsWith(DOWNLOAD_TAG_PREFIX) && tag !== TIDIED_TAG && tag !== EMPTY_TAG) {
      return tag.slice(DOWNLOAD_TAG_PREFIX.length);
    }
  }
  return null;
}

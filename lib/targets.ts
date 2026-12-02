// Targets: the things people rate and comment on. A target key is the
// media-relative path of a show ("Show"), a season ("Show/Season 1") or an
// episode ("Show/Season 1/01 - Name.mkv"). Pure functions, shared by the
// browser and the server.

import { toShowId } from './episode-key';

export type TargetType = 'show' | 'season' | 'episode';

export interface TargetInfo {
  targetKey: string;
  type: TargetType;
  showName: string;
  showId: string;
  seasonName?: string;
  episodeName?: string;
  /** Human label, e.g. "Show · Season 1 · 01 - Name". */
  label: string;
}

const VIDEO_PATTERN = /\.(mkv|mp4)$/i;
const SEASON_PATTERN = /^season\s+\d+$/i;

/** Validates a key and says what it points at, or null. */
export function parseTargetKey(targetKey: unknown): TargetInfo | null {
  if (typeof targetKey !== 'string' || targetKey.length === 0 || targetKey.length > 1000) {
    return null;
  }
  const segments = targetKey.split('/');
  if (
    segments.length > 3 ||
    segments.some(s => s === '' || s === '.' || s === '..' || s.includes('\\') || s.includes('\0'))
  ) {
    return null;
  }
  const [showName, seasonName, fileName] = segments;
  const base = { targetKey, showName, showId: toShowId(showName) };
  if (segments.length === 1) {
    return { ...base, type: 'show', label: showName };
  }
  if (!SEASON_PATTERN.test(seasonName)) {
    return null;
  }
  if (segments.length === 2) {
    return { ...base, type: 'season', seasonName, label: `${showName} · ${seasonName}` };
  }
  if (!VIDEO_PATTERN.test(fileName)) {
    return null;
  }
  const episodeName = fileName.replace(VIDEO_PATTERN, '');
  return { ...base, type: 'episode', seasonName, episodeName, label: `${showName} · ${seasonName} · ${episodeName}` };
}

export function showTargetKey(showName: string): string {
  return showName;
}

export function seasonTargetKey(showName: string, seasonName: string): string {
  return `${showName}/${seasonName}`;
}

export const RATING_MIN = 1;
export const RATING_MAX = 10;
export const COMMENT_MAX_LENGTH = 1000;

export function isValidScore(score: unknown): score is number {
  return typeof score === 'number' && Number.isInteger(score) && score >= RATING_MIN && score <= RATING_MAX;
}

/** The trimmed comment text, or a message saying why it can't be posted. */
export function cleanCommentBody(body: unknown): { body: string } | { error: string } {
  if (typeof body !== 'string') {
    return { error: 'Write something first' };
  }
  const trimmed = body.replace(/\r\n/g, '\n').trim();
  if (trimmed.length === 0) {
    return { error: 'Write something first' };
  }
  if (trimmed.length > COMMENT_MAX_LENGTH) {
    return { error: `Comments can be at most ${COMMENT_MAX_LENGTH} characters` };
  }
  return { body: trimmed };
}

/** Average to one decimal, or null with no scores. */
export function averageScore(scores: number[]): number | null {
  if (scores.length === 0) return null;
  return Math.round((scores.reduce((sum, s) => sum + s, 0) / scores.length) * 10) / 10;
}

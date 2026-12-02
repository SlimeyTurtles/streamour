// How friends' activity on a show is summarised. Pure, tested.

/** Someone whose last progress save is this recent is "watching now". */
export const WATCHING_NOW_MS = 2 * 60 * 1000;
/** Window for "popular": people who watched within it count. */
export const POPULAR_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export type FriendStatus = 'watching' | 'recommends' | 'watched';

/**
 * The one status shown for a friend on a show. Watching now is the most
 * time-sensitive, a recommendation the most deliberate; "watched" is the rest.
 */
export function friendStatus(
  input: { lastWatchedAt: Date | null; recommends: boolean },
  now = Date.now()
): FriendStatus | null {
  if (input.lastWatchedAt && now - input.lastWatchedAt.getTime() <= WATCHING_NOW_MS) {
    return 'watching';
  }
  if (input.recommends) return 'recommends';
  if (input.lastWatchedAt) return 'watched';
  return null;
}

const STATUS_ORDER: Record<FriendStatus, number> = { watching: 0, recommends: 1, watched: 2 };

export function compareFriendStatus(a: FriendStatus, b: FriendStatus): number {
  return STATUS_ORDER[a] - STATUS_ORDER[b];
}

export const CATEGORY_MAX_LENGTH = 30;
export const MAX_CATEGORIES_PER_SHOW = 8;

/** Tidy a list of category names from the admin form: trimmed, de-duplicated, limited. */
export function cleanCategories(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Map<string, string>();
  for (const value of input) {
    if (typeof value !== 'string') continue;
    const name = value.replace(/\s+/g, ' ').trim().slice(0, CATEGORY_MAX_LENGTH);
    if (name && !seen.has(name.toLowerCase())) {
      seen.set(name.toLowerCase(), name);
    }
  }
  return [...seen.values()].slice(0, MAX_CATEGORIES_PER_SHOW);
}

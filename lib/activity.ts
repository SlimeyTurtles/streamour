// What people are watching, have watched, saved and recommend, per show.
// Shows are identified by their folder name (`showName`), as in rating targets.

import { db } from './db';
import { parseEpisodeKey } from './episode-key';
import { friendIds } from './friends';
import { publicUserSelect, toPublicUser, type PublicUser } from './profile';
import {
  compareFriendStatus,
  friendStatus,
  POPULAR_WINDOW_MS,
  type FriendStatus,
} from './activity-rules';

/** Notes that the user is watching (or just finished) this episode's show. */
export async function recordActivity(userId: string, episodeKey: string): Promise<void> {
  const info = parseEpisodeKey(episodeKey);
  if (!info) return;
  const now = new Date();
  await db.showActivity.upsert({
    where: { userId_showName: { userId, showName: info.showName } },
    update: { episodeKey: info.episodeKey, lastWatchedAt: now },
    create: { userId, showName: info.showName, episodeKey: info.episodeKey, lastWatchedAt: now },
  });
}

export interface FriendBadge {
  user: PublicUser;
  status: FriendStatus;
}

/**
 * For every show, the viewer's friends who are watching it now, recommend it
 * or have watched it. Friends who turned activity sharing off only appear
 * through their recommendations, which are something they chose to publish.
 */
export async function friendBadges(viewerId: string): Promise<Map<string, FriendBadge[]>> {
  const friends = await friendIds(viewerId);
  const result = new Map<string, FriendBadge[]>();
  if (friends.length === 0) return result;

  const [activity, recommendations] = await Promise.all([
    db.showActivity.findMany({
      where: { userId: { in: friends }, user: { shareActivity: true, disabledAt: null } },
      include: { user: { select: publicUserSelect } },
    }),
    db.recommendation.findMany({
      where: { userId: { in: friends }, user: { disabledAt: null } },
      include: { user: { select: publicUserSelect } },
    }),
  ]);

  // show → friend → what we know
  const byShow = new Map<string, Map<string, { user: PublicUser; lastWatchedAt: Date | null; recommends: boolean }>>();
  const entry = (showName: string, user: Parameters<typeof toPublicUser>[0]) => {
    const people = byShow.get(showName) ?? new Map();
    byShow.set(showName, people);
    const existing = people.get(user.id) ?? { user: toPublicUser(user), lastWatchedAt: null, recommends: false };
    people.set(user.id, existing);
    return existing;
  };
  for (const row of activity) {
    entry(row.showName, row.user).lastWatchedAt = row.lastWatchedAt;
  }
  for (const row of recommendations) {
    entry(row.showName, row.user).recommends = true;
  }

  const now = Date.now();
  for (const [showName, people] of byShow) {
    const badges: FriendBadge[] = [];
    for (const person of people.values()) {
      const status = friendStatus(person, now);
      if (status) badges.push({ user: person.user, status });
    }
    badges.sort((a, b) => compareFriendStatus(a.status, b.status) || a.user.displayName.localeCompare(b.user.displayName));
    result.set(showName, badges);
  }
  return result;
}

/** How many different people watched each show in the last 30 days. */
export async function popularity(): Promise<Map<string, number>> {
  const rows = await db.showActivity.groupBy({
    by: ['showName'],
    where: { lastWatchedAt: { gt: new Date(Date.now() - POPULAR_WINDOW_MS) }, user: { disabledAt: null } },
    _count: { _all: true },
  });
  return new Map(rows.map(row => [row.showName, row._count._all]));
}

/** Average show rating and how many rated, per show (show-level ratings only). */
export async function showRatings(showNames: string[]): Promise<Map<string, { average: number; count: number }>> {
  if (showNames.length === 0) return new Map();
  const rows = await db.rating.groupBy({
    by: ['targetKey'],
    where: { targetKey: { in: showNames } },
    _avg: { score: true },
    _count: { _all: true },
  });
  return new Map(
    rows.map(row => [row.targetKey, { average: Math.round((row._avg.score ?? 0) * 10) / 10, count: row._count._all }])
  );
}

/** The shows the user watched most recently, newest first. */
export function recentShows(userId: string, limit = 12) {
  return db.showActivity.findMany({ where: { userId }, orderBy: { lastWatchedAt: 'desc' }, take: limit });
}

export async function watchlistNames(userId: string): Promise<string[]> {
  const rows = await db.watchlistItem.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
  return rows.map(row => row.showName);
}

export async function setWatchlisted(userId: string, showName: string, saved: boolean): Promise<void> {
  if (saved) {
    await db.watchlistItem.upsert({
      where: { userId_showName: { userId, showName } },
      update: {},
      create: { userId, showName },
    });
  } else {
    await db.watchlistItem.deleteMany({ where: { userId, showName } });
  }
}

export async function recommendedNames(userId: string): Promise<string[]> {
  const rows = await db.recommendation.findMany({ where: { userId } });
  return rows.map(row => row.showName);
}

export async function setRecommended(userId: string, showName: string, recommended: boolean): Promise<void> {
  if (recommended) {
    await db.recommendation.upsert({
      where: { userId_showName: { userId, showName } },
      update: {},
      create: { userId, showName },
    });
  } else {
    await db.recommendation.deleteMany({ where: { userId, showName } });
  }
}

/** Categories per show, as the owner set them. */
export async function categoriesByShow(): Promise<Map<string, string[]>> {
  const rows = await db.showCategory.findMany({ orderBy: { category: 'asc' } });
  const result = new Map<string, string[]>();
  for (const row of rows) {
    result.set(row.showName, [...(result.get(row.showName) ?? []), row.category]);
  }
  return result;
}

export async function setCategories(showName: string, categories: string[]): Promise<void> {
  await db.$transaction([
    db.showCategory.deleteMany({ where: { showName } }),
    db.showCategory.createMany({ data: categories.map(category => ({ showName, category })) }),
  ]);
}

// Ratings and comments on shows, seasons and episodes.
//
// Visibility: every signed-in member sees every rating and comment (the site
// is invite-only). Friends are called out by name next to the averages.

import fs from 'fs/promises';
import { db } from './db';
import { friendIds } from './friends';
import { resolveMediaPath } from './media-path';
import { publicUserSelect, toPublicUser, type PublicUser } from './profile';
import { averageScore, parseTargetKey, type TargetInfo } from './targets';

/** The target, if the key is well-formed and the thing exists in the library. */
export async function existingTarget(targetKey: unknown): Promise<TargetInfo | null> {
  const info = parseTargetKey(targetKey);
  if (!info) return null;
  const path = resolveMediaPath(info.targetKey.split('/').map(encodeURIComponent));
  if (!path) return null;
  try {
    const stat = await fs.stat(path);
    return (info.type === 'episode' ? stat.isFile() : stat.isDirectory()) ? info : null;
  } catch {
    return null;
  }
}

export interface RatingSummary {
  average: number | null;
  count: number;
  mine: number | null;
  /** What the viewer's friends gave it. */
  friends: { user: PublicUser; score: number }[];
}

export interface ShowSocial {
  ratings: Record<string, RatingSummary>;
  commentCounts: Record<string, number>;
}

/** Ratings and comment counts for a show and everything inside it, in two queries. */
export async function showSocial(viewerId: string, showName: string): Promise<ShowSocial> {
  const where = { OR: [{ targetKey: showName }, { targetKey: { startsWith: `${showName}/` } }] };
  const [ratings, comments, friends] = await Promise.all([
    db.rating.findMany({ where, include: { user: { select: publicUserSelect } } }),
    db.comment.groupBy({ by: ['targetKey'], where: { ...where, deletedAt: null }, _count: { _all: true } }),
    friendIds(viewerId),
  ]);
  const friendSet = new Set(friends);

  const byTarget = new Map<string, typeof ratings>();
  for (const rating of ratings) {
    const list = byTarget.get(rating.targetKey) ?? [];
    list.push(rating);
    byTarget.set(rating.targetKey, list);
  }

  const result: ShowSocial = { ratings: {}, commentCounts: {} };
  for (const [targetKey, list] of byTarget) {
    result.ratings[targetKey] = {
      average: averageScore(list.map(r => r.score)),
      count: list.length,
      mine: list.find(r => r.userId === viewerId)?.score ?? null,
      friends: list
        .filter(r => friendSet.has(r.userId))
        .map(r => ({ user: toPublicUser(r.user), score: r.score }))
        .sort((a, b) => b.score - a.score),
    };
  }
  for (const row of comments) {
    result.commentCounts[row.targetKey] = row._count._all;
  }
  return result;
}

export async function setRating(userId: string, targetKey: string, score: number | null): Promise<void> {
  if (score === null) {
    await db.rating.deleteMany({ where: { userId, targetKey } });
    return;
  }
  await db.rating.upsert({
    where: { userId_targetKey: { userId, targetKey } },
    update: { score, updatedAt: new Date() },
    create: { userId, targetKey, score },
  });
}

export interface CommentView {
  id: string;
  user: PublicUser;
  body: string;
  createdAt: string;
  edited: boolean;
  /** The viewer may edit it (their own). */
  canEdit: boolean;
  /** The viewer may delete it (their own, or they are an owner). */
  canDelete: boolean;
}

export async function listComments(
  viewer: { id: string; role: string },
  targetKey: string
): Promise<CommentView[]> {
  const rows = await db.comment.findMany({
    where: { targetKey, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 500,
    include: { user: { select: publicUserSelect } },
  });
  return rows.map(row => ({
    id: row.id,
    user: toPublicUser(row.user),
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    edited: row.editedAt !== null,
    canEdit: row.userId === viewer.id,
    canDelete: row.userId === viewer.id || viewer.role === 'OWNER',
  }));
}

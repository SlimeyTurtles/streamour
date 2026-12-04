// What a profile page shows about one person: numbers, ratings, comments.

import type { User } from '@prisma/client';
import { db } from './db';
import { friendIds } from './friends';
import { toPublicUser } from './profile';
import { parseTargetKey } from './targets';

function describe(targetKey: string) {
  const info = parseTargetKey(targetKey);
  return info ? { targetKey, type: info.type, label: info.label, showId: info.showId, showName: info.showName } : null;
}

/** Only public facts: safe to send to any member. */
export async function profileOf(user: User) {
  const [friends, ratings, comments, ratingCount, commentCount] = await Promise.all([
    friendIds(user.id),
    db.rating.findMany({ where: { userId: user.id }, orderBy: { updatedAt: 'desc' }, take: 60 }),
    db.comment.findMany({
      where: { userId: user.id, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    db.rating.count({ where: { userId: user.id } }),
    db.comment.count({ where: { userId: user.id, deletedAt: null } }),
  ]);
  return {
    user: toPublicUser(user),
    joinedAt: user.createdAt,
    friendCount: friends.length,
    ratingCount,
    commentCount,
    ratings: ratings.flatMap(rating => {
      const target = describe(rating.targetKey);
      return target ? [{ target, score: rating.score, updatedAt: rating.updatedAt }] : [];
    }),
    comments: comments.flatMap(comment => {
      const target = describe(comment.targetKey);
      return target ? [{ id: comment.id, target, body: comment.body, createdAt: comment.createdAt }] : [];
    }),
  };
}

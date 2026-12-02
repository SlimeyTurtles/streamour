import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError } from '@/lib/http';
import { friendIds, getFriendState } from '@/lib/friends';
import { toPublicUser } from '@/lib/profile';
import { parseTargetKey } from '@/lib/targets';

// GET: a member's profile: who they are, how you relate, and what they have
// rated and said lately.
export async function GET(_request: Request, { params }: { params: Promise<{ username: string }> }) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const { username } = await params;
  const user = await db.user.findUnique({ where: { username: username.toLowerCase() } });
  if (!user || user.disabledAt) return jsonError('No such person', 404);

  const [state, friends, ratings, comments] = await Promise.all([
    getFriendState(auth.user.id, user.id),
    friendIds(user.id),
    db.rating.findMany({ where: { userId: user.id }, orderBy: { updatedAt: 'desc' }, take: 60 }),
    db.comment.findMany({
      where: { userId: user.id, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  const describe = (targetKey: string) => {
    const info = parseTargetKey(targetKey);
    return info ? { targetKey, type: info.type, label: info.label, showId: info.showId, showName: info.showName } : null;
  };

  return NextResponse.json({
    user: toPublicUser(user),
    joinedAt: user.createdAt,
    friendState: state,
    friendCount: friends.length,
    ratings: ratings.flatMap(rating => {
      const target = describe(rating.targetKey);
      return target ? [{ target, score: rating.score, updatedAt: rating.updatedAt }] : [];
    }),
    comments: comments.flatMap(comment => {
      const target = describe(comment.targetKey);
      return target ? [{ id: comment.id, target, body: comment.body, createdAt: comment.createdAt }] : [];
    }),
  });
}

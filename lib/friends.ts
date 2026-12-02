// Friends: requests between members, and who is friends with whom.

import type { Friendship } from '@prisma/client';
import { db } from './db';
import { publicUserSelect, toPublicUser, type PublicUser } from './profile';

export type FriendState = 'self' | 'none' | 'friends' | 'requested' | 'incoming';

/** Pure: how `viewerId` relates to the other person given the row between them (if any). */
export function friendState(viewerId: string, otherId: string, row: Pick<Friendship, 'requesterId' | 'status'> | null): FriendState {
  if (viewerId === otherId) return 'self';
  if (!row) return 'none';
  if (row.status === 'ACCEPTED') return 'friends';
  return row.requesterId === viewerId ? 'requested' : 'incoming';
}

export class FriendError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FriendError';
  }
}

function findRow(a: string, b: string) {
  return db.friendship.findFirst({
    where: {
      OR: [
        { requesterId: a, addresseeId: b },
        { requesterId: b, addresseeId: a },
      ],
    },
  });
}

export async function getFriendState(viewerId: string, otherId: string): Promise<FriendState> {
  if (viewerId === otherId) return 'self';
  return friendState(viewerId, otherId, await findRow(viewerId, otherId));
}

/** Ids of everyone `userId` is friends with. */
export async function friendIds(userId: string): Promise<string[]> {
  const rows = await db.friendship.findMany({
    where: { status: 'ACCEPTED', OR: [{ requesterId: userId }, { addresseeId: userId }] },
    select: { requesterId: true, addresseeId: true },
  });
  return rows.map(row => (row.requesterId === userId ? row.addresseeId : row.requesterId));
}

export interface FriendLists {
  friends: PublicUser[];
  incoming: PublicUser[];
  outgoing: PublicUser[];
}

export async function listFriends(userId: string): Promise<FriendLists> {
  const rows = await db.friendship.findMany({
    where: { OR: [{ requesterId: userId }, { addresseeId: userId }] },
    include: {
      requester: { select: { ...publicUserSelect, disabledAt: true } },
      addressee: { select: { ...publicUserSelect, disabledAt: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  const lists: FriendLists = { friends: [], incoming: [], outgoing: [] };
  for (const row of rows) {
    const mine = row.requesterId === userId;
    const other = mine ? row.addressee : row.requester;
    if (other.disabledAt) continue;
    const person = toPublicUser(other);
    if (row.status === 'ACCEPTED') lists.friends.push(person);
    else if (mine) lists.outgoing.push(person);
    else lists.incoming.push(person);
  }
  lists.friends.sort((a, b) => a.displayName.localeCompare(b.displayName));
  return lists;
}

/**
 * Sends a friend request, or accepts the one the other person already sent.
 * Returns the resulting state.
 */
export async function requestFriend(userId: string, otherId: string): Promise<FriendState> {
  if (userId === otherId) {
    throw new FriendError("You can't add yourself");
  }
  const other = await db.user.findUnique({ where: { id: otherId }, select: { disabledAt: true } });
  if (!other || other.disabledAt) {
    throw new FriendError('No such person');
  }
  const existing = await findRow(userId, otherId);
  if (!existing) {
    try {
      await db.friendship.create({ data: { requesterId: userId, addresseeId: otherId } });
    } catch {
      // Both pressed "add" at once; whatever row won is fine.
    }
    return getFriendState(userId, otherId);
  }
  if (existing.status === 'PENDING' && existing.addresseeId === userId) {
    await db.friendship.update({
      where: { id: existing.id },
      data: { status: 'ACCEPTED', acceptedAt: new Date() },
    });
    return 'friends';
  }
  return friendState(userId, otherId, existing);
}

/** Declines or cancels a request, or ends a friendship. */
export async function removeFriend(userId: string, otherId: string): Promise<void> {
  await db.friendship.deleteMany({
    where: {
      OR: [
        { requesterId: userId, addresseeId: otherId },
        { requesterId: otherId, addresseeId: userId },
      ],
    },
  });
}

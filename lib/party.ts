// Watch parties: rooms, the people in them, the shared playback clock and
// chat. State lives in Postgres; lib/party-hub.ts pushes changes to the
// browsers that are connected.

import { cookies } from 'next/headers';
import { createHash, randomBytes, randomInt } from 'crypto';
import type { Party, PartyMember, User } from '@prisma/client';
import { db } from './db';
import { getSession } from './auth';
import { parseEpisodeKey } from './episode-key';
import { episodeKeysOf, findShow, nextEpisodeKey } from './library';
import { avatarUrl } from './profile';
import { dropRoom, getLastAction, onlineMembers, publish, setLastAction } from './party-hub';
import {
  applyPlaybackAction,
  formatClock,
  isPartyOpen,
  type PartyRole,
  type Playback,
  type PlaybackAction,
} from './party-rules';

export const GUEST_COOKIE = 'party_guest';
const GUEST_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_PARTY_MEMBERS = 50;
const CHAT_HISTORY = 100;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class PartyError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'PartyError';
    this.status = status;
  }
}

// --- What the browser sees ----------------------------------------------------

export interface PartyMemberView {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  isGuest: boolean;
  role: PartyRole;
  online: boolean;
}

export interface PartySnapshot {
  id: string;
  code: string;
  episodeKey: string;
  showName: string;
  seasonName: string;
  episodeName: string;
  videoPath: string;
  playback: Playback;
  /** Server clock when this snapshot was made, to line the browser's clock up. */
  serverNow: number;
  settings: { lockTracks: boolean; audioTrack: number; subtitleTrack: string };
  members: PartyMemberView[];
  lastAction: { text: string; at: number } | null;
}

export interface PartyMessageView {
  id: string;
  memberId: string | null;
  name: string | null;
  avatarUrl: string | null;
  isGuest: boolean;
  body: string;
  createdAt: string;
}

type MemberWithUser = PartyMember & {
  user: Pick<User, 'id' | 'username' | 'displayName' | 'avatar'> | null;
};

const memberInclude = {
  user: { select: { id: true, username: true, displayName: true, avatar: true } },
} as const;

function memberName(member: MemberWithUser): string {
  return member.user?.displayName ?? member.guestName ?? 'Guest';
}

function toMemberView(member: MemberWithUser, online: Set<string>): PartyMemberView {
  return {
    id: member.id,
    name: memberName(member),
    username: member.user?.username ?? null,
    avatarUrl: member.user ? avatarUrl(member.user) : null,
    isGuest: member.userId === null,
    role: member.role,
    online: online.has(member.id),
  };
}

function playbackOf(party: Party): Playback {
  return { paused: party.paused, positionS: party.positionS, at: party.stateAt.getTime() };
}

const ROLE_ORDER: Record<PartyRole, number> = { HOST: 0, ADMIN: 1, MEMBER: 2 };

export async function buildSnapshot(party: Party): Promise<PartySnapshot> {
  const members = await db.partyMember.findMany({
    where: { partyId: party.id, removedAt: null },
    include: memberInclude,
    orderBy: { joinedAt: 'asc' },
  });
  const online = onlineMembers(party.id);
  const info = parseEpisodeKey(party.episodeKey);
  return {
    id: party.id,
    code: party.code,
    episodeKey: party.episodeKey,
    showName: info?.showName ?? '',
    seasonName: info?.seasonName ?? '',
    episodeName: info?.episodeName ?? '',
    videoPath: info?.videoPath ?? '',
    playback: playbackOf(party),
    serverNow: Date.now(),
    settings: { lockTracks: party.lockTracks, audioTrack: party.audioTrack, subtitleTrack: party.subtitleTrack },
    members: members
      .map(member => toMemberView(member, online))
      .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]),
    lastAction: getLastAction(party.id),
  };
}

/** Pushes the room's current state to everyone connected. */
export async function broadcastState(partyId: string): Promise<void> {
  const party = await db.party.findUnique({ where: { id: partyId } });
  if (party) {
    publish(partyId, 'state', await buildSnapshot(party));
  }
}

function toMessageView(message: {
  id: string;
  memberId: string | null;
  body: string;
  createdAt: Date;
  member: MemberWithUser | null;
}): PartyMessageView {
  return {
    id: message.id,
    memberId: message.memberId,
    name: message.member ? memberName(message.member) : null,
    avatarUrl: message.member?.user ? avatarUrl(message.member.user) : null,
    isGuest: message.member ? message.member.userId === null : false,
    body: message.body,
    createdAt: message.createdAt.toISOString(),
  };
}

export async function recentMessages(partyId: string, afterId?: string | null): Promise<PartyMessageView[]> {
  let after: Date | undefined;
  if (afterId) {
    after = (await db.partyMessage.findFirst({ where: { id: afterId, partyId } }))?.createdAt;
  }
  const rows = await db.partyMessage.findMany({
    where: { partyId, ...(after ? { createdAt: { gt: after } } : {}) },
    orderBy: { createdAt: 'desc' },
    take: CHAT_HISTORY,
    include: { member: { include: memberInclude } },
  });
  return rows.reverse().map(toMessageView);
}

async function postMessage(partyId: string, memberId: string | null, body: string): Promise<void> {
  const message = await db.partyMessage.create({
    data: { partyId, memberId, body },
    include: { member: { include: memberInclude } },
  });
  publish(partyId, 'chat', toMessageView(message));
}

export function sendChat(actor: PartyActor, body: string): Promise<void> {
  return postMessage(actor.party.id, actor.member.id, body);
}

// --- Who is asking ------------------------------------------------------------

export interface PartyActor {
  party: Party;
  member: MemberWithUser;
}

async function findOpenParty(partyId: string): Promise<Party | null> {
  if (typeof partyId !== 'string' || !/^[A-Za-z0-9_-]{8,32}$/.test(partyId)) {
    return null;
  }
  const party = await db.party.findUnique({ where: { id: partyId } });
  return party && isPartyOpen(party) ? party : null;
}

async function guestMember(): Promise<MemberWithUser | null> {
  const token = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!token) return null;
  return db.partyMember.findFirst({
    where: { guestTokenHash: hashToken(token), removedAt: null },
    include: memberInclude,
  });
}

export type PartyLookup =
  | { status: 'missing' }
  | { status: 'member'; actor: PartyActor }
  /** The room exists but this visitor is not in it (or was removed). */
  | { status: 'outside'; party: Party; user: User | null; removed: boolean };

/** The room and the caller's place in it: by account if signed in, else by guest cookie. */
export async function lookupParty(partyId: string): Promise<PartyLookup> {
  const party = await findOpenParty(partyId);
  if (!party) return { status: 'missing' };

  const auth = await getSession();
  if (auth) {
    const member = await db.partyMember.findUnique({
      where: { partyId_userId: { partyId, userId: auth.user.id } },
      include: memberInclude,
    });
    if (member && !member.removedAt) return { status: 'member', actor: { party, member } };
    return { status: 'outside', party, user: auth.user, removed: Boolean(member?.removedAt) };
  }

  const guest = await guestMember();
  if (guest && guest.partyId === partyId) {
    return { status: 'member', actor: { party, member: guest } };
  }
  return { status: 'outside', party, user: null, removed: false };
}

/**
 * For media routes: the show a visitor with no account session may load files
 * of, or null. A guest of an open room may load the show that room is playing.
 */
export async function guestShowName(): Promise<string | null> {
  const guest = await guestMember();
  if (!guest) return null;
  const party = await db.party.findUnique({ where: { id: guest.partyId } });
  if (!party || !isPartyOpen(party)) return null;
  return parseEpisodeKey(party.episodeKey)?.showName ?? null;
}

/** True if the request carries the cookie of a guest who is in some open room. */
export async function isActiveGuest(): Promise<boolean> {
  const guest = await guestMember();
  if (!guest) return false;
  const party = await db.party.findUnique({ where: { id: guest.partyId } });
  return Boolean(party && isPartyOpen(party));
}

// --- Creating and joining -----------------------------------------------------

async function existingEpisode(episodeKey: unknown): Promise<{ episodeKey: string; showName: string } | null> {
  const info = parseEpisodeKey(episodeKey);
  if (!info) return null;
  const show = await findShow(info.showName);
  if (!show || !episodeKeysOf(show).includes(info.episodeKey)) return null;
  return { episodeKey: info.episodeKey, showName: info.showName };
}

function newRoomCode(): string {
  return String(randomInt(0, 10_000)).padStart(4, '0');
}

export async function createParty(host: Pick<User, 'id'>, episodeKey: unknown): Promise<Party> {
  const episode = await existingEpisode(episodeKey);
  if (!episode) throw new PartyError('That episode is not in the library', 404);

  const party = await db.party.create({
    data: {
      id: randomBytes(9).toString('base64url'),
      hostId: host.id,
      code: newRoomCode(),
      episodeKey: episode.episodeKey,
      members: { create: { userId: host.id, role: 'HOST' } },
    },
  });
  return party;
}

async function assertRoom(partyId: string): Promise<void> {
  const count = await db.partyMember.count({ where: { partyId, removedAt: null } });
  if (count >= MAX_PARTY_MEMBERS) {
    throw new PartyError('This room is full', 409);
  }
}

/** Adds a signed-in account to the room. The link is all an account needs. */
export async function joinAsUser(party: Party, user: Pick<User, 'id' | 'displayName'>): Promise<void> {
  const existing = await db.partyMember.findUnique({
    where: { partyId_userId: { partyId: party.id, userId: user.id } },
  });
  if (existing?.removedAt) throw new PartyError('You were removed from this room', 403);
  if (existing) return;
  await assertRoom(party.id);
  try {
    await db.partyMember.create({ data: { partyId: party.id, userId: user.id } });
  } catch {
    return; // joined twice at once; the row exists
  }
  await postMessage(party.id, null, `${user.displayName} joined`);
  await broadcastState(party.id);
}

/** Adds an anonymous guest (the caller has already proved the room code) and sets their cookie. */
export async function joinAsGuest(party: Party, name: string, secureCookie: boolean): Promise<void> {
  await assertRoom(party.id);
  const token = randomBytes(32).toString('base64url');
  await db.partyMember.create({
    data: { partyId: party.id, guestName: name, guestTokenHash: hashToken(token) },
  });
  (await cookies()).set(GUEST_COOKIE, token, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: 'lax',
    path: '/',
    expires: new Date(Date.now() + GUEST_TTL_MS),
  });
  await postMessage(party.id, null, `${name} joined as a guest`);
  await broadcastState(party.id);
}

// --- Running the room ---------------------------------------------------------

async function touchParty(party: Party, data: Partial<Party>): Promise<Party> {
  return db.party.update({ where: { id: party.id }, data: { ...data, lastActiveAt: new Date() } });
}

/** Play, pause or seek for everyone. Anyone in the room may. */
export async function controlPlayback(actor: PartyActor, action: PlaybackAction, positionS: number): Promise<void> {
  const now = Date.now();
  const next = applyPlaybackAction(playbackOf(actor.party), action, positionS, now);
  await touchParty(actor.party, { paused: next.paused, positionS: next.positionS, stateAt: new Date(next.at) });
  const verb = action === 'play' ? 'pressed play' : action === 'pause' ? 'paused' : 'jumped to';
  setLastAction(
    actor.party.id,
    `${memberName(actor.member)} ${verb}${action === 'play' ? '' : ` ${action === 'pause' ? 'at ' : ''}${formatClock(positionS)}`}`
  );
  await broadcastState(actor.party.id);
}

async function switchEpisode(party: Party, episodeKey: string, note: string): Promise<void> {
  // A new episode starts paused at the beginning: people's players need a
  // moment to load it (longer the first time, while it is converted), and
  // whoever presses play starts it for everyone together.
  await touchParty(party, { episodeKey, paused: true, positionS: 0, stateAt: new Date() });
  const info = parseEpisodeKey(episodeKey);
  setLastAction(party.id, note);
  await postMessage(party.id, null, `Now showing: ${info?.seasonName} · ${info?.episodeName}`);
  await broadcastState(party.id);
}

/** Host or admin picks another episode of the same show. */
export async function changeEpisode(actor: PartyActor, episodeKey: unknown): Promise<void> {
  const episode = await existingEpisode(episodeKey);
  const current = parseEpisodeKey(actor.party.episodeKey);
  if (!episode || episode.showName !== current?.showName) {
    throw new PartyError('Pick an episode of the show this room is watching', 400);
  }
  if (episode.episodeKey === actor.party.episodeKey) return;
  await switchEpisode(actor.party, episode.episodeKey, `${memberName(actor.member)} changed the episode`);
}

/**
 * A player reached the end of `endedKey`. Moves the room to the next episode,
 * once: later reports for the same episode find the room has moved on.
 */
export async function advanceAfterEnd(actor: PartyActor, endedKey: unknown): Promise<void> {
  if (endedKey !== actor.party.episodeKey) return;
  const info = parseEpisodeKey(actor.party.episodeKey);
  const show = info ? await findShow(info.showName) : null;
  const next = show ? nextEpisodeKey(show, actor.party.episodeKey) : null;
  if (!next) return;
  const claimed = await db.party.updateMany({
    where: { id: actor.party.id, episodeKey: actor.party.episodeKey },
    data: { episodeKey: next },
  });
  if (claimed.count === 1) {
    await switchEpisode({ ...actor.party, episodeKey: next }, next, 'Next episode is ready');
  }
}

export async function updateSettings(
  actor: PartyActor,
  settings: { lockTracks?: boolean; audioTrack?: number; subtitleTrack?: string }
): Promise<void> {
  await touchParty(actor.party, settings);
  if (settings.lockTracks !== undefined) {
    setLastAction(
      actor.party.id,
      settings.lockTracks
        ? `${memberName(actor.member)} set the audio and subtitles for everyone`
        : `${memberName(actor.member)} let everyone pick their own audio and subtitles`
    );
  }
  await broadcastState(actor.party.id);
}

export async function setMemberRole(actor: PartyActor, target: PartyMember, role: 'ADMIN' | 'MEMBER'): Promise<void> {
  await db.partyMember.update({ where: { id: target.id }, data: { role } });
  await broadcastState(actor.party.id);
}

/** Removes someone for good (their connections are told to leave). */
export async function removeMember(actor: PartyActor, target: PartyMember): Promise<void> {
  await db.partyMember.update({
    where: { id: target.id },
    data: { removedAt: new Date(), guestTokenHash: null, role: 'MEMBER' },
  });
  // A guest has no account to ban, and they know the code: change it, so
  // coming back takes a new invitation from someone still in the room.
  if (target.userId === null) {
    await db.party.update({ where: { id: actor.party.id }, data: { code: newRoomCode() } });
  }
  publish(actor.party.id, 'removed', {}, target.id);
  await broadcastState(actor.party.id);
}

/** Leaving on your own: you can come back with the link (or the code). */
export async function leaveParty(actor: PartyActor): Promise<void> {
  await db.partyMember.delete({ where: { id: actor.member.id } });
  if (actor.member.userId === null) {
    (await cookies()).delete(GUEST_COOKIE);
  }
  await broadcastState(actor.party.id);
}

export async function closeParty(actor: PartyActor): Promise<void> {
  await db.party.update({ where: { id: actor.party.id }, data: { closedAt: new Date() } });
  // Guests lose their way in to the media along with the room.
  await db.partyMember.updateMany({ where: { partyId: actor.party.id }, data: { guestTokenHash: null } });
  publish(actor.party.id, 'closed', {});
  dropRoom(actor.party.id);
}

/** Open rooms the user hosts or has joined, newest first. */
export async function listPartiesFor(userId: string) {
  const memberships = await db.partyMember.findMany({
    where: { userId, removedAt: null, party: { closedAt: null } },
    include: { party: { include: { host: { select: { displayName: true } }, _count: { select: { members: true } } } } },
    orderBy: { joinedAt: 'desc' },
    take: 50,
  });
  return memberships
    .filter(m => isPartyOpen(m.party))
    .map(m => {
      const info = parseEpisodeKey(m.party.episodeKey);
      return {
        id: m.party.id,
        showName: info?.showName ?? '',
        seasonName: info?.seasonName ?? '',
        episodeName: info?.episodeName ?? '',
        hostName: m.party.host.displayName,
        isHost: m.party.hostId === userId,
        online: onlineMembers(m.party.id).size,
        createdAt: m.party.createdAt,
      };
    });
}


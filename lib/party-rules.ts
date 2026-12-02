// Watch party rules: the shared playback clock and who may do what. Pure
// functions, shared by the browser and the server, tested without a database.

export type PartyRole = 'HOST' | 'ADMIN' | 'MEMBER';

export interface Playback {
  paused: boolean;
  /** Position in seconds at time `at`. */
  positionS: number;
  /** Server time (ms since epoch) when positionS was true. */
  at: number;
}

export type PlaybackAction = 'play' | 'pause' | 'seek';

/** Where the room is at `now` (server ms): a playing room advances in real time. */
export function positionAt(playback: Playback, now: number): number {
  if (playback.paused) return playback.positionS;
  return Math.max(0, playback.positionS + (now - playback.at) / 1000);
}

export function isValidPosition(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 1e6;
}

/** The room clock after someone plays, pauses or seeks at `positionS`. */
export function applyPlaybackAction(
  playback: Playback,
  action: PlaybackAction,
  positionS: number,
  now: number
): Playback {
  switch (action) {
    case 'play':
      return { paused: false, positionS, at: now };
    case 'pause':
      return { paused: true, positionS, at: now };
    case 'seek':
      return { paused: playback.paused, positionS, at: now };
  }
}

/** Hosts and room admins run the room: episode, track lock, removing people, promoting. */
export function canManage(role: PartyRole): boolean {
  return role === 'HOST' || role === 'ADMIN';
}

export type MemberAction = 'promote' | 'demote' | 'remove';

/** Why `actor` may not do `action` to `target`, or null if they may. */
export function memberActionError(
  actor: { id: string; role: PartyRole },
  target: { id: string; role: PartyRole },
  action: MemberAction
): string | null {
  if (!canManage(actor.role)) {
    return 'Only the host and room admins can do that';
  }
  if (target.role === 'HOST') {
    return "The host can't be changed or removed";
  }
  if (actor.id === target.id && action !== 'demote') {
    return action === 'remove' ? 'Use Leave to leave the room' : 'You are already an admin';
  }
  if (action === 'promote' && target.role === 'ADMIN') {
    return 'They are already an admin';
  }
  if (action === 'demote' && target.role !== 'ADMIN') {
    return 'They are not an admin';
  }
  return null;
}

export const ROOM_CODE_LENGTH = 4;

export function isRoomCode(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}$/.test(value);
}

export const GUEST_NAME_MAX = 24;

/** The trimmed guest name, or a message saying why it won't do. */
export function cleanGuestName(value: unknown): { name: string } | { error: string } {
  if (typeof value !== 'string') return { error: 'Enter a name' };
  const name = value.replace(/\s+/g, ' ').trim();
  if (name.length === 0) return { error: 'Enter a name' };
  if (name.length > GUEST_NAME_MAX) return { error: `Names can be at most ${GUEST_NAME_MAX} characters` };
  return { name };
}

export const CHAT_MAX_LENGTH = 500;

export function cleanChatBody(value: unknown): { body: string } | { error: string } {
  if (typeof value !== 'string') return { error: 'Type a message first' };
  const body = value.replace(/\s*\n\s*/g, ' ').trim();
  if (body.length === 0) return { error: 'Type a message first' };
  if (body.length > CHAT_MAX_LENGTH) return { error: `Messages can be at most ${CHAT_MAX_LENGTH} characters` };
  return { body };
}

/** A room nobody has touched for this long counts as over. */
export const PARTY_IDLE_MS = 24 * 60 * 60 * 1000;

export function isPartyOpen(party: { closedAt: Date | null; lastActiveAt: Date }, now = Date.now()): boolean {
  return party.closedAt === null && now - party.lastActiveAt.getTime() < PARTY_IDLE_MS;
}

/** "1:02:03" / "12:34". */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

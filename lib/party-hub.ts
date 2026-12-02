// Live connections to watch party rooms. One process serves everything
// (Decisions #15), so the hub is plain memory: who is listening to which room,
// and a way to push an event to all of them. Room state itself is in Postgres.

export type HubEvent = 'state' | 'chat' | 'removed' | 'closed';
type Listener = (event: HubEvent, data: unknown) => void;

interface Subscriber {
  memberId: string;
  listener: Listener;
}

interface Room {
  subscribers: Set<Subscriber>;
  /** Members reached by polling instead of a stream: memberId → last seen (ms). */
  polled: Map<string, number>;
  /** The latest "who did what", shown under the player. */
  lastAction: { text: string; at: number } | null;
}

const POLL_ONLINE_MS = 15_000;

// Parked on globalThis so every route bundle (and dev hot reloads) shares it.
const globalForHub = globalThis as unknown as { partyRooms?: Map<string, Room> };
const rooms = (globalForHub.partyRooms ??= new Map<string, Room>());

function room(partyId: string): Room {
  let entry = rooms.get(partyId);
  if (!entry) {
    entry = { subscribers: new Set(), polled: new Map(), lastAction: null };
    rooms.set(partyId, entry);
  }
  return entry;
}

function cleanup(partyId: string) {
  const entry = rooms.get(partyId);
  if (entry && entry.subscribers.size === 0 && entry.polled.size === 0 && !entry.lastAction) {
    rooms.delete(partyId);
  }
}

/** Starts delivering the room's events to `listener`. Returns the unsubscribe function. */
export function subscribe(partyId: string, memberId: string, listener: Listener): () => void {
  const subscriber: Subscriber = { memberId, listener };
  room(partyId).subscribers.add(subscriber);
  return () => {
    const entry = rooms.get(partyId);
    entry?.subscribers.delete(subscriber);
    cleanup(partyId);
  };
}

/** Sends an event to everyone in the room, or only to one member's connections. */
export function publish(partyId: string, event: HubEvent, data: unknown, onlyMemberId?: string): void {
  const entry = rooms.get(partyId);
  if (!entry) return;
  for (const subscriber of [...entry.subscribers]) {
    if (onlyMemberId && subscriber.memberId !== onlyMemberId) continue;
    try {
      subscriber.listener(event, data);
    } catch {
      entry.subscribers.delete(subscriber);
    }
  }
}

/** Marks a member as present although they have no stream (polling fallback). */
export function touch(partyId: string, memberId: string): boolean {
  const entry = room(partyId);
  const wasOnline = onlineMembers(partyId).has(memberId);
  entry.polled.set(memberId, Date.now());
  return !wasOnline;
}

export function onlineMembers(partyId: string): Set<string> {
  const online = new Set<string>();
  const entry = rooms.get(partyId);
  if (!entry) return online;
  for (const subscriber of entry.subscribers) {
    online.add(subscriber.memberId);
  }
  const cutoff = Date.now() - POLL_ONLINE_MS;
  for (const [memberId, seen] of entry.polled) {
    if (seen >= cutoff) online.add(memberId);
    else entry.polled.delete(memberId);
  }
  return online;
}

export function setLastAction(partyId: string, text: string): void {
  room(partyId).lastAction = { text, at: Date.now() };
}

export function getLastAction(partyId: string): { text: string; at: number } | null {
  return rooms.get(partyId)?.lastAction ?? null;
}

/** Forgets a room that has ended. */
export function dropRoom(partyId: string): void {
  rooms.delete(partyId);
}

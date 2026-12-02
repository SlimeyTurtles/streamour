import { describe, expect, it } from 'vitest';
import {
  applyPlaybackAction,
  canManage,
  cleanChatBody,
  cleanGuestName,
  formatClock,
  isPartyOpen,
  isRoomCode,
  memberActionError,
  positionAt,
  type Playback,
} from './party-rules';

describe('the room clock', () => {
  const t0 = 1_000_000;

  it('stands still while paused and advances in real time while playing', () => {
    const paused: Playback = { paused: true, positionS: 30, at: t0 };
    expect(positionAt(paused, t0 + 60_000)).toBe(30);
    const playing: Playback = { paused: false, positionS: 30, at: t0 };
    expect(positionAt(playing, t0 + 12_500)).toBe(42.5);
  });

  it('play, pause and seek restamp the clock at the given position', () => {
    const start: Playback = { paused: true, positionS: 0, at: t0 };
    const playing = applyPlaybackAction(start, 'play', 10, t0 + 1000);
    expect(playing).toEqual({ paused: false, positionS: 10, at: t0 + 1000 });
    const paused = applyPlaybackAction(playing, 'pause', 15, t0 + 6000);
    expect(paused).toEqual({ paused: true, positionS: 15, at: t0 + 6000 });
  });

  it('seeking keeps whether the room is playing', () => {
    const playing: Playback = { paused: false, positionS: 10, at: t0 };
    expect(applyPlaybackAction(playing, 'seek', 300, t0 + 5).paused).toBe(false);
    const paused: Playback = { paused: true, positionS: 10, at: t0 };
    expect(applyPlaybackAction(paused, 'seek', 300, t0 + 5).paused).toBe(true);
  });
});

describe('who may manage', () => {
  const host = { id: 'h', role: 'HOST' as const };
  const admin = { id: 'a', role: 'ADMIN' as const };
  const member = { id: 'm', role: 'MEMBER' as const };
  const other = { id: 'o', role: 'MEMBER' as const };

  it('hosts and admins manage, members do not', () => {
    expect(canManage('HOST')).toBe(true);
    expect(canManage('ADMIN')).toBe(true);
    expect(canManage('MEMBER')).toBe(false);
    expect(memberActionError(member, other, 'remove')).not.toBeNull();
    expect(memberActionError(member, other, 'promote')).not.toBeNull();
  });

  it('admins have the host powers over everyone but the host', () => {
    expect(memberActionError(admin, member, 'promote')).toBeNull();
    expect(memberActionError(admin, member, 'remove')).toBeNull();
    expect(memberActionError(admin, { id: 'a2', role: 'ADMIN' }, 'demote')).toBeNull();
    expect(memberActionError(admin, host, 'remove')).not.toBeNull();
    expect(memberActionError(admin, host, 'demote')).not.toBeNull();
  });

  it('refuses no-op and self-removal', () => {
    expect(memberActionError(host, admin, 'promote')).not.toBeNull();
    expect(memberActionError(host, member, 'demote')).not.toBeNull();
    expect(memberActionError(admin, admin, 'remove')).not.toBeNull();
    expect(memberActionError(host, host, 'remove')).not.toBeNull();
  });
});

describe('input rules', () => {
  it('room codes are exactly four digits', () => {
    expect(isRoomCode('0420')).toBe(true);
    for (const bad of ['420', '12345', 'abcd', 1234, null]) {
      expect(isRoomCode(bad)).toBe(false);
    }
  });

  it('guest names are trimmed, collapsed and limited', () => {
    expect(cleanGuestName('  Sam   the  guest ')).toEqual({ name: 'Sam the guest' });
    expect(cleanGuestName('   ')).toHaveProperty('error');
    expect(cleanGuestName('x'.repeat(25))).toHaveProperty('error');
  });

  it('chat messages are single-line and limited', () => {
    expect(cleanChatBody(' hi\nthere ')).toEqual({ body: 'hi there' });
    expect(cleanChatBody('')).toHaveProperty('error');
    expect(cleanChatBody('x'.repeat(501))).toHaveProperty('error');
  });
});

describe('isPartyOpen', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  it('is closed when ended or idle for a day', () => {
    expect(isPartyOpen({ closedAt: null, lastActiveAt: new Date(now - 3600_000) }, now)).toBe(true);
    expect(isPartyOpen({ closedAt: new Date(now), lastActiveAt: new Date(now) }, now)).toBe(false);
    expect(isPartyOpen({ closedAt: null, lastActiveAt: new Date(now - 25 * 3600_000) }, now)).toBe(false);
  });
});

describe('formatClock', () => {
  it('formats minutes and hours', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(754)).toBe('12:34');
    expect(formatClock(3723)).toBe('1:02:03');
  });
});

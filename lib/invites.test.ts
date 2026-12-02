import { describe, expect, it } from 'vitest';
import { inviteStatus } from './invites';

const now = new Date('2026-12-02T12:00:00Z');
const later = new Date('2026-12-09T12:00:00Z');
const earlier = new Date('2026-12-01T12:00:00Z');

describe('inviteStatus', () => {
  it('is active while unused, unexpired and not revoked', () => {
    expect(inviteStatus({ expiresAt: later, maxUses: 1, useCount: 0, revokedAt: null }, now)).toBe('active');
    expect(inviteStatus({ expiresAt: later, maxUses: 3, useCount: 2, revokedAt: null }, now)).toBe('active');
  });

  it('is used once every use is taken', () => {
    expect(inviteStatus({ expiresAt: later, maxUses: 1, useCount: 1, revokedAt: null }, now)).toBe('used');
  });

  it('expires at its expiry time', () => {
    expect(inviteStatus({ expiresAt: earlier, maxUses: 1, useCount: 0, revokedAt: null }, now)).toBe('expired');
    expect(inviteStatus({ expiresAt: now, maxUses: 1, useCount: 0, revokedAt: null }, now)).toBe('expired');
  });

  it('revoked wins over everything else', () => {
    expect(inviteStatus({ expiresAt: later, maxUses: 1, useCount: 0, revokedAt: earlier }, now)).toBe('revoked');
  });
});

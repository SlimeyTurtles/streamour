import { describe, expect, it } from 'vitest';
import { cleanCategories, compareFriendStatus, friendStatus } from './activity-rules';

const now = Date.parse('2026-12-02T12:00:00Z');
const ago = (ms: number) => new Date(now - ms);

describe('friendStatus', () => {
  it('is watching when progress was saved in the last two minutes', () => {
    expect(friendStatus({ lastWatchedAt: ago(30_000), recommends: false }, now)).toBe('watching');
    expect(friendStatus({ lastWatchedAt: ago(30_000), recommends: true }, now)).toBe('watching');
  });

  it('is recommends when they recommend it and are not watching right now', () => {
    expect(friendStatus({ lastWatchedAt: ago(3_600_000), recommends: true }, now)).toBe('recommends');
    expect(friendStatus({ lastWatchedAt: null, recommends: true }, now)).toBe('recommends');
  });

  it('is watched for older activity, and nothing with no activity', () => {
    expect(friendStatus({ lastWatchedAt: ago(5 * 60_000), recommends: false }, now)).toBe('watched');
    expect(friendStatus({ lastWatchedAt: null, recommends: false }, now)).toBeNull();
  });

  it('orders watching, then recommends, then watched', () => {
    expect(['watched', 'watching', 'recommends'].sort((a, b) => compareFriendStatus(a as never, b as never))).toEqual([
      'watching',
      'recommends',
      'watched',
    ]);
  });
});

describe('cleanCategories', () => {
  it('trims, drops duplicates ignoring case, and ignores junk', () => {
    expect(cleanCategories(['  Comedy ', 'comedy', 'Sci-Fi', '', 7, null])).toEqual(['Comedy', 'Sci-Fi']);
    expect(cleanCategories('Comedy')).toEqual([]);
  });

  it('limits how many and how long', () => {
    expect(cleanCategories(Array.from({ length: 20 }, (_, i) => `C${i}`))).toHaveLength(8);
    expect(cleanCategories(['x'.repeat(50)])[0]).toHaveLength(30);
  });
});

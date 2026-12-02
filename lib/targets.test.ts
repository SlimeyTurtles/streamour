import { describe, expect, it } from 'vitest';
import { averageScore, cleanCommentBody, isValidScore, parseTargetKey } from './targets';

describe('parseTargetKey', () => {
  it('recognises shows, seasons and episodes', () => {
    expect(parseTargetKey('Rick and Morty')).toMatchObject({ type: 'show', showId: 'rick-and-morty' });
    expect(parseTargetKey('Rick and Morty/Season 2')).toMatchObject({ type: 'season', seasonName: 'Season 2' });
    expect(parseTargetKey('Rick and Morty/Season 2/01 - Pilot.mkv')).toMatchObject({
      type: 'episode',
      episodeName: '01 - Pilot',
      label: 'Rick and Morty · Season 2 · 01 - Pilot',
    });
  });

  it('rejects traversal, empty segments and things that are not media', () => {
    for (const key of ['', '..', 'Show/..', 'Show//x', 'Show/Extras', 'Show/Season 1/notes.txt', 'a/Season 1/b.mkv/c', 'Show\\x', 42, null]) {
      expect(parseTargetKey(key)).toBeNull();
    }
  });
});

describe('isValidScore', () => {
  it('accepts whole numbers 1 to 10 only', () => {
    expect([1, 5, 10].every(isValidScore)).toBe(true);
    expect([0, 11, 7.5, '8', null, NaN].some(isValidScore)).toBe(false);
  });
});

describe('cleanCommentBody', () => {
  it('trims and limits length', () => {
    expect(cleanCommentBody('  hi  ')).toEqual({ body: 'hi' });
    expect(cleanCommentBody('   ')).toHaveProperty('error');
    expect(cleanCommentBody('x'.repeat(1001))).toHaveProperty('error');
    expect(cleanCommentBody(undefined)).toHaveProperty('error');
  });
});

describe('averageScore', () => {
  it('rounds to one decimal and is null when empty', () => {
    expect(averageScore([])).toBeNull();
    expect(averageScore([8, 9, 9])).toBe(8.7);
    expect(averageScore([10])).toBe(10);
  });
});

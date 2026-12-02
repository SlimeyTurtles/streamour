import path from 'path';
import { describe, expect, it } from 'vitest';
import { getMediaDir, isPathInShow, resolveMediaPath } from './media-path';

const inMedia = (...parts: string[]) => path.join(getMediaDir(), ...parts);

describe('resolveMediaPath', () => {
  it('resolves encoded segments inside the media folder', () => {
    expect(resolveMediaPath(['Show', 'Season%201', '01.mkv'])).toBe(inMedia('Show', 'Season 1', '01.mkv'));
  });

  it('refuses paths that leave the media folder', () => {
    expect(resolveMediaPath(['..', 'etc', 'passwd'])).toBeNull();
    expect(resolveMediaPath(['Show', '..%2F..%2F..%2Fetc'])).toBeNull();
    expect(resolveMediaPath([])).toBeNull();
  });
});

describe('isPathInShow', () => {
  it('accepts files of the show', () => {
    expect(isPathInShow(inMedia('Show', 'Season 1', '01.mkv'), 'Show')).toBe(true);
    expect(isPathInShow(inMedia('Show', 'thumbnail.jpg'), 'Show')).toBe(true);
  });

  it('refuses other shows, including ones reached by climbing out with ..', () => {
    expect(isPathInShow(inMedia('Other', 'Season 1', '01.mkv'), 'Show')).toBe(false);
    const sneaky = resolveMediaPath(['Show', '..', 'Other', 'Season 1', '01.mkv']);
    expect(sneaky).toBe(inMedia('Other', 'Season 1', '01.mkv'));
    expect(isPathInShow(sneaky!, 'Show')).toBe(false);
    const encoded = resolveMediaPath(['Show', 'x%2F..%2F..%2FOther', '01.mkv']);
    expect(isPathInShow(encoded!, 'Show')).toBe(false);
  });

  it('refuses a show whose name is a prefix of another, and unsafe names', () => {
    expect(isPathInShow(inMedia('Show 2', 'Season 1', '01.mkv'), 'Show')).toBe(false);
    expect(isPathInShow(inMedia('Show', '01.mkv'), '..')).toBe(false);
    expect(isPathInShow(inMedia('Show', '01.mkv'), '')).toBe(false);
    expect(isPathInShow(inMedia('a', 'b', '01.mkv'), 'a/b')).toBe(false);
  });
});

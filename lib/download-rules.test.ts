import { describe, expect, it } from 'vitest';
import {
  downloadIdFromTags,
  guessShowAndSeason,
  isKeptFile,
  phaseOf,
  planTidy,
  savePathFor,
  seasonError,
  showFolderError,
} from './download-rules';

describe('showFolderError', () => {
  it('accepts ordinary names', () => {
    expect(showFolderError('Rick and Morty')).toBeNull();
    expect(showFolderError("Bob's Burgers (2011)")).toBeNull();
  });

  it('refuses anything that could leave the media folder or hide', () => {
    for (const bad of ['', '  ', '..', '../x', 'a/b', 'a\\b', '.hidden', 'x.', ' x', 'x ', 'a:b', 'a\u0000b', 'x'.repeat(101)]) {
      expect(showFolderError(bad), JSON.stringify(bad)).not.toBeNull();
    }
    expect(showFolderError(12)).not.toBeNull();
  });
});

describe('seasonError', () => {
  it('accepts 0 to 99 and nothing else', () => {
    expect(seasonError(0)).toBeNull();
    expect(seasonError(12)).toBeNull();
    for (const bad of [-1, 100, 1.5, '1', null, NaN]) {
      expect(seasonError(bad)).not.toBeNull();
    }
  });
});

describe('savePathFor', () => {
  it('builds the folder the library scan reads', () => {
    expect(savePathFor('/media/', 'Space Cats', 2)).toBe('/media/Space Cats/Season 2');
  });
});

describe('planTidy', () => {
  it('keeps videos and subtitles, skips the rest', () => {
    expect(isKeptFile('Show.S01E01.mkv')).toBe(true);
    expect(isKeptFile('Subs/Show.S01E01.srt')).toBe(true);
    expect(isKeptFile('Sample/sample.mkv')).toBe(false);
    expect(isKeptFile('show.sample.mkv')).toBe(false);
    expect(isKeptFile('Sampled.Life.S01E01.mkv')).toBe(true);
    expect(isKeptFile('poster.jpg')).toBe(false);
    expect(isKeptFile('readme.txt')).toBe(false);
  });

  it('moves nested episodes up and leaves top-level ones alone', () => {
    const plan = planTidy([
      { index: 0, name: 'E01.mkv' },
      { index: 1, name: 'Disc 1/E02.mkv' },
      { index: 2, name: 'Disc 1/info.nfo' },
      { index: 3, name: 'Sample/sample.mkv' },
    ]);
    expect(plan.skip).toEqual([2, 3]);
    expect(plan.renames).toEqual([{ from: 'Disc 1/E02.mkv', to: 'E02.mkv' }]);
  });

  it('does not move a file onto another with the same name', () => {
    const plan = planTidy([
      { index: 0, name: 'E01.mkv' },
      { index: 1, name: 'alt/e01.mkv' },
      { index: 2, name: 'a/E02.mkv' },
      { index: 3, name: 'b/E02.mkv' },
    ]);
    expect(plan.renames).toEqual([{ from: 'a/E02.mkv', to: 'E02.mkv' }]);
  });
});

describe('guessShowAndSeason', () => {
  it('reads release names', () => {
    expect(guessShowAndSeason('Space.Cats.S02.1080p.WEB.x264-GRP')).toEqual({ showName: 'Space Cats', season: 2 });
    expect(guessShowAndSeason('Space Cats S01E05 720p')).toEqual({ showName: 'Space Cats', season: 1 });
    expect(guessShowAndSeason('Space Cats - Season 3 Complete')).toEqual({ showName: 'Space Cats', season: 3 });
  });

  it('reuses the folder of a show already in the library', () => {
    expect(guessShowAndSeason('space.cats.S02.1080p', ['Space Cats']).showName).toBe('Space Cats');
  });

  it('falls back to season 1 and never produces a bad folder name', () => {
    const guess = guessShowAndSeason('Some: Movie? 2019 1080p');
    expect(guess.season).toBe(1);
    expect(showFolderError(guess.showName)).toBeNull();
  });
});

describe('phaseOf', () => {
  it('maps the torrent client states', () => {
    expect(phaseOf('metaDL', 0)).toBe('starting');
    expect(phaseOf('downloading', 0.4)).toBe('downloading');
    expect(phaseOf('stalledDL', 0.4)).toBe('stalled');
    expect(phaseOf('stoppedDL', 0.4)).toBe('paused');
    expect(phaseOf('stalledUP', 1)).toBe('finished');
    expect(phaseOf('uploading', 1)).toBe('finished');
    expect(phaseOf('error', 0.2)).toBe('error');
  });
});

describe('downloadIdFromTags', () => {
  it('finds the download id and ignores the tidied marker', () => {
    expect(downloadIdFromTags('streamour-tidied, streamour-abc123')).toBe('abc123');
    expect(downloadIdFromTags('streamour-empty, streamour-tidied, streamour-abc123')).toBe('abc123');
    expect(downloadIdFromTags('other')).toBeNull();
    expect(downloadIdFromTags('')).toBeNull();
  });
});

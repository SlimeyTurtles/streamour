import { describe, expect, it } from 'vitest';
import { MAX_UPLOAD_BYTES, uploadFileNameError, uploadSizeError } from './upload-rules';

describe('uploadFileNameError', () => {
  it('accepts episode files, subtitles and thumbnails', () => {
    for (const ok of ['01 - Pilot.mkv', 'S01E02.MP4', '01 - Pilot.srt', 'x.vtt', 'thumbnail.jpg']) {
      expect(uploadFileNameError(ok), ok).toBeNull();
    }
  });

  it('refuses paths, hidden files and other types', () => {
    for (const bad of ['', '../x.mkv', 'a/b.mkv', 'a\\b.mkv', '.hidden.mkv', 'run.sh', 'noext', 'x.mkv ', 'a:b.mkv', 'x.mkv.exe', 'y'.repeat(198) + '.mkv', 5]) {
      expect(uploadFileNameError(bad), String(bad)).not.toBeNull();
    }
  });
});

describe('uploadSizeError', () => {
  it('accepts sizes up to the limit', () => {
    expect(uploadSizeError(1)).toBeNull();
    expect(uploadSizeError(MAX_UPLOAD_BYTES)).toBeNull();
  });

  it('refuses empty, oversized and nonsense sizes', () => {
    for (const bad of [0, -1, 1.5, MAX_UPLOAD_BYTES + 1, '10', null]) {
      expect(uploadSizeError(bad)).not.toBeNull();
    }
  });
});

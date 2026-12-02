import { describe, expect, it } from 'vitest';
import { defaultSubtitle, hlsMasterUrl, trackLabel, validAudio, validSubtitle, type SubtitleTrack } from './tracks';

const subs: SubtitleTrack[] = [
  { id: 's3', label: 'Spanish', language: 'spa', url: '/x?subtitle=3' },
  { id: 's4', label: 'English', language: 'eng', url: '/x?subtitle=4' },
];

describe('trackLabel', () => {
  it('prefers the title, adds the language when the title lacks it, falls back to a number', () => {
    expect(trackLabel('English Dub', 'eng', 1)).toBe('English Dub');
    expect(trackLabel('Commentary', 'jpn', 0)).toBe('Japanese · Commentary');
    expect(trackLabel('', 'jpn', 0)).toBe('Japanese');
    expect(trackLabel('', 'und', 2)).toBe('Track 3');
  });
});

describe('defaultSubtitle', () => {
  it('prefers an external file, then English, then the first, then off', () => {
    expect(defaultSubtitle([...subs, { id: 'ext', label: 'File', language: 'en', url: '/x.srt' }])).toBe('ext');
    expect(defaultSubtitle(subs)).toBe('s4');
    expect(defaultSubtitle([subs[0]])).toBe('s3');
    expect(defaultSubtitle([])).toBe('off');
  });
});

describe('validAudio / validSubtitle', () => {
  it('fall back when the episode has no such track', () => {
    const audio = [{ id: 0, label: 'Japanese', language: 'jpn' }, { id: 1, label: 'English', language: 'eng' }];
    expect(validAudio(audio, 1)).toBe(1);
    expect(validAudio(audio, 5)).toBe(0);
    expect(validAudio(audio, '1')).toBe(0);
    expect(validSubtitle(subs, 's3')).toBe('s3');
    expect(validSubtitle(subs, 'off')).toBe('off');
    expect(validSubtitle(subs, 's99')).toBe('s4');
  });
});

describe('hlsMasterUrl', () => {
  it('maps MKV media URLs to the master playlist and leaves other files alone', () => {
    expect(hlsMasterUrl('/api/media/Show/Season%201/01.mkv')).toBe('/api/hls/Show/Season%201/01.mkv/master.m3u8');
    expect(hlsMasterUrl('/api/media/Show/Season%201/01.mp4')).toBeNull();
  });
});

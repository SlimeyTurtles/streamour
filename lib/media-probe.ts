// Server-side: what audio and subtitle streams a video file has (ffprobe).

import { spawn } from 'child_process';
import fs from 'fs/promises';
import { trackLabel } from './tracks';

export interface ProbedStream {
  /** Index among all streams of the file (what `-map 0:<index>` takes). */
  index: number;
  codec: string;
  language: string;
  title: string;
}

export interface ProbeResult {
  audio: ProbedStream[];
  subtitles: ProbedStream[];
}

// Subtitle codecs ffmpeg can turn into text. Picture-based ones (PGS, VobSub)
// can't become WebVTT, so they are not offered.
const TEXT_SUBTITLE_CODECS = new Set(['subrip', 'srt', 'ass', 'ssa', 'mov_text', 'webvtt', 'text']);

interface RawStream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  tags?: { language?: string; title?: string };
}

function runFfprobe(filePath: string): Promise<RawStream[]> {
  return new Promise(resolve => {
    const ffprobe = spawn('ffprobe', [
      '-v', 'error',
      '-show_entries', 'stream=index,codec_type,codec_name:stream_tags=language,title',
      '-of', 'json',
      filePath,
    ]);
    let output = '';
    ffprobe.stdout.on('data', data => {
      output += data.toString();
    });
    ffprobe.on('close', code => {
      if (code !== 0) return resolve([]);
      try {
        resolve(JSON.parse(output).streams ?? []);
      } catch {
        resolve([]);
      }
    });
    ffprobe.on('error', () => resolve([]));
  });
}

const cache = new Map<string, { mtimeMs: number; result: ProbeResult }>();
const CACHE_LIMIT = 500;

/** The file's audio and text-subtitle streams. Cached until the file changes. */
export async function probeStreams(filePath: string): Promise<ProbeResult> {
  const { mtimeMs } = await fs.stat(filePath);
  const cached = cache.get(filePath);
  if (cached && cached.mtimeMs === mtimeMs) {
    return cached.result;
  }

  const streams = await runFfprobe(filePath);
  const toStream = (s: RawStream): ProbedStream => ({
    index: s.index,
    codec: s.codec_name ?? '',
    language: s.tags?.language ?? 'und',
    title: s.tags?.title ?? '',
  });
  const result: ProbeResult = {
    audio: streams.filter(s => s.codec_type === 'audio').map(toStream),
    subtitles: streams
      .filter(s => s.codec_type === 'subtitle' && TEXT_SUBTITLE_CODECS.has(s.codec_name ?? ''))
      .map(toStream),
  };

  if (cache.size >= CACHE_LIMIT) {
    cache.clear();
  }
  cache.set(filePath, { mtimeMs, result });
  return result;
}

export function audioLabel(stream: ProbedStream, position: number): string {
  return trackLabel(stream.title, stream.language, position);
}

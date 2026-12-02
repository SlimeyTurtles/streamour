import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { getCacheDir, thumbnailCachePath } from '@/lib/cache';
import { nearestImageWidth } from '@/lib/images';
import { requireMediaAccess } from '@/lib/media-access';
import { getMediaDir, resolveMediaPath } from '@/lib/media-path';

// One resize at a time per output file, and only a few ffmpeg at once: a page
// of uncached posters must not start thirty processes on a laptop.
const inProgress = new Map<string, Promise<void>>();
const MAX_PARALLEL = 3;
let running = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) {
    await new Promise<void>(resolve => waiting.push(resolve));
  }
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

function resize(source: string, target: string, width: number): Promise<void> {
  return withSlot(async () => {
    await fs.mkdir(path.dirname(target), { recursive: true });
    // Write to a temporary name so a half-written file is never served.
    const temporary = `${target}.${process.pid}.tmp.jpg`;
    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-i', source,
        // Never enlarge; keep the aspect ratio; even height for the encoder.
        '-vf', `scale='min(${width},iw)':-2`,
        '-frames:v', '1',
        '-q:v', '7',
        temporary,
      ]);
      ffmpeg.on('close', code => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with code ${code}`))));
      ffmpeg.on('error', reject);
    });
    await fs.rename(temporary, target);
  });
}

// GET /api/img/<media path of an image>?w=<width>: the image as a JPEG no
// wider than one of the allowed widths. Made once, then served from the cache.
export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const denied = await requireMediaAccess(segments);
  if (denied) return denied;

  const mediaPath = resolveMediaPath(segments);
  if (!mediaPath || !/\.(jpe?g|png)$/i.test(mediaPath)) {
    return new NextResponse(null, { status: 404 });
  }
  // A generated thumbnail in the cache stands in for a file next to the source.
  const generated = thumbnailCachePath(mediaPath);
  const source = existsSync(generated) ? generated : mediaPath;

  let sourceStat;
  try {
    sourceStat = await fs.stat(source);
    if (!sourceStat.isFile()) throw new Error('not a file');
  } catch {
    return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'private, max-age=300' } });
  }

  const width = nearestImageWidth(Number(request.nextUrl.searchParams.get('w') ?? 320));
  const target = path.join(getCacheDir(), 'img', String(width), path.relative(getMediaDir(), mediaPath)) + '.jpg';

  let fresh = false;
  try {
    fresh = (await fs.stat(target)).mtimeMs >= sourceStat.mtimeMs;
  } catch {
    // not made yet
  }
  if (!fresh) {
    let job = inProgress.get(target);
    if (!job) {
      job = resize(source, target, width).finally(() => inProgress.delete(target));
      inProgress.set(target, job);
    }
    try {
      await job;
    } catch (error) {
      console.error(`Resizing ${source} failed:`, error);
      return new NextResponse(null, { status: 404 });
    }
  }

  const data = await fs.readFile(target);
  return new NextResponse(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(data.length),
      // Posters rarely change; a week in the browser saves the most bandwidth.
      'Cache-Control': 'private, max-age=604800, stale-while-revalidate=2592000',
    },
  });
}

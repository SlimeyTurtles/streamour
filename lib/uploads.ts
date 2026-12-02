// Uploading episode files from a browser, in chunks.
//
// This is the only code that writes into the media folder, and it does so
// through UPLOAD_DIR (the same folder mounted writable), never through the
// read-only path the rest of the app reads from. A file is assembled in
// "<UPLOAD_DIR>/.uploads/<id>.part" and only moved into its season folder when
// it is complete, so the library never shows half an episode.

import { randomBytes } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { savePathFor, seasonError, showFolderError } from './download-rules';
import { MAX_CHUNK_BYTES, uploadFileNameError, uploadSizeError } from './upload-rules';

export class UploadError extends Error {
  constructor(
    message: string,
    public status = 400,
    public extra: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = 'UploadError';
  }
}

function uploadDir(): string | null {
  return process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : null;
}

export function uploadsConfigured(): boolean {
  return uploadDir() !== null;
}

interface UploadSession {
  userId: string;
  partPath: string;
  targetPath: string;
  size: number;
  /** Appends run one after another, never interleaved. */
  queue: Promise<unknown>;
  touchedAt: number;
}

const STALE_MS = 24 * 60 * 60 * 1000;
const globalForUploads = globalThis as unknown as { uploadSessions?: Map<string, UploadSession> };
const sessions = (globalForUploads.uploadSessions ??= new Map());

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

/** Removes abandoned part files (and their sessions) older than a day. */
async function sweep(partsDir: string): Promise<void> {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (now - session.touchedAt > STALE_MS) sessions.delete(id);
  }
  for (const name of await fs.readdir(partsDir).catch(() => [])) {
    if (!name.endsWith('.part') || sessions.has(name.slice(0, -5))) continue;
    const file = path.join(partsDir, name);
    const stat = await fs.stat(file).catch(() => null);
    if (stat && now - stat.mtimeMs > STALE_MS) await fs.unlink(file).catch(() => {});
  }
}

/** Starts an upload of one file into "<show>/Season <n>/<fileName>". */
export async function createUpload(
  userId: string,
  input: { showName: unknown; season: unknown; fileName: unknown; size: unknown }
): Promise<{ id: string }> {
  const dir = uploadDir();
  if (!dir) throw new UploadError('Uploads are not set up on this server', 503);
  const problem =
    showFolderError(input.showName) ??
    seasonError(input.season) ??
    uploadFileNameError(input.fileName) ??
    uploadSizeError(input.size);
  if (problem) throw new UploadError(problem);

  const seasonDir = savePathFor(dir, input.showName as string, input.season as number);
  const targetPath = path.join(seasonDir, input.fileName as string);
  // The names are validated above; this is the belt to those braces.
  if (!path.resolve(targetPath).startsWith(dir + path.sep)) {
    throw new UploadError('That is not a place in the library');
  }
  if (await exists(targetPath)) {
    throw new UploadError('That season already has a file with this name', 409);
  }

  const partsDir = path.join(dir, '.uploads');
  await fs.mkdir(partsDir, { recursive: true });
  await sweep(partsDir);
  const id = randomBytes(16).toString('hex');
  const partPath = path.join(partsDir, `${id}.part`);
  await fs.writeFile(partPath, new Uint8Array(0), { flag: 'wx' });
  sessions.set(id, {
    userId,
    partPath,
    targetPath,
    size: input.size as number,
    queue: Promise.resolve(),
    touchedAt: Date.now(),
  });
  return { id };
}

function sessionFor(id: string, userId: string): UploadSession {
  const session = sessions.get(id);
  if (!session || session.userId !== userId) {
    throw new UploadError('That upload is no longer open. Start it again.', 404);
  }
  session.touchedAt = Date.now();
  return session;
}

async function receivedBytes(session: UploadSession): Promise<number> {
  return (await fs.stat(session.partPath)).size;
}

/** How much of the file the server has, so the browser can resume. */
export async function uploadProgress(id: string, userId: string): Promise<{ received: number; size: number }> {
  const session = sessionFor(id, userId);
  return { received: await receivedBytes(session), size: session.size };
}

/**
 * Appends a chunk that starts at `offset`. If the server has a different
 * amount, nothing is written and the error carries `received`, so the browser
 * continues from there.
 */
export async function appendChunk(
  id: string,
  userId: string,
  offset: number,
  chunk: Uint8Array
): Promise<{ received: number }> {
  const session = sessionFor(id, userId);
  if (chunk.length === 0 || chunk.length > MAX_CHUNK_BYTES) {
    throw new UploadError('That chunk is empty or too large', 413);
  }
  const run = session.queue.then(async () => {
    const received = await receivedBytes(session);
    if (offset !== received) {
      throw new UploadError('The upload is at a different position', 409, { received });
    }
    if (received + chunk.length > session.size) {
      throw new UploadError('More data than the file was said to have');
    }
    await fs.appendFile(session.partPath, chunk);
    return { received: received + chunk.length };
  });
  session.queue = run.catch(() => {});
  return run;
}

/** Moves a complete upload into its season folder. Never replaces a file. */
export async function finishUpload(id: string, userId: string): Promise<void> {
  const session = sessionFor(id, userId);
  await session.queue;
  const received = await receivedBytes(session);
  if (received !== session.size) {
    throw new UploadError('The upload is not complete', 409, { received });
  }
  const dir = uploadDir()!;
  const seasonDir = path.dirname(session.targetPath);
  await fs.mkdir(seasonDir, { recursive: true });
  // The torrent client (another user) must be able to add to these folders too.
  for (const folder of [path.dirname(seasonDir), seasonDir]) {
    if (folder.startsWith(dir + path.sep)) await fs.chmod(folder, 0o777).catch(() => {});
  }
  try {
    // link() fails if the name is taken, unlike rename(), which would replace it.
    await fs.link(session.partPath, session.targetPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new UploadError('That season already has a file with this name', 409);
    }
    throw error;
  }
  await fs.chmod(session.targetPath, 0o664).catch(() => {});
  await fs.unlink(session.partPath).catch(() => {});
  sessions.delete(id);
}

/** Gives up on an upload and deletes what was received. */
export async function abortUpload(id: string, userId: string): Promise<void> {
  const session = sessionFor(id, userId);
  sessions.delete(id);
  await session.queue;
  await fs.unlink(session.partPath).catch(() => {});
}

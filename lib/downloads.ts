// Downloading shows to the server: search (Prowlarr), start and follow
// downloads (qBittorrent), and remember who asked for what (`downloads`).

import { randomBytes } from 'crypto';
import type { User } from '@prisma/client';
import { db } from './db';
import {
  DOWNLOAD_TAG_PREFIX,
  EMPTY_TAG,
  TIDIED_TAG,
  downloadIdFromTags,
  hasTag,
  isKeptFile,
  phaseOf,
  planTidy,
  savePathFor,
  seasonError,
  showFolderError,
  type DownloadPhase,
} from './download-rules';
import {
  DownloadServiceError,
  listIndexers,
  prowlarrConfigured,
  resolveTorrent,
  searchProwlarr,
  type IndexerOutcome,
  type ProwlarrResult,
} from './prowlarr';
import {
  addTag,
  addTorrent,
  listTorrents,
  qbittorrentConfigured,
  removeTorrent,
  renameFile,
  skipFiles,
  torrentFiles,
  transferStatus,
  type Torrent,
  type TransferStatus,
} from './qbittorrent';

export { DownloadServiceError };

export function downloadsConfigured(): boolean {
  return prowlarrConfigured() && qbittorrentConfigured();
}

/** The media folder as the torrent client sees it. */
function mediaRoot(): string {
  return process.env.DOWNLOADS_MEDIA_ROOT || '/media';
}

/** A search result as the browser sees it: no links, only an id to send back. */
export interface SearchResult {
  id: string;
  title: string;
  size: number;
  seeders: number;
  leechers: number;
  indexer: string;
  publishDate: string | null;
}

// Results stay on the server for half an hour, so "Download" can refer to one
// by id and the browser never holds a link (or Prowlarr's API key).
const RESULT_TTL_MS = 30 * 60 * 1000;
const MAX_REMEMBERED = 2000;
const globalForDownloads = globalThis as unknown as {
  downloadResults?: Map<string, { at: number; result: ProwlarrResult }>;
};
const remembered = (globalForDownloads.downloadResults ??= new Map());

function remember(result: ProwlarrResult): string {
  const now = Date.now();
  for (const [id, entry] of remembered) {
    if (now - entry.at > RESULT_TTL_MS || remembered.size > MAX_REMEMBERED) remembered.delete(id);
    else break; // insertion order is age order
  }
  const id = randomBytes(12).toString('base64url');
  remembered.set(id, { at: now, result });
  return id;
}

export interface SearchOutcome {
  results: SearchResult[];
  /** Each indexer asked, and whether it answered in time. */
  indexers: IndexerOutcome[];
}

export async function searchDownloads(query: string): Promise<SearchOutcome> {
  const { results, indexers } = await searchProwlarr(query);
  return {
    indexers,
    results: results
      .sort((a, b) => b.seeders - a.seeders)
      .slice(0, 80)
      .map(result => ({
        id: remember(result),
        title: result.title,
        size: result.size,
        seeders: result.seeders,
        leechers: result.leechers,
        indexer: result.indexer,
        publishDate: result.publishDate,
      })),
  };
}

export interface DownloadsStatus {
  /** Names of the indexers search uses; null when the search service is down. */
  indexers: string[] | null;
  /** Null when the torrent client is down. */
  transfer: TransferStatus | null;
}

/** Whether the two services behind the Downloads page are up, and what they have. */
export async function downloadsStatus(): Promise<DownloadsStatus> {
  const [indexers, transfer] = await Promise.allSettled([listIndexers(), transferStatus()]);
  return {
    indexers: indexers.status === 'fulfilled' ? indexers.value.map(indexer => indexer.name) : null,
    transfer: transfer.status === 'fulfilled' ? transfer.value : null,
  };
}

export class DownloadError extends Error {
  constructor(
    message: string,
    public status = 400
  ) {
    super(message);
    this.name = 'DownloadError';
  }
}

/** Starts downloading a search result into `<show>/Season <n>/`. */
export async function startDownload(
  user: Pick<User, 'id'>,
  resultId: unknown,
  showName: unknown,
  season: unknown
): Promise<{ id: string }> {
  const nameError = showFolderError(showName);
  if (nameError) throw new DownloadError(nameError);
  const numberError = seasonError(season);
  if (numberError) throw new DownloadError(numberError);
  const entry = typeof resultId === 'string' ? remembered.get(resultId) : undefined;
  if (!entry || Date.now() - entry.at > RESULT_TTL_MS) {
    throw new DownloadError('That search result has expired. Search again.', 410);
  }

  const source = await resolveTorrent(entry.result);
  const download = await db.download.create({
    data: {
      userId: user.id,
      title: entry.result.title.slice(0, 300),
      showName: showName as string,
      season: season as number,
      indexer: entry.result.indexer.slice(0, 100) || null,
    },
  });
  try {
    await addTorrent(source, {
      savePath: savePathFor(mediaRoot(), showName as string, season as number),
      tag: `${DOWNLOAD_TAG_PREFIX}${download.id}`,
    });
  } catch (error) {
    await db.download.delete({ where: { id: download.id } }).catch(() => {});
    throw error;
  }
  // A .torrent file's contents are known at once; a magnet link's arrive a
  // little later. Tidy now, and again until it has happened.
  await tidyAll().catch(() => {});
  for (const delay of [5_000, 20_000, 60_000, 300_000]) {
    setTimeout(() => void tidyAll().catch(() => {}), delay).unref?.();
  }
  return { id: download.id };
}

/**
 * Makes a torrent's episodes land directly in the season folder: skips files
 * that are not video or subtitles and moves nested ones up. Done once per
 * torrent, as soon as its file list is known.
 */
async function tidy(torrent: Torrent): Promise<void> {
  const files = await torrentFiles(torrent.hash);
  if (files.length === 0) return; // metadata not here yet
  const plan = planTidy(files);
  await skipFiles(torrent.hash, plan.skip);
  if (!files.some(file => /\.(mkv|mp4)$/i.test(file.name) && isKeptFile(file.name))) {
    // Nothing to watch in here: download none of it and say so on the page.
    await addTag(torrent.hash, EMPTY_TAG);
  }
  for (const rename of plan.renames) {
    await renameFile(torrent.hash, rename.from, rename.to);
  }
  await addTag(torrent.hash, TIDIED_TAG);
}

async function tidyAll(torrents?: Torrent[]): Promise<void> {
  for (const torrent of torrents ?? (await listTorrents())) {
    if (!hasTag(torrent.tags, TIDIED_TAG) && downloadIdFromTags(torrent.tags)) {
      await tidy(torrent).catch(error => console.error('Tidying a download failed:', error));
    }
  }
}

export interface DownloadRow {
  id: string;
  title: string;
  showName: string;
  season: number;
  requestedBy: string;
  phase: DownloadPhase;
  /** What went wrong, when the phase is 'error'. */
  problem: string | null;
  /** 0 to 1. */
  progress: number;
  bytesPerSecond: number;
  /** Seconds left, or null when unknown. */
  etaSeconds: number | null;
  size: number;
  seeds: number;
  addedAt: string;
}

/** Every download Streamour started that the torrent client still knows about. */
export async function listDownloads(): Promise<DownloadRow[]> {
  const torrents = await listTorrents();
  void tidyAll(torrents).catch(() => {});

  const byId = new Map<string, Torrent>();
  for (const torrent of torrents) {
    const id = downloadIdFromTags(torrent.tags);
    if (id) byId.set(id, torrent);
  }
  if (byId.size === 0) return [];
  const rows = await db.download.findMany({
    where: { id: { in: [...byId.keys()] } },
    include: { user: { select: { displayName: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(row => {
    const torrent = byId.get(row.id)!;
    const empty = hasTag(torrent.tags, EMPTY_TAG);
    const phase = empty ? 'error' : phaseOf(torrent.state, torrent.progress);
    return {
      id: row.id,
      title: row.title,
      showName: row.showName,
      season: row.season,
      requestedBy: row.user.displayName,
      phase,
      problem: empty ? 'There is no video in this torrent' : phase === 'error' ? 'The download failed' : null,
      progress: empty ? 0 : torrent.progress,
      bytesPerSecond: phase === 'downloading' ? torrent.dlspeed : 0,
      etaSeconds: phase === 'downloading' && torrent.eta > 0 && torrent.eta < 8_640_000 ? torrent.eta : null,
      size: torrent.size,
      seeds: torrent.num_seeds,
      addedAt: row.createdAt.toISOString(),
    };
  });
}

/**
 * Takes a download off the list. An unfinished one is cancelled and its
 * partial files deleted; a finished one only leaves the torrent client, and
 * the episodes stay in the library.
 */
export async function removeDownload(id: string): Promise<{ deletedFiles: boolean }> {
  const torrent = (await listTorrents()).find(item => downloadIdFromTags(item.tags) === id);
  if (!torrent) throw new DownloadError('That download is no longer running', 404);
  const finished = !hasTag(torrent.tags, EMPTY_TAG) && phaseOf(torrent.state, torrent.progress) === 'finished';
  await removeTorrent(torrent.hash, !finished);
  return { deletedFiles: !finished };
}

// The torrent client (qBittorrent) on the server, over its Web API.
//
// It runs inside a VPN-only container and trusts requests from Streamour's
// address on a private Docker network, so there is no password here.

import { DownloadServiceError } from './prowlarr';

export const CATEGORY = 'streamour';

function baseUrl(): string | null {
  return process.env.QBITTORRENT_URL?.replace(/\/+$/, '') ?? null;
}

export function qbittorrentConfigured(): boolean {
  return baseUrl() !== null;
}

async function call(path: string, body?: URLSearchParams | FormData): Promise<Response> {
  const base = baseUrl();
  if (!base) throw new DownloadServiceError('Downloads are not set up on this server', 503);
  let response: Response;
  try {
    response = await fetch(`${base}/api/v2/${path}`, {
      method: body ? 'POST' : 'GET',
      body,
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    });
  } catch {
    throw new DownloadServiceError('The download service did not answer');
  }
  if (response.status === 403 || response.status === 401) {
    throw new DownloadServiceError('The download service refused Streamour');
  }
  return response;
}

async function post(path: string, fields: Record<string, string>): Promise<Response> {
  return call(path, new URLSearchParams(fields));
}

export interface Torrent {
  hash: string;
  name: string;
  state: string;
  progress: number;
  dlspeed: number;
  eta: number;
  size: number;
  tags: string;
  added_on: number;
  num_seeds: number;
}

export async function listTorrents(): Promise<Torrent[]> {
  const response = await call(`torrents/info?category=${CATEGORY}`);
  if (!response.ok) throw new DownloadServiceError('Could not list downloads');
  return (await response.json()) as Torrent[];
}

export async function addTorrent(
  source: { magnet: string } | { file: Uint8Array },
  options: { savePath: string; tag: string }
): Promise<void> {
  // The category may already exist (409); either way it does afterwards.
  await post('torrents/createCategory', { category: CATEGORY, savePath: '' });

  const form = new FormData();
  if ('magnet' in source) {
    form.set('urls', source.magnet);
  } else {
    form.set('torrents', new Blob([source.file as BlobPart], { type: 'application/x-bittorrent' }), 'download.torrent');
  }
  form.set('savepath', options.savePath);
  form.set('category', CATEGORY);
  form.set('tags', options.tag);
  // Put the files straight into the season folder, without the torrent's own top folder.
  form.set('contentLayout', 'NoSubfolder');
  form.set('autoTMM', 'false');
  const response = await call('torrents/add', form);
  // Older versions answer "Ok." or "Fails."; newer ones a JSON summary.
  const text = await response.text();
  let failed = /^fails/i.test(text.trim());
  try {
    const summary = JSON.parse(text) as { failure_count?: number; success_count?: number };
    failed = (summary.failure_count ?? 0) > 0 && (summary.success_count ?? 0) === 0;
  } catch {
    // not JSON
  }
  if (!response.ok || failed) {
    throw new DownloadServiceError(
      response.status === 415 ? 'That torrent is not valid' : 'The download service did not accept the torrent. It may already be on the list.'
    );
  }
}

export async function torrentFiles(hash: string): Promise<{ index: number; name: string }[]> {
  const response = await call(`torrents/files?hash=${hash}`);
  if (!response.ok) return [];
  return ((await response.json()) as { index: number; name: string }[]).map(file => ({
    index: file.index,
    name: file.name,
  }));
}

export async function skipFiles(hash: string, indexes: number[]): Promise<void> {
  if (indexes.length === 0) return;
  await post('torrents/filePrio', { hash, id: indexes.join('|'), priority: '0' });
}

export async function renameFile(hash: string, from: string, to: string): Promise<void> {
  await post('torrents/renameFile', { hash, oldPath: from, newPath: to });
}

export async function addTag(hash: string, tag: string): Promise<void> {
  await post('torrents/addTags', { hashes: hash, tags: tag });
}

/** Removes a torrent from the client; `deleteFiles` also deletes what it downloaded. */
export async function removeTorrent(hash: string, deleteFiles: boolean): Promise<void> {
  const response = await post('torrents/delete', { hashes: hash, deleteFiles: String(deleteFiles) });
  if (!response.ok) throw new DownloadServiceError('Could not remove the download');
}

export interface TransferStatus {
  /** "connected", "firewalled" or "disconnected", as the client reports it. */
  connection: string;
  downloadBytesPerSecond: number;
  uploadBytesPerSecond: number;
  /** Free space where downloads are saved, or null when not reported. */
  freeBytes: number | null;
}

/** How the torrent client is doing right now. */
export async function transferStatus(): Promise<TransferStatus> {
  const response = await call('sync/maindata');
  if (!response.ok) throw new DownloadServiceError('Could not read the download service status');
  const data = (await response.json()) as {
    server_state?: { connection_status?: string; dl_info_speed?: number; up_info_speed?: number; free_space_on_disk?: number };
  };
  const state = data.server_state ?? {};
  return {
    connection: state.connection_status ?? 'unknown',
    downloadBytesPerSecond: state.dl_info_speed ?? 0,
    uploadBytesPerSecond: state.up_info_speed ?? 0,
    freeBytes: typeof state.free_space_on_disk === 'number' ? state.free_space_on_disk : null,
  };
}

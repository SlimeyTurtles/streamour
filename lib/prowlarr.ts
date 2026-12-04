// Torrent search through Prowlarr (the indexers are configured in its own UI).

export interface ProwlarrResult {
  title: string;
  size: number;
  seeders: number;
  leechers: number;
  indexer: string;
  publishDate: string | null;
  /** A magnet link, when the indexer gives one directly. */
  magnetUrl: string | null;
  /** Prowlarr's own download link; carries its API key, so it never leaves the server. */
  downloadUrl: string | null;
}

export class DownloadServiceError extends Error {
  constructor(
    message: string,
    public status = 502
  ) {
    super(message);
    this.name = 'DownloadServiceError';
  }
}

function config(): { url: string; apiKey: string } | null {
  const url = process.env.PROWLARR_URL?.replace(/\/+$/, '');
  const apiKey = process.env.PROWLARR_API_KEY;
  return url && apiKey ? { url, apiKey } : null;
}

export function prowlarrConfigured(): boolean {
  return config() !== null;
}

interface RawResult {
  title?: string;
  size?: number;
  seeders?: number;
  leechers?: number;
  indexer?: string;
  publishDate?: string;
  magnetUrl?: string;
  downloadUrl?: string;
  guid?: string;
  protocol?: string;
}

export interface Indexer {
  id: number;
  name: string;
}

/** The torrent indexers switched on in Prowlarr. */
export async function listIndexers(): Promise<Indexer[]> {
  const prowlarr = config();
  if (!prowlarr) throw new DownloadServiceError('Search is not set up on this server', 503);
  let response: Response;
  try {
    response = await fetch(`${prowlarr.url}/api/v1/indexer`, {
      headers: { 'X-Api-Key': prowlarr.apiKey },
      signal: AbortSignal.timeout(8_000),
      cache: 'no-store',
    });
  } catch {
    throw new DownloadServiceError('The search service did not answer');
  }
  if (!response.ok) {
    throw new DownloadServiceError(`The search service answered ${response.status}`);
  }
  const raw = (await response.json()) as { id?: number; name?: string; enable?: boolean; protocol?: string }[];
  return raw
    .filter(item => item.enable && item.protocol === 'torrent' && typeof item.id === 'number')
    .map(item => ({ id: item.id!, name: item.name ?? `Indexer ${item.id}` }));
}

// The proxy in front of the site gives up on a request after 60 seconds, so
// every indexer gets less than that, and a slow one only loses its own results.
export const INDEXER_TIMEOUT_MS = 40_000;

async function searchIndexer(
  prowlarr: { url: string; apiKey: string },
  indexer: Indexer,
  query: string
): Promise<ProwlarrResult[]> {
  const url = `${prowlarr.url}/api/v1/search?type=search&limit=100&indexerIds=${indexer.id}&query=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: { 'X-Api-Key': prowlarr.apiKey },
    signal: AbortSignal.timeout(INDEXER_TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`answered ${response.status}`);
  const raw = (await response.json()) as RawResult[];
  return raw
    .filter(item => item.protocol === 'torrent' && item.title)
    .map(item => {
      const magnet = [item.magnetUrl, item.guid, item.downloadUrl].find(value => value?.startsWith('magnet:'));
      return {
        title: item.title!,
        size: item.size ?? 0,
        seeders: item.seeders ?? 0,
        leechers: item.leechers ?? 0,
        indexer: item.indexer ?? indexer.name,
        publishDate: item.publishDate ?? null,
        magnetUrl: magnet ?? null,
        downloadUrl: item.downloadUrl && !item.downloadUrl.startsWith('magnet:') ? item.downloadUrl : null,
      };
    })
    .filter(item => item.magnetUrl || item.downloadUrl);
}

export interface IndexerOutcome {
  name: string;
  /** False when the indexer failed or took too long. */
  answered: boolean;
  count: number;
}

/**
 * Searches every indexer at the same time, each on its own clock: the answer
 * holds what came back in time, and says which indexers did not make it.
 */
export async function searchProwlarr(query: string): Promise<{ results: ProwlarrResult[]; indexers: IndexerOutcome[] }> {
  const prowlarr = config();
  if (!prowlarr) throw new DownloadServiceError('Search is not set up on this server', 503);
  const indexers = await listIndexers();
  const settled = await Promise.allSettled(indexers.map(indexer => searchIndexer(prowlarr, indexer, query)));
  const results: ProwlarrResult[] = [];
  const outcomes = settled.map((outcome, index) => {
    if (outcome.status === 'fulfilled') results.push(...outcome.value);
    return {
      name: indexers[index].name,
      answered: outcome.status === 'fulfilled',
      count: outcome.status === 'fulfilled' ? outcome.value.length : 0,
    };
  });
  return { results, indexers: outcomes };
}

/**
 * Turns a search result into something the torrent client accepts: a magnet
 * link, or the bytes of a .torrent file fetched through Prowlarr.
 */
export async function resolveTorrent(
  result: Pick<ProwlarrResult, 'magnetUrl' | 'downloadUrl'>
): Promise<{ magnet: string } | { file: Uint8Array }> {
  if (result.magnetUrl) return { magnet: result.magnetUrl };
  const prowlarr = config();
  if (!prowlarr || !result.downloadUrl) throw new DownloadServiceError('That result has no download link');

  // Only ever fetch from Prowlarr itself, whatever host its link names.
  const link = new URL(result.downloadUrl);
  const target = `${prowlarr.url}${link.pathname}${link.search}`;
  let response: Response;
  try {
    response = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(30_000), cache: 'no-store' });
  } catch {
    throw new DownloadServiceError('Could not fetch the torrent from the indexer');
  }
  const location = response.headers.get('location');
  if (response.status >= 300 && response.status < 400 && location?.startsWith('magnet:')) {
    return { magnet: location };
  }
  if (!response.ok) {
    throw new DownloadServiceError('The indexer did not hand over the torrent');
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  // A .torrent file is a bencoded dictionary: it starts with "d".
  if (bytes.length === 0 || bytes.length > 10 * 1024 * 1024 || bytes[0] !== 0x64) {
    throw new DownloadServiceError('The indexer returned something that is not a torrent');
  }
  return { file: bytes };
}

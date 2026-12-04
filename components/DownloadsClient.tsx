'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowseIcon, CheckIcon, ClockIcon, DownloadIcon, ShieldIcon } from './icons';
import { StatTile } from './ui';
import { api, errorMessage } from '@/lib/api-client';
import { guessShowAndSeason, seasonError, showFolderError, type DownloadPhase } from '@/lib/download-rules';

interface SearchResult {
  id: string;
  title: string;
  size: number;
  seeders: number;
  leechers: number;
  indexer: string;
  publishDate: string | null;
}

interface DownloadRow {
  id: string;
  title: string;
  showName: string;
  season: number;
  requestedBy: string;
  phase: DownloadPhase;
  problem: string | null;
  progress: number;
  bytesPerSecond: number;
  etaSeconds: number | null;
  size: number;
  seeds: number;
}

interface IndexerOutcome {
  name: string;
  answered: boolean;
  count: number;
}

interface Status {
  indexers: string[] | null;
  transfer: {
    connection: string;
    downloadBytesPerSecond: number;
    uploadBytesPerSecond: number;
    freeBytes: number | null;
  } | null;
}

type SortKey = 'seeders' | 'size' | 'newest';
const SORTS: Record<SortKey, { label: string; compare: (a: SearchResult, b: SearchResult) => number }> = {
  seeders: { label: 'Most seeders', compare: (a, b) => b.seeders - a.seeders },
  size: { label: 'Largest', compare: (a, b) => b.size - a.size },
  newest: {
    label: 'Newest',
    compare: (a, b) => (b.publishDate ? Date.parse(b.publishDate) : 0) - (a.publishDate ? Date.parse(a.publishDate) : 0),
  },
};

/** How likely a result is to download at all, from its seeder count. */
function health(seeders: number): { label: string; dot: string } {
  if (seeders >= 20) return { label: 'Fast', dot: 'bg-live' };
  if (seeders >= 3) return { label: 'OK', dot: 'bg-rec' };
  if (seeders >= 1) return { label: 'Slow', dot: 'bg-red-400' };
  return { label: 'Nobody sharing', dot: 'bg-gray-600' };
}

const PHASE_BADGE: Record<DownloadPhase, string> = {
  starting: 'bg-gray-800 text-gray-200',
  downloading: 'bg-gray-800 text-live',
  stalled: 'bg-gray-800 text-rec',
  paused: 'bg-gray-800 text-gray-300',
  finished: 'bg-gray-800 text-live',
  error: 'bg-red-950 text-red-300',
};

function formatBytes(bytes: number): string {
  if (!bytes) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const power = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** power;
  return `${value >= 100 || power === 0 ? Math.round(value) : value.toFixed(1)} ${units[power]}`;
}

function formatEta(seconds: number): string {
  if (seconds < 90) return 'about a minute left';
  if (seconds < 3600) return `${Math.round(seconds / 60)} min left`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ${Math.round((seconds % 3600) / 60)} min left`;
  return `${Math.round(seconds / 86_400)} days left`;
}

function formatAge(iso: string | null): string {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (!Number.isFinite(days) || days < 0) return '';
  if (days < 1) return 'today';
  if (days < 60) return `${days} d old`;
  if (days < 730) return `${Math.round(days / 30)} mo old`;
  return `${Math.round(days / 365)} y old`;
}

const PHASE_TEXT: Record<DownloadPhase, string> = {
  starting: 'Starting',
  downloading: 'Downloading',
  stalled: 'Waiting for seeders',
  paused: 'Paused',
  finished: 'Finished',
  error: 'Failed',
};

const INPUT =
  'h-11 px-3 bg-gray-800 border border-gray-700 rounded-lg text-sm focus:outline-none focus:border-red-500 min-w-0';
const BUTTON =
  'inline-flex items-center justify-center h-11 px-4 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50';

/** The "which show and season is this?" step under a search result. */
function StartForm({
  result,
  showNames,
  onStarted,
  onCancel,
}: {
  result: SearchResult;
  showNames: string[];
  onStarted: () => void;
  onCancel: () => void;
}) {
  const guess = guessShowAndSeason(result.title, showNames);
  const [showName, setShowName] = useState(guess.showName);
  const [season, setSeason] = useState(String(guess.season));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isNew = !showNames.includes(showName);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const seasonNumber = Number(season);
    const problem = showFolderError(showName) ?? seasonError(season.trim() === '' ? NaN : seasonNumber);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/api/downloads', { method: 'POST', body: { resultId: result.id, showName, season: seasonNumber } });
      onStarted();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-3 rounded-lg bg-gray-950 ring-1 ring-gray-800 p-3 sm:p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 min-w-[12rem] text-xs text-gray-400">
          Show
          <input
            value={showName}
            onChange={event => setShowName(event.target.value)}
            list="download-show-names"
            autoFocus
            className={`${INPUT} mt-1 w-full text-gray-50`}
          />
        </label>
        <label className="w-24 text-xs text-gray-400">
          Season
          <input
            value={season}
            onChange={event => setSeason(event.target.value)}
            inputMode="numeric"
            className={`${INPUT} mt-1 w-full text-gray-50`}
          />
        </label>
        <button type="submit" disabled={busy} className={`${BUTTON} bg-red-600 hover:bg-red-700 text-white`}>
          {busy ? 'Starting…' : 'Start download'}
        </button>
        <button type="button" onClick={onCancel} className={`${BUTTON} bg-gray-800 hover:bg-gray-700 text-gray-50`}>
          Cancel
        </button>
      </div>
      <p className="mt-2 text-xs text-gray-400">
        {isNew ? 'A new show will be created with this name. ' : 'Adds to the show already in the library. '}
        Episodes are saved to <span className="text-gray-200">{showName || '…'} / Season {season || '…'}</span>.
      </p>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </form>
  );
}

function DownloadCard({ row, onRemove }: { row: DownloadRow; onRemove: (row: DownloadRow) => void }) {
  const percent = Math.floor(row.progress * 100);
  const finished = row.phase === 'finished';
  return (
    <li className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">
              {row.showName} · Season {row.season}
            </span>
            <span className={`text-[11px] font-bold uppercase tracking-wide rounded-full px-2 py-0.5 ${PHASE_BADGE[row.phase]}`}>
              {finished ? 'In the library' : PHASE_TEXT[row.phase]}
            </span>
          </div>
          <div className="text-xs text-gray-400 break-words mt-1">{row.title}</div>
        </div>
        <button
          type="button"
          onClick={() => onRemove(row)}
          className="shrink-0 h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-medium"
        >
          {finished ? 'Clear' : 'Cancel'}
        </button>
      </div>
      {!finished && (
        <div className="flex items-center gap-3 mt-3">
          <div
            className="flex-1 h-2 rounded-full bg-gray-800 overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={`${row.showName} season ${row.season}`}
          >
            <div className={`h-full ${row.phase === 'error' ? 'bg-red-500' : 'bg-red-600'}`} style={{ width: `${percent}%` }} />
          </div>
          <span className="text-sm font-bold tabular-nums w-11 text-right">{percent}%</span>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
        {row.problem && <span className="text-red-300">{row.problem}</span>}
        {row.size > 0 && <span>{formatBytes(row.size)}</span>}
        {row.bytesPerSecond > 0 && <span className="text-gray-200">{formatBytes(row.bytesPerSecond)}/s</span>}
        {row.etaSeconds !== null && <span>{formatEta(row.etaSeconds)}</span>}
        {!finished && row.phase !== 'error' && <span>{row.seeds} seeding</span>}
        <span>asked for by {row.requestedBy}</span>
      </div>
    </li>
  );
}

export default function DownloadsClient({ showNames }: { showNames: string[] }) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [outcomes, setOutcomes] = useState<IndexerOutcome[]>([]);
  const [sort, setSort] = useState<SortKey>('seeders');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [downloads, setDownloads] = useState<DownloadRow[] | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async (): Promise<DownloadRow[] | null> => {
    void api<Status>('/api/downloads/status')
      .then(setStatus)
      .catch(() => {});
    try {
      const data = await api<{ downloads: DownloadRow[] }>('/api/downloads');
      setDownloads(data.downloads);
      setListError(null);
      return data.downloads;
    } catch (err) {
      setListError(errorMessage(err));
      return null;
    }
  }, []);

  // Follow running downloads closely, idle ones rarely, and nothing while the
  // tab is in the background.
  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      const rows = document.hidden ? null : await refresh();
      if (stopped) return;
      const active = rows?.some(row => row.phase !== 'finished' && row.phase !== 'error');
      timer.current = setTimeout(tick, active ? 4000 : 20_000);
    };
    queueMicrotask(tick);
    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const search = async (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (q.length < 2 || searching) return;
    setSearching(true);
    setSearchError(null);
    setPicked(null);
    setNotice(null);
    try {
      const data = await api<{ results: SearchResult[]; indexers: IndexerOutcome[] }>(
        `/api/downloads/search?q=${encodeURIComponent(q)}`
      );
      setResults(data.results);
      setOutcomes(data.indexers ?? []);
    } catch (err) {
      setSearchError(errorMessage(err));
      setResults(null);
      setOutcomes([]);
    } finally {
      setSearching(false);
    }
  };

  const remove = async (row: DownloadRow) => {
    const finished = row.phase === 'finished';
    if (
      !finished &&
      !row.problem &&
      !window.confirm(`Cancel "${row.title}"? What it has downloaded so far is deleted.`)
    ) {
      return;
    }
    try {
      await api(`/api/downloads/${row.id}`, { method: 'DELETE' });
      await refresh();
    } catch (err) {
      setListError(errorMessage(err));
    }
  };

  const active = downloads?.filter(row => row.phase !== 'finished') ?? [];
  const finished = downloads?.filter(row => row.phase === 'finished') ?? [];
  const sorted = results ? [...results].sort(SORTS[sort].compare) : null;
  const silent = outcomes.filter(outcome => !outcome.answered);
  const transfer = status?.transfer ?? null;
  const indexers = status?.indexers ?? null;
  const online = transfer !== null && transfer.connection !== 'disconnected';

  return (
    <div className="space-y-9">
      <datalist id="download-show-names">
        {showNames.map(name => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Private connection (VPN)"
          value={!status ? '…' : online ? 'On' : 'Off'}
          hint={!status ? 'checking' : online ? 'downloads go through the VPN' : 'downloads are paused until it is back'}
          icon={<ShieldIcon />}
          tone={!status ? 'plain' : online ? 'good' : 'bad'}
        />
        <StatTile
          label="Search sources"
          value={!status ? '…' : indexers === null ? 'Down' : indexers.length}
          hint={
            !status
              ? 'checking'
              : indexers === null
                ? 'the search service is not answering'
                : indexers.length === 0
                  ? 'none added yet'
                  : indexers.join(', ')
          }
          icon={<BrowseIcon />}
          tone={!status ? 'plain' : indexers && indexers.length > 0 ? 'good' : 'warn'}
        />
        <StatTile
          label="Downloading now"
          value={active.length}
          hint={transfer && transfer.downloadBytesPerSecond > 0 ? `${formatBytes(transfer.downloadBytesPerSecond)}/s` : 'nothing moving'}
          icon={<DownloadIcon />}
          tone={active.length > 0 ? 'good' : 'plain'}
        />
        <StatTile
          label="Free space"
          value={transfer?.freeBytes != null ? formatBytes(transfer.freeBytes) : '…'}
          hint="on the media drive"
          icon={<ClockIcon />}
        />
      </div>

      {status && indexers !== null && indexers.length === 0 && (
        <p className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4 text-sm text-gray-300">
          Search has nowhere to look yet. An owner adds search sources (indexers) in the search service on the server;
          until then every search comes back empty.
        </p>
      )}

      <section aria-labelledby="downloads-search">
        <h2 id="downloads-search" className="text-lg font-bold mb-3">
          Find a show
        </h2>
        <form onSubmit={search} className="flex gap-2" role="search">
          <span className="relative flex-1 min-w-0">
            <BrowseIcon
              width={18}
              height={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Show name, for example: space cats season 2"
              aria-label="Search for a show to download"
              className="w-full h-12 pl-10 pr-3 bg-gray-900 border border-gray-700 rounded-lg text-sm focus:outline-none focus:border-gray-400"
            />
          </span>
          <button
            type="submit"
            disabled={searching || query.trim().length < 2}
            className={`${BUTTON} h-12 px-5 bg-red-600 hover:bg-red-700 text-white`}
          >
            {searching ? 'Searching…' : 'Search'}
          </button>
        </form>
        {searching && (
          <p className="mt-3 text-sm text-gray-400" role="status">
            Asking {indexers && indexers.length > 0 ? indexers.join(', ') : 'the search sources'}. Slow ones are given
            40 seconds.
          </p>
        )}
        {notice && (
          <p className="mt-3 text-sm text-live flex items-center gap-2" role="status">
            <CheckIcon width={16} height={16} /> {notice}
          </p>
        )}
        {searchError && <p className="mt-3 text-sm text-red-400">{searchError}</p>}
        {silent.length > 0 && !searching && (
          <p className="mt-3 text-sm text-rec">
            {silent.map(outcome => outcome.name).join(', ')} did not answer in time, so{' '}
            {silent.length === 1 ? 'its' : 'their'} results are missing. Searching again often works.
          </p>
        )}
        {sorted && sorted.length === 0 && (
          <p className="mt-3 text-sm text-gray-400">
            {outcomes.length === 0
              ? 'There are no search sources to ask yet.'
              : silent.length === outcomes.length
                ? 'No source answered.'
                : 'Nothing found. Try fewer words, or the show name on its own.'}
          </p>
        )}
        {sorted && sorted.length > 0 && (
          <>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-gray-400">
                {sorted.length} result{sorted.length === 1 ? '' : 's'}
              </span>
              <span className="flex items-center gap-1">
                <span className="text-gray-500 mr-1">Sort</span>
                {(Object.keys(SORTS) as SortKey[]).map(key => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSort(key)}
                    aria-pressed={sort === key}
                    className={`px-2.5 py-1 rounded-md ${sort === key ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white'}`}
                  >
                    {SORTS[key].label}
                  </button>
                ))}
              </span>
            </div>
            <ul className="mt-2 divide-y divide-gray-800 rounded-xl bg-gray-900 ring-1 ring-gray-800">
              {sorted.map(result => {
                const state = health(result.seeders);
                return (
                  <li key={result.id} className="p-3 sm:p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium break-words">{result.title}</div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
                          <span className="inline-flex items-center gap-1.5 text-gray-200">
                            <span className={`w-2 h-2 rounded-full ${state.dot}`} aria-hidden="true" />
                            {state.label} · {result.seeders} seeding
                          </span>
                          {result.size > 0 && <span>{formatBytes(result.size)}</span>}
                          {formatAge(result.publishDate) && <span>{formatAge(result.publishDate)}</span>}
                          {result.indexer && <span className="rounded bg-gray-800 px-1.5 py-0.5">{result.indexer}</span>}
                        </div>
                      </div>
                      {picked !== result.id && (
                        <button
                          type="button"
                          onClick={() => setPicked(result.id)}
                          className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold"
                        >
                          <DownloadIcon width={16} height={16} /> Download
                        </button>
                      )}
                    </div>
                    {picked === result.id && (
                      <StartForm
                        result={result}
                        showNames={showNames}
                        onCancel={() => setPicked(null)}
                        onStarted={() => {
                          setPicked(null);
                          setNotice(`Started: ${result.title}. It is in the list below.`);
                          void refresh();
                        }}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="downloads-running">
        <h2 id="downloads-running" className="text-lg font-bold mb-3">
          Downloading
        </h2>
        {listError && <p className="text-sm text-red-400 mb-3">{listError}</p>}
        {!downloads ? (
          !listError && <p className="text-sm text-gray-400">Loading…</p>
        ) : active.length === 0 ? (
          <p className="text-sm text-gray-400 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4">
            Nothing is downloading. Search above to add a show.
          </p>
        ) : (
          <ul className="space-y-3">
            {active.map(row => (
              <DownloadCard key={row.id} row={row} onRemove={remove} />
            ))}
          </ul>
        )}
      </section>

      {finished.length > 0 && (
        <section aria-labelledby="downloads-finished">
          <h2 id="downloads-finished" className="text-lg font-bold mb-1">
            Finished
          </h2>
          <p className="text-sm text-gray-400 mb-3">
            These are in the library. Clearing one only takes it off this list; the episodes stay.
          </p>
          <ul className="space-y-3">
            {finished.map(row => (
              <DownloadCard key={row.id} row={row} onRemove={remove} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

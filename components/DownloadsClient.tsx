'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
  stalled: 'Waiting for people to download from',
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

export default function DownloadsClient({ showNames }: { showNames: string[] }) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [downloads, setDownloads] = useState<DownloadRow[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async (): Promise<DownloadRow[] | null> => {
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
      const data = await api<{ results: SearchResult[] }>(`/api/downloads/search?q=${encodeURIComponent(q)}`);
      setResults(data.results);
    } catch (err) {
      setSearchError(errorMessage(err));
      setResults(null);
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

  return (
    <div className="mt-6 space-y-10">
      <datalist id="download-show-names">
        {showNames.map(name => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <section aria-labelledby="downloads-running">
        <h2 id="downloads-running" className="text-lg font-bold mb-3">
          On the server
        </h2>
        {listError && <p className="text-sm text-red-400 mb-3">{listError}</p>}
        {!downloads ? (
          !listError && <p className="text-sm text-gray-400">Loading…</p>
        ) : downloads.length === 0 ? (
          <p className="text-sm text-gray-400">Nothing is downloading. Search below to add a show.</p>
        ) : (
          <ul className="space-y-3">
            {downloads.map(row => {
              const percent = Math.floor(row.progress * 100);
              const finished = row.phase === 'finished';
              return (
                <li key={row.id} className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm">
                        {row.showName} · Season {row.season}
                      </div>
                      <div className="text-xs text-gray-400 break-words">{row.title}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(row)}
                      className="shrink-0 h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-medium"
                    >
                      {finished ? 'Clear' : 'Cancel'}
                    </button>
                  </div>
                  <div
                    className="mt-3 h-1.5 rounded-full bg-gray-800 overflow-hidden"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    aria-label={`${row.showName} season ${row.season}`}
                  >
                    <div
                      className={`h-full ${finished ? 'bg-live' : row.phase === 'error' ? 'bg-red-500' : 'bg-red-600'}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <div className="mt-2 text-xs text-gray-400">
                    {[
                      finished
                        ? 'Finished: it is in the library'
                        : row.problem
                          ? row.problem
                          : `${PHASE_TEXT[row.phase]} · ${percent}%`,
                      formatBytes(row.size),
                      row.bytesPerSecond > 0 ? `${formatBytes(row.bytesPerSecond)}/s` : null,
                      row.etaSeconds !== null ? formatEta(row.etaSeconds) : null,
                      `asked for by ${row.requestedBy}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="downloads-search">
        <h2 id="downloads-search" className="text-lg font-bold mb-3">
          Find a show
        </h2>
        <form onSubmit={search} className="flex gap-2" role="search">
          <input
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Show name, for example: space cats season 2"
            aria-label="Search for a show to download"
            className={`${INPUT} flex-1`}
          />
          <button
            type="submit"
            disabled={searching || query.trim().length < 2}
            className={`${BUTTON} bg-red-600 hover:bg-red-700 text-white`}
          >
            {searching ? 'Searching…' : 'Search'}
          </button>
        </form>
        {searching && <p className="mt-3 text-sm text-gray-400">Asking the indexers. This can take up to a minute.</p>}
        {notice && <p className="mt-3 text-sm text-live">{notice}</p>}
        {searchError && <p className="mt-3 text-sm text-red-400">{searchError}</p>}
        {results && results.length === 0 && (
          <p className="mt-3 text-sm text-gray-400">
            Nothing found. Try fewer words, or check that indexers are set up in the search service.
          </p>
        )}
        {results && results.length > 0 && (
          <ul className="mt-4 divide-y divide-gray-800 rounded-xl bg-gray-900 ring-1 ring-gray-800">
            {results.map(result => (
              <li key={result.id} className="p-3 sm:p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium break-words">{result.title}</div>
                    <div className="mt-1 text-xs text-gray-400">
                      {[
                        formatBytes(result.size),
                        `${result.seeders} seeding`,
                        result.indexer,
                        formatAge(result.publishDate),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  {picked !== result.id && (
                    <button
                      type="button"
                      onClick={() => setPicked(result.id)}
                      className="shrink-0 h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold"
                    >
                      Download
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
                      setNotice(`Started: ${result.title}`);
                      void refresh();
                      window.scrollTo({ top: 0 });
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

'use client';

import { useRef, useState } from 'react';
import { seasonError, showFolderError } from '@/lib/download-rules';
import { UPLOAD_ACCEPT, uploadFileNameError, uploadSizeError } from '@/lib/upload-rules';

type ItemState = 'waiting' | 'uploading' | 'done' | 'failed' | 'cancelled';

interface Item {
  key: string;
  file: File;
  state: ItemState;
  sent: number;
  message: string | null;
}

function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  const power = Math.min(units.length - 1, Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1024)));
  const value = bytes / 1024 ** power;
  return `${value >= 100 || power === 0 ? Math.round(value) : value.toFixed(1)} ${units[power]}`;
}

const INPUT =
  'h-11 px-3 bg-gray-800 border border-gray-700 rounded-lg text-sm text-gray-50 focus:outline-none focus:border-red-500 min-w-0';

class Refused extends Error {}

async function readError(response: Response): Promise<string> {
  try {
    return (await response.json()).error ?? `The server answered ${response.status}`;
  } catch {
    return `The server answered ${response.status}`;
  }
}

/**
 * Sends one file in chunks. A failed chunk is retried, a chunk the web server
 * finds too large is halved, and after any hiccup the browser asks the server
 * how much it has and carries on from there.
 */
async function sendFile(
  file: File,
  showName: string,
  season: number,
  signal: AbortSignal,
  onProgress: (sent: number) => void
): Promise<void> {
  const open = await fetch('/api/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ showName, season, fileName: file.name, size: file.size }),
    signal,
  });
  if (!open.ok) throw new Refused(await readError(open));
  const { id } = (await open.json()) as { id: string };
  const url = `/api/uploads/${id}`;

  try {
    let chunkSize = 4 * 1024 * 1024;
    let offset = 0;
    let failures = 0;
    while (offset < file.size) {
      let response: Response | null = null;
      try {
        response = await fetch(`${url}?offset=${offset}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file.slice(offset, offset + chunkSize),
          signal,
        });
      } catch (error) {
        if (signal.aborted) throw error;
      }
      if (response?.ok) {
        offset = ((await response.json()) as { received: number }).received;
        failures = 0;
        onProgress(offset);
        continue;
      }
      if (response?.status === 413 && chunkSize > 256 * 1024) {
        chunkSize = Math.floor(chunkSize / 2);
        continue;
      }
      if (response && [401, 403, 404].includes(response.status)) {
        throw new Refused(await readError(response));
      }
      failures += 1;
      if (failures > 6) {
        throw new Refused(response ? await readError(response) : 'The connection keeps dropping');
      }
      await new Promise(resolve => setTimeout(resolve, 1000 * failures));
      // Find out where the server is before trying again.
      const status = await fetch(url, { signal }).catch(() => null);
      if (status?.ok) {
        offset = ((await status.json()) as { received: number }).received;
        onProgress(offset);
      } else if (status?.status === 404) {
        throw new Refused(await readError(status));
      }
    }
    const finish = await fetch(url, { method: 'POST', signal });
    if (!finish.ok) throw new Refused(await readError(finish));
  } catch (error) {
    // Don't leave half a file on the server.
    void fetch(url, { method: 'DELETE' }).catch(() => {});
    throw error;
  }
}

export default function UploadClient({ showNames }: { showNames: string[] }) {
  const [showName, setShowName] = useState('');
  const [season, setSeason] = useState('1');
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const update = (key: string, change: Partial<Item>) =>
    setItems(current => current.map(item => (item.key === key ? { ...item, ...change } : item)));

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    // Copy first: clearing the picker below empties the FileList itself.
    const files = Array.from(list);
    setItems(current => {
      const known = new Set(current.map(item => item.key));
      const added: Item[] = [];
      for (const file of files) {
        const key = `${file.name}:${file.size}`;
        if (known.has(key)) continue;
        known.add(key);
        const problem = uploadFileNameError(file.name) ?? uploadSizeError(file.size);
        added.push({ key, file, state: problem ? 'failed' : 'waiting', sent: 0, message: problem });
      }
      return [...current, ...added];
    });
    if (picker.current) picker.current.value = '';
  };

  const start = async () => {
    const seasonNumber = Number(season);
    const problem = showFolderError(showName) ?? seasonError(season.trim() === '' ? NaN : seasonNumber);
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError(null);
    setRunning(true);
    const controller = new AbortController();
    abort.current = controller;
    for (const item of items) {
      if (item.state !== 'waiting' || controller.signal.aborted) continue;
      update(item.key, { state: 'uploading', message: null });
      try {
        await sendFile(item.file, showName, seasonNumber, controller.signal, sent => update(item.key, { sent }));
        update(item.key, { state: 'done', sent: item.file.size });
      } catch (error) {
        if (controller.signal.aborted) {
          update(item.key, { state: 'cancelled', message: 'Cancelled' });
        } else {
          update(item.key, {
            state: 'failed',
            message: error instanceof Refused ? error.message : 'The upload failed',
          });
        }
      }
    }
    abort.current = null;
    setRunning(false);
  };

  const waiting = items.filter(item => item.state === 'waiting').length;
  const isNew = showName !== '' && !showNames.includes(showName);

  return (
    <div className="mt-6 space-y-6">
      <datalist id="upload-show-names">
        {showNames.map(name => (
          <option key={name} value={name} />
        ))}
      </datalist>

      <div className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4 sm:p-5">
        <div className="flex flex-wrap gap-3">
          <label className="flex-1 min-w-[12rem] text-xs text-gray-400">
            Show
            <input
              value={showName}
              onChange={event => setShowName(event.target.value)}
              list="upload-show-names"
              disabled={running}
              placeholder="Pick a show or type a new name"
              className={`${INPUT} mt-1 w-full`}
            />
          </label>
          <label className="w-24 text-xs text-gray-400">
            Season
            <input
              value={season}
              onChange={event => setSeason(event.target.value)}
              inputMode="numeric"
              disabled={running}
              className={`${INPUT} mt-1 w-full`}
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-gray-400">
          {isNew ? 'A new show will be created with this name. ' : ''}
          Video files (.mkv, .mp4), subtitles with the same name as their episode (.srt, .vtt) and episode pictures
          (.jpg). Files that already exist are never replaced.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            ref={picker}
            id="upload-files"
            type="file"
            multiple
            accept={UPLOAD_ACCEPT}
            onChange={event => addFiles(event.target.files)}
            className="sr-only"
          />
          <label
            htmlFor="upload-files"
            className="inline-flex items-center h-11 px-4 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold cursor-pointer focus-within:ring-2 focus-within:ring-red-500"
          >
            Choose files
          </label>
          {running ? (
            <button
              type="button"
              onClick={() => abort.current?.abort()}
              className="inline-flex items-center h-11 px-4 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold"
            >
              Cancel
            </button>
          ) : (
            <button
              type="button"
              onClick={start}
              disabled={waiting === 0}
              className="inline-flex items-center h-11 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {waiting > 1 ? `Upload ${waiting} files` : 'Upload'}
            </button>
          )}
        </div>
        {formError && <p className="mt-3 text-sm text-red-400">{formError}</p>}
      </div>

      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map(item => {
            const percent = item.file.size > 0 ? Math.floor((item.sent / item.file.size) * 100) : 0;
            return (
              <li key={item.key} className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium break-words">{item.file.name}</div>
                    <div
                      className={`text-xs mt-0.5 ${
                        item.state === 'failed' ? 'text-red-400' : item.state === 'done' ? 'text-live' : 'text-gray-400'
                      }`}
                    >
                      {item.state === 'done'
                        ? `In the library · ${formatBytes(item.file.size)}`
                        : item.state === 'uploading'
                          ? `Uploading · ${percent}% of ${formatBytes(item.file.size)}`
                          : (item.message ?? `Ready · ${formatBytes(item.file.size)}`)}
                    </div>
                  </div>
                  {!running && item.state !== 'done' && (
                    <button
                      type="button"
                      onClick={() => setItems(current => current.filter(other => other.key !== item.key))}
                      className="shrink-0 h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-medium"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {(item.state === 'uploading' || item.state === 'done') && (
                  <div
                    className="mt-3 h-1.5 rounded-full bg-gray-800 overflow-hidden"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    aria-label={item.file.name}
                  >
                    <div
                      className={`h-full ${item.state === 'done' ? 'bg-live' : 'bg-red-600'}`}
                      style={{ width: `${item.state === 'done' ? 100 : percent}%` }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

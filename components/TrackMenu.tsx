'use client';

import { SUBTITLES_OFF, type EpisodeTracks } from '@/lib/tracks';

const SELECT_CLASS =
  'bg-gray-800 border border-gray-700 rounded-lg px-2.5 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-red-500 disabled:opacity-60 disabled:cursor-not-allowed max-w-48';

/** The audio-track and subtitle pickers under a player. */
export default function TrackMenu({
  tracks,
  audio,
  subtitle,
  onAudio,
  onSubtitle,
  disabled = false,
  idPrefix = 'tracks',
}: {
  tracks: EpisodeTracks;
  audio: number;
  subtitle: string;
  onAudio: (id: number) => void;
  onSubtitle: (id: string) => void;
  /** The room host fixed these for everyone. */
  disabled?: boolean;
  idPrefix?: string;
}) {
  const hasAudioChoice = tracks.audio.length > 1;
  const hasSubtitles = tracks.subtitles.length > 0;
  if (!hasAudioChoice && !hasSubtitles) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {hasAudioChoice && (
        <label htmlFor={`${idPrefix}-audio`} className="flex items-center gap-2 text-sm text-gray-400">
          Audio
          <select
            id={`${idPrefix}-audio`}
            value={audio}
            disabled={disabled}
            onChange={event => onAudio(Number(event.target.value))}
            className={SELECT_CLASS}
          >
            {tracks.audio.map(track => (
              <option key={track.id} value={track.id}>
                {track.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {hasSubtitles && (
        <label htmlFor={`${idPrefix}-subtitles`} className="flex items-center gap-2 text-sm text-gray-400">
          Subtitles
          <select
            id={`${idPrefix}-subtitles`}
            value={subtitle}
            disabled={disabled}
            onChange={event => onSubtitle(event.target.value)}
            className={SELECT_CLASS}
          >
            <option value={SUBTITLES_OFF}>Off</option>
            {tracks.subtitles.map(track => (
              <option key={track.id} value={track.id}>
                {track.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

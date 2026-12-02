'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { attachVideoSource, hlsProgressUrl, type VideoSource } from '@/lib/hls-client';
import { saveProgress } from '@/lib/me-client';
import { positionAt, type Playback, type PlaybackAction } from '@/lib/party-rules';

// How far from the room a player may be before it is corrected.
const SNAP_AFTER_CHANGE_S = 0.6; // right after someone played, paused or seeked
const NUDGE_FROM_S = 0.35; // small drift: catch up by playing a little faster or slower
const SNAP_DRIFT_S = 3; // large drift: jump
// A seek by this viewer only counts as "seek for everyone" beyond this.
const USER_SEEK_S = 1.5;

/**
 * The video of a watch party. It follows the room's clock (`playback`), and
 * turns what the viewer does with the controls (play, pause, seek) into
 * actions for the whole room.
 *
 * Telling the viewer's actions from our own corrections is done by comparing
 * with the room state rather than with flags: a "pause" event while the room
 * is already paused, or a "seeked" that lands where the room is, is ours.
 */
export default function PartyPlayer({
  videoPath,
  episodeKey,
  playback,
  serverNow,
  audioTrack,
  subtitleUrl,
  saveToAccount,
  onAction,
  onEnded,
}: {
  videoPath: string;
  episodeKey: string;
  playback: Playback;
  /** The server's clock, as best this browser knows it (ms). */
  serverNow: () => number;
  audioTrack: number;
  subtitleUrl: string | null;
  /** Save the position to the signed-in account (not for guests). */
  saveToAccount: boolean;
  onAction: (action: PlaybackAction, positionS: number) => void;
  onEnded: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sourceRef = useRef<VideoSource | null>(null);
  const readyRef = useRef(false);
  const playbackRef = useRef(playback);
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // When this viewer last acted: server-clock time, and this device's time.
  const localAction = useRef<{ at: number; wallTime: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [convertProgress, setConvertProgress] = useState<number | null>(null);

  // Latest props for the event handlers, which are attached once.
  const latest = useRef({ serverNow, onAction, onEnded, audioTrack });
  useEffect(() => {
    latest.current = { serverNow, onAction, onEnded, audioTrack };
  });

  /** Where the room is right now, kept inside this file's length. */
  const roomPosition = useCallback(() => {
    const video = videoRef.current;
    const expected = positionAt(playbackRef.current, latest.current.serverNow());
    if (video && Number.isFinite(video.duration) && video.duration > 0) {
      return Math.min(expected, Math.max(0, video.duration - 0.25));
    }
    return expected;
  }, []);

  /** Makes this player match the room: position, and playing or paused. */
  const followRoom = useCallback(
    (snapBeyond: number) => {
      const video = videoRef.current;
      if (!video || !readyRef.current) return;
      const room = playbackRef.current;
      const target = roomPosition();
      if (Math.abs(video.currentTime - target) > snapBeyond) {
        video.currentTime = target;
      }
      if (room.paused) {
        video.playbackRate = 1;
        if (!video.paused) video.pause();
      } else if (video.paused && !video.ended) {
        video
          .play()
          .then(() => setNeedsGesture(false))
          // Browsers refuse to start sound without a click on a fresh page.
          .catch(() => setNeedsGesture(true));
      }
    },
    [roomPosition]
  );

  // The room changed (someone played, paused, seeked): follow at once.
  useEffect(() => {
    // Except for news older than what this viewer just did: a room update
    // sent before the server heard our action would briefly undo it.
    const mine = localAction.current;
    if (mine && Date.now() - mine.wallTime < 2000 && playback.at < mine.at - 500) {
      return;
    }
    playbackRef.current = playback;
    followRoom(SNAP_AFTER_CHANGE_S);
  }, [playback, followRoom]);

  // Load the episode.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    readyRef.current = false;

    const source = attachVideoSource(video, videoPath, latest.current.audioTrack, {
      onReady: () => {
        readyRef.current = true;
        setReady(true);
        setConvertProgress(null);
        followRoom(SNAP_AFTER_CHANGE_S);
      },
      onError: message => setError(message),
    });
    sourceRef.current = source;

    // While an MKV is converted for the first time, show how far along it is.
    const progressUrl = source.isHls ? hlsProgressUrl(videoPath) : null;
    const poll = progressUrl
      ? setInterval(async () => {
          if (readyRef.current) return;
          try {
            const response = await fetch(progressUrl);
            if (!response.ok) return;
            const data = await response.json();
            if (!readyRef.current && data.status === 'transcoding') {
              setConvertProgress(data.progress);
            }
          } catch {
            // only a progress bar
          }
        }, 2000)
      : null;

    // --- The viewer's own actions become the room's ---------------------------
    const send = (action: PlaybackAction, positionS: number) => {
      // Take our own word for it at once, so the events that follow are
      // compared with the new state while the server's echo is on its way.
      const at = latest.current.serverNow();
      playbackRef.current = {
        paused: action === 'seek' ? playbackRef.current.paused : action === 'pause',
        positionS,
        at,
      };
      localAction.current = { at, wallTime: Date.now() };
      latest.current.onAction(action, positionS);
    };

    const onPlay = () => {
      if (!readyRef.current) return;
      setNeedsGesture(false);
      if (playbackRef.current.paused) {
        send('play', video.currentTime);
      } else {
        followRoom(SNAP_AFTER_CHANGE_S);
      }
    };
    const onPause = () => {
      if (!readyRef.current || playbackRef.current.paused) return;
      // Not the viewer pausing: the end of the episode, or a phone putting
      // the tab to sleep.
      const atEnd = video.ended || (Number.isFinite(video.duration) && video.currentTime >= video.duration - 0.5);
      if (atEnd || document.visibilityState !== 'visible') return;
      send('pause', video.currentTime);
    };
    const onSeeked = () => {
      if (!readyRef.current) return;
      // Dragging the bar fires a burst of these; act on where it settles.
      if (seekTimer.current) clearTimeout(seekTimer.current);
      seekTimer.current = setTimeout(() => {
        if (Math.abs(video.currentTime - roomPosition()) > USER_SEEK_S) {
          send('seek', video.currentTime);
        }
      }, 200);
    };
    const onVideoEnded = () => latest.current.onEnded();

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('ended', onVideoEnded);

    return () => {
      // Listeners first: tearing the source down must not look like a pause.
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('ended', onVideoEnded);
      if (seekTimer.current) clearTimeout(seekTimer.current);
      if (poll) clearInterval(poll);
      readyRef.current = false;
      source.destroy();
      sourceRef.current = null;
    };
  }, [videoPath, followRoom, roomPosition]);

  // Stay in step while playing: nudge the speed for small drift, jump for big.
  useEffect(() => {
    const timer = setInterval(() => {
      const video = videoRef.current;
      if (!video || !readyRef.current || playbackRef.current.paused || video.paused || video.seeking) return;
      const drift = video.currentTime - roomPosition();
      if (Math.abs(drift) > SNAP_DRIFT_S) {
        video.playbackRate = 1;
        video.currentTime = roomPosition();
      } else if (Math.abs(drift) > NUDGE_FROM_S) {
        // Further off, catch up faster (the browser keeps the pitch).
        const step = Math.abs(drift) > 1 ? 0.15 : 0.07;
        video.playbackRate = drift > 0 ? 1 - step : 1 + step;
      } else {
        video.playbackRate = 1;
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [roomPosition]);

  // Audio track (the viewer's choice, or the room's when the host fixed it).
  useEffect(() => {
    sourceRef.current?.setAudioTrack(audioTrack);
  }, [audioTrack, ready]);

  // Subtitles: one <track> at a time; show it as soon as it is in the page.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const show = () => {
      for (let i = 0; i < video.textTracks.length; i++) {
        video.textTracks[i].mode = 'showing';
      }
    };
    show();
    const timer = setTimeout(show, 300);
    return () => clearTimeout(timer);
  }, [subtitleUrl, ready]);

  // Members keep their place in the episode, as when watching alone.
  useEffect(() => {
    if (!saveToAccount) return;
    const save = (keepalive: boolean) => {
      const video = videoRef.current;
      if (video && readyRef.current && video.duration && video.currentTime > 0) {
        saveProgress(videoPath, video.currentTime, video.duration, { keepalive });
      }
    };
    const timer = setInterval(() => save(false), 15_000);
    const onHide = () => save(true);
    window.addEventListener('pagehide', onHide);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pagehide', onHide);
      save(true);
    };
  }, [saveToAccount, videoPath]);

  const joinPlayback = () => {
    setNeedsGesture(false);
    followRoom(SNAP_AFTER_CHANGE_S);
  };

  return (
    <div className="relative bg-black rounded-lg overflow-hidden">
      <style>{`
        video::cue {
          background-color: rgba(0, 0, 0, 0.8);
          color: white;
          font-size: 1.2em;
          line-height: 1.4;
        }
      `}</style>
      <video
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        className="w-full aspect-video bg-black"
        aria-label={`Watch party video: ${episodeKey.split('/').pop()}`}
      >
        {subtitleUrl && <track key={subtitleUrl} kind="subtitles" src={subtitleUrl} default />}
      </video>

      {error && (
        <div className="absolute inset-x-0 top-0 bg-red-900/90 text-red-100 px-4 py-3 text-sm text-center" role="alert">
          {error}
        </div>
      )}

      {!ready && !error && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80" role="status">
          <div className="text-center w-72 px-4">
            <svg className="animate-spin h-9 w-9 mx-auto mb-4 text-white" viewBox="0 0 24 24" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="font-semibold mb-2">
              {convertProgress !== null ? 'Getting this episode ready…' : 'Loading the episode…'}
            </p>
            {convertProgress !== null && (
              <>
                <div className="w-full bg-gray-700 rounded-full h-2 mb-2">
                  <div className="bg-red-600 h-2 rounded-full transition-all" style={{ width: `${convertProgress}%` }} />
                </div>
                <p className="text-sm text-gray-400">{convertProgress}% · the first play of an episode takes a little longer</p>
              </>
            )}
          </div>
        </div>
      )}

      {ready && needsGesture && (
        <button
          onClick={joinPlayback}
          className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-white focus:outline-none focus-visible:ring-4 focus-visible:ring-red-500"
        >
          <span className="w-20 h-20 rounded-full bg-red-600 flex items-center justify-center text-4xl pl-1 mb-4" aria-hidden="true">
            ▶
          </span>
          <span className="text-lg font-semibold">Tap to join in</span>
          <span className="text-sm text-gray-300 mt-1">The room is already playing.</span>
        </button>
      )}
    </div>
  );
}

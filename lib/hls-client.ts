// Browser: puts a video URL into a <video> element. MKV episodes play through
// HLS (the server remuxes them), other files directly. Returns a handle for
// switching audio tracks and for tearing the source down.

import Hls from 'hls.js';
import { hlsMasterUrl } from './tracks';

export interface VideoSourceHandlers {
  /** The episode can start playing (its playlist is loaded). */
  onReady: () => void;
  /** Playback can't continue; the message is fit to show. */
  onError: (message: string) => void;
}

export interface VideoSource {
  /** Whether this source plays through HLS (and may need converting first). */
  isHls: boolean;
  /** Switch to the file's Nth audio track (0 = the default one). */
  setAudioTrack: (position: number) => void;
  destroy: () => void;
}

// Safari exposes the HLS stream's audio renditions as video.audioTracks.
interface NativeAudioTrack {
  enabled: boolean;
}
type VideoWithAudioTracks = HTMLVideoElement & { audioTracks?: ArrayLike<NativeAudioTrack> };

// A playlist request stays open while the server converts the episode for the
// first time, which can take minutes: wait instead of timing out and retrying.
const PATIENT_LOAD_POLICY = {
  default: {
    maxTimeToFirstByteMs: 15 * 60 * 1000,
    maxLoadTimeMs: 15 * 60 * 1000,
    timeoutRetry: { maxNumRetry: 2, retryDelayMs: 0, maxRetryDelayMs: 0 },
    errorRetry: { maxNumRetry: 4, retryDelayMs: 1000, maxRetryDelayMs: 8000 },
  },
};

export function attachVideoSource(
  video: HTMLVideoElement,
  videoUrl: string,
  audioTrack: number,
  handlers: VideoSourceHandlers
): VideoSource {
  const masterUrl = hlsMasterUrl(videoUrl);
  let wantedAudio = audioTrack;
  let destroyed = false;
  let ready = false;
  const markReady = () => {
    if (!ready && !destroyed) {
      ready = true;
      handlers.onReady();
    }
  };

  // Plain file (MP4): the browser plays it as it is, with its default audio.
  if (!masterUrl) {
    const onMetadata = () => markReady();
    video.addEventListener('loadedmetadata', onMetadata, { once: true });
    video.src = videoUrl;
    return {
      isHls: false,
      setAudioTrack: () => {},
      destroy: () => {
        destroyed = true;
        video.removeEventListener('loadedmetadata', onMetadata);
        video.removeAttribute('src');
        video.load();
      },
    };
  }

  const nativeHls = video.canPlayType('application/vnd.apple.mpegurl') !== '';
  const nativeTracks = nativeHls && 'audioTracks' in video;

  const playNatively = (): VideoSource => {
    const applyNativeAudio = () => {
      const tracks = (video as VideoWithAudioTracks).audioTracks;
      if (!tracks || tracks.length < 2) return;
      const position = wantedAudio < tracks.length ? wantedAudio : 0;
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].enabled = i === position;
      }
    };
    const onMetadata = () => {
      applyNativeAudio();
      markReady();
    };
    const onError = () => {
      if (!ready && !destroyed) handlers.onError('This video could not be loaded.');
    };
    video.addEventListener('loadedmetadata', onMetadata, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.src = masterUrl;
    return {
      isHls: true,
      setAudioTrack: (position: number) => {
        wantedAudio = position;
        applyNativeAudio();
      },
      destroy: () => {
        destroyed = true;
        video.removeEventListener('loadedmetadata', onMetadata);
        video.removeEventListener('error', onError);
        video.removeAttribute('src');
        video.load();
      },
    };
  };

  // Safari: native HLS, and it lets us pick the audio track. Everywhere else
  // hls.js, even where the browser claims native HLS (Chrome), because only
  // hls.js can switch audio tracks there.
  if (nativeTracks || (nativeHls && !Hls.isSupported())) {
    return playNatively();
  }
  if (!Hls.isSupported()) {
    handlers.onError('Your browser does not support HLS video playback');
    return { isHls: true, setAudioTrack: () => {}, destroy: () => {} };
  }

  const hls = new Hls({
    enableWorker: true,
    lowLatencyMode: false,
    backBufferLength: 90,
    maxBufferLength: 30,
    maxMaxBufferLength: 60,
    playlistLoadPolicy: PATIENT_LOAD_POLICY,
  });

  const applyHlsAudio = () => {
    const count = hls.audioTracks.length;
    if (count < 2) return;
    const position = wantedAudio < count ? wantedAudio : 0;
    if (hls.audioTrack !== position) {
      hls.audioTrack = position;
    }
  };

  hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, applyHlsAudio);
  // The master playlist arrives at once; the episode is playable when its
  // media playlist has loaded (after any first-time conversion).
  hls.on(Hls.Events.LEVEL_LOADED, markReady);
  hls.on(Hls.Events.ERROR, (_event, data) => {
    if (!data.fatal || destroyed) return;
    switch (data.type) {
      case Hls.ErrorTypes.NETWORK_ERROR:
        hls.startLoad();
        break;
      case Hls.ErrorTypes.MEDIA_ERROR:
        hls.recoverMediaError();
        break;
      default:
        handlers.onError(`HLS Error: ${data.details}`);
        hls.destroy();
        break;
    }
  });
  hls.loadSource(masterUrl);
  hls.attachMedia(video);

  return {
    isHls: true,
    setAudioTrack: (position: number) => {
      wantedAudio = position;
      applyHlsAudio();
    },
    destroy: () => {
      destroyed = true;
      hls.destroy();
    },
  };
}

/** `/api/media/...mkv` → the URL that reports first-time conversion progress. */
export function hlsProgressUrl(videoUrl: string): string | null {
  const path = videoUrl.split('?')[0];
  if (!/\.mkv$/i.test(path)) return null;
  return path.replace('/api/media/', '/api/hls/') + '/progress';
}

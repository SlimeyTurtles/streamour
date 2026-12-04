'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useRef, useEffect, useState } from 'react';
import { fetchProgress, fetchSettings, saveProgress as saveProgressRemote, saveSettings } from '@/lib/me-client';
import { episodeKeyFromVideoPath, toShowId } from '@/lib/episode-key';
import { attachVideoSource, type VideoSource } from '@/lib/hls-client';
import { SUBTITLES_OFF, validAudio, validSubtitle } from '@/lib/tracks';
import { useEpisodeTracks } from '@/lib/use-episode-tracks';
import TrackMenu from '@/components/TrackMenu';
import Link from 'next/link';
import Discussion from '@/components/Discussion';
import { ArrowLeftIcon, ChevronRightIcon, CommentIcon, PartyIcon, PlayIcon } from '@/components/icons';
import { useShowSocial } from '@/lib/use-show-social';
import { imageUrl } from '@/lib/images';

// TypeScript interfaces for show data
interface Episode {
  name: string;
  path: string;
  subtitles?: string;
}

interface Season {
  name: string;
  episodes: Episode[];
}

interface Show {
  id: string;
  name: string;
  thumbnail: string | null;
  seasons: Season[];
}

interface ParsedVideoInfo {
  showName: string;
  seasonName: string;
  episodeName: string;
}

interface NextEpisodeInfo {
  episode: Episode;
  seasonName: string;
  showName: string;
  isNextSeason: boolean;
}

function WatchPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const sourceRef = useRef<VideoSource | null>(null);
  const originalCueTimes = useRef<Map<VTTCue, { start: number; end: number }>>(new Map());
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [showData, setShowData] = useState<Show | null>(null);
  const [currentSeasonIndex, setCurrentSeasonIndex] = useState<number>(-1);
  const [currentEpisodeIndex, setCurrentEpisodeIndex] = useState<number>(-1);
  const [loading, setLoading] = useState(true);
  const [progressRestored, setProgressRestored] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [subtitlePosition, setSubtitlePosition] = useState<'top' | 'middle' | 'bottom'>('bottom');
  const [subtitleSync, setSubtitleSync] = useState<number>(0); // Sync offset in seconds
  const [showSubtitleSettings, setShowSubtitleSettings] = useState(false);
  const [hlsLoading, setHlsLoading] = useState(false);
  const [transcodeProgress, setTranscodeProgress] = useState<number | null>(null);
  const progressPollRef = useRef<NodeJS.Timeout | null>(null);
  // Watch state lives on the server (lib/me-client.ts). These refs carry it
  // between the effects below without re-running them.
  const savedProgressRef = useRef<{ videoUrl: string; position: Promise<number | null> } | null>(null);
  const progressReadyRef = useRef(false); // don't save until the saved position was applied
  const lastProgressSaveRef = useRef(0);
  const savedVolumeRef = useRef<number | null>(null);
  const settingsLoadedRef = useRef(false);

  const videoUrl = searchParams.get('video');
  const subtitlesUrlParam = searchParams.get('subtitles');
  const title = searchParams.get('title') || 'Unknown';

  // Audio tracks and subtitles of this episode, and which ones to use: what
  // was picked in this session, else the language remembered in the account,
  // else the defaults (first audio track; subtitle file, then English).
  const { tracks, loaded: tracksLoaded } = useEpisodeTracks(videoUrl);
  const [audioChoice, setAudioChoice] = useState<number | null>(null);
  const [subtitleChoice, setSubtitleChoice] = useState<string | null>(null);
  const [preferredLanguages, setPreferredLanguages] = useState<{ audio?: string; subtitle?: string }>({});
  const [startingParty, setStartingParty] = useState(false);
  // Hidden for accounts that may not start watch parties.
  const [canParty, setCanParty] = useState(false);
  const [viewer, setViewer] = useState<{ displayName: string; avatarUrl: string | null } | null>(null);
  // Ratings and comments for this episode, shown under the video.
  const socialKey = videoUrl ? episodeKeyFromVideoPath(videoUrl) : null;
  const { social, rate, setCommentCount } = useShowSocial(socialKey ? socialKey.split('/')[0] : null);

  const audioTrack = validAudio(
    tracks.audio,
    audioChoice ?? tracks.audio.find(t => t.language === preferredLanguages.audio)?.id
  );
  const subtitleId = validSubtitle(
    tracks.subtitles,
    subtitleChoice ??
      (preferredLanguages.subtitle === SUBTITLES_OFF
        ? SUBTITLES_OFF
        : tracks.subtitles.find(t => t.language === preferredLanguages.subtitle)?.id)
  );
  // Until the track list is in, load no subtitles (so they don't load twice).
  // If the list comes back empty, fall back to what the link asked for, or to
  // the server's own pick for MKV files.
  const subtitlesUrl = !tracksLoaded
    ? null
    : tracks.subtitles.length > 0
      ? subtitleId === SUBTITLES_OFF
        ? null
        : tracks.subtitles.find(t => t.id === subtitleId)?.url ?? null
      : subtitlesUrlParam || (videoUrl?.includes('.mkv') ? `${videoUrl}?subtitle=auto` : null);

  const chooseAudio = (id: number) => {
    setAudioChoice(id);
    const language = tracks.audio.find(t => t.id === id)?.language;
    if (language) saveSettings({ audioLanguage: language });
  };

  const chooseSubtitle = (id: string) => {
    setSubtitleChoice(id);
    const language = id === SUBTITLES_OFF ? SUBTITLES_OFF : tracks.subtitles.find(t => t.id === id)?.language;
    if (language) saveSettings({ subtitleLanguage: language });
  };

  // Start a watch party on this episode and go to its room.
  const startParty = async () => {
    const episodeKey = videoUrl ? episodeKeyFromVideoPath(videoUrl) : null;
    if (!episodeKey || startingParty) return;
    setStartingParty(true);
    try {
      const response = await fetch('/api/party', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodeKey }),
      });
      const data = await response.json();
      if (response.ok && data.id) {
        router.push(`/party/${data.id}`);
        return;
      }
      setVideoError(data.error || 'Could not start a watch party');
    } catch {
      setVideoError('Could not start a watch party');
    }
    setStartingParty(false);
  };

  // Get progress URL for transcoding status
  const getProgressUrl = (url: string): string | null => {
    if (!url.includes('.mkv')) return null;
    return url.replace('/api/media/', '/api/hls/') + '/progress';
  };

  // Poll for transcoding progress
  const startProgressPolling = (url: string) => {
    const progressUrl = getProgressUrl(url);
    if (!progressUrl) return;

    // Clear any existing poll
    if (progressPollRef.current) {
      clearInterval(progressPollRef.current);
    }

    const poll = async () => {
      try {
        const res = await fetch(progressUrl);
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'ready') {
            setTranscodeProgress(100);
            if (progressPollRef.current) {
              clearInterval(progressPollRef.current);
              progressPollRef.current = null;
            }
          } else if (data.status === 'transcoding') {
            setTranscodeProgress(data.progress);
          } else {
            setTranscodeProgress(0);
          }
        }
      } catch (e) {
        console.error('Progress poll error:', e);
      }
    };

    // Poll immediately, then every 2 seconds
    poll();
    progressPollRef.current = setInterval(poll, 2000);
  };

  const stopProgressPolling = () => {
    if (progressPollRef.current) {
      clearInterval(progressPollRef.current);
      progressPollRef.current = null;
    }
    setTranscodeProgress(null);
  };

  // Load the episode: MKV through HLS (lib/hls-client.ts), other files directly.
  const audioTrackRef = useRef(audioTrack);
  useEffect(() => {
    audioTrackRef.current = audioTrack;
  });
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;

    stopProgressPolling();
    setVideoError(null);

    const source = attachVideoSource(video, videoUrl, audioTrackRef.current, {
      onReady: () => {
        setHlsLoading(false);
        stopProgressPolling();
        setVideoError(null);
      },
      onError: message => {
        setHlsLoading(false);
        stopProgressPolling();
        setVideoError(message);
      },
    });
    sourceRef.current = source;

    // MKV files may need converting the first time: show how far along it is.
    if (source.isHls) {
      setHlsLoading(true);
      startProgressPolling(videoUrl);
    }

    return () => {
      stopProgressPolling();
      source.destroy();
      sourceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the polling helpers are stable in effect
  }, [videoUrl]);

  // Switch audio track (sub or dub) without reloading the episode.
  useEffect(() => {
    sourceRef.current?.setAudioTrack(audioTrack);
  }, [audioTrack]);

  // Show the chosen subtitles as soon as their <track> is in the page.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !subtitlesUrl) return;
    const timer = setTimeout(() => {
      if (video.textTracks.length > 0) {
        video.textTracks[0].mode = 'showing';
        setCaptionsEnabled(true);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [subtitlesUrl]);

  // Detect mobile device
  useEffect(() => {
    const checkMobile = () => {
      const mobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
        (window.innerWidth <= 768);
      setIsMobile(mobile);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Helper function to get video MIME type from URL
  // MKV files are remuxed to MP4 on the server, so always return video/mp4
  const getVideoMimeType = (url: string): string => {
    return 'video/mp4';
  };

  // Load the user's player settings (volume, subtitle position and sync)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/me')
      .then(response => (response.ok ? response.json() : null))
      .then(data => {
        if (cancelled || !data?.user) return;
        if (data.user.permissions?.createParties) setCanParty(true);
        setViewer({ displayName: data.user.displayName, avatarUrl: data.user.avatarUrl ?? null });
      })
      .catch(() => {});
    fetchSettings().then(settings => {
      if (cancelled) return;
      if (settings.subtitlePosition) {
        setSubtitlePosition(settings.subtitlePosition);
      }
      if (typeof settings.subtitleSync === 'number') {
        setSubtitleSync(settings.subtitleSync);
      }
      setPreferredLanguages({ audio: settings.audioLanguage, subtitle: settings.subtitleLanguage });
      if (typeof settings.volume === 'number') {
        savedVolumeRef.current = settings.volume;
        if (videoRef.current) {
          videoRef.current.volume = settings.volume;
        }
      }
      settingsLoadedRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Save subtitle settings
  const saveSubtitlePosition = (position: 'top' | 'middle' | 'bottom') => {
    setSubtitlePosition(position);
    saveSettings({ subtitlePosition: position });
  };

  const saveSubtitleSync = (sync: number) => {
    // Keyboard nudges are 0.1s steps; don't store floating-point dust.
    const rounded = Math.round(sync * 10) / 10;
    setSubtitleSync(rounded);
    saveSettings({ subtitleSync: rounded });
  };

  // Apply subtitle sync offset to cues
  useEffect(() => {
    const video = videoRef.current;
    if (!video || video.textTracks.length === 0) return;

    const track = video.textTracks[0];
    if (!track.cues) return;

    const cues = track.cues;
    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i] as VTTCue;

      // Store original times if not already stored
      if (!originalCueTimes.current.has(cue)) {
        originalCueTimes.current.set(cue, {
          start: cue.startTime,
          end: cue.endTime,
        });
      }

      // Apply sync offset
      const original = originalCueTimes.current.get(cue)!;
      cue.startTime = Math.max(0, original.start + subtitleSync);
      cue.endTime = Math.max(0, original.end + subtitleSync);
    }
  }, [subtitleSync]);

  // Ask the server where the user left off as soon as the video is known, so
  // the answer is usually there by the time the metadata has loaded.
  useEffect(() => {
    if (!videoUrl) return;
    progressReadyRef.current = false;
    lastProgressSaveRef.current = 0;
    savedProgressRef.current = { videoUrl, position: fetchProgress(videoUrl) };
  }, [videoUrl]);

  // Save the position to the user's account. The server also updates the
  // continue-watching row, and clears both once the episode is 95% watched.
  const saveProgress = (
    videoPath: string,
    currentTime: number,
    duration: number,
    { force = false, keepalive = false } = {}
  ) => {
    if (!progressReadyRef.current) return;
    const now = Date.now();
    if (!force && now - lastProgressSaveRef.current < 10_000) return;
    lastProgressSaveRef.current = now;
    saveProgressRemote(videoPath, currentTime, duration, { keepalive });
  };

  // Helper function to parse video URL
  const parseVideoUrl = (url: string): ParsedVideoInfo | null => {
    try {
      // URL format: /api/media/Solar%20Opposites/Season%203/01%20-%20The%20...mkv
      const parts = url.split('/');
      if (parts.length < 5) return null;

      const showName = decodeURIComponent(parts[3]);
      const seasonName = decodeURIComponent(parts[4]);
      const episodeFileName = decodeURIComponent(parts[5]);
      const episodeName = episodeFileName.replace(/\.mkv$/i, '');

      return { showName, seasonName, episodeName };
    } catch (error) {
      console.error('Error parsing video URL:', error);
      return null;
    }
  };

  // Helper function to convert video path to thumbnail path
  const getThumbnailUrl = (videoPath: string): string => {
    return videoPath.replace(/\.(mkv|mp4)$/i, '.jpg');
  };

  // Get next episode information
  const getNextEpisode = (): NextEpisodeInfo | null => {
    if (!showData || currentSeasonIndex === -1 || currentEpisodeIndex === -1) {
      return null;
    }

    const currentSeason = showData.seasons[currentSeasonIndex];

    // Check if there's a next episode in the current season
    if (currentEpisodeIndex < currentSeason.episodes.length - 1) {
      return {
        episode: currentSeason.episodes[currentEpisodeIndex + 1],
        seasonName: currentSeason.name,
        showName: showData.name,
        isNextSeason: false,
      };
    }

    // Check if there's a next season
    if (currentSeasonIndex < showData.seasons.length - 1) {
      const nextSeason = showData.seasons[currentSeasonIndex + 1];
      if (nextSeason.episodes.length > 0) {
        return {
          episode: nextSeason.episodes[0],
          seasonName: nextSeason.name,
          showName: showData.name,
          isNextSeason: true,
        };
      }
    }

    // No next episode
    return null;
  };

  // Fetch show data and determine current position
  useEffect(() => {
    const fetchShowData = async () => {
      if (!videoUrl) {
        setLoading(false);
        return;
      }

      try {
        const parsedInfo = parseVideoUrl(videoUrl);
        if (!parsedInfo) {
          setLoading(false);
          return;
        }

        const showId = toShowId(parsedInfo.showName);

        // Fetch all shows
        const response = await fetch('/api/shows');
        if (response.status === 401) {
          // Session expired or revoked; sign in again.
          window.location.href = '/login';
          return;
        }
        if (!response.ok) throw new Error('Failed to fetch shows');

        const shows: Show[] = await response.json();
        const show = shows.find((s) => s.id === showId);

        if (!show) {
          setLoading(false);
          return;
        }

        setShowData(show);

        // Find current season and episode indices
        const seasonIndex = show.seasons.findIndex(
          (s) => s.name === parsedInfo.seasonName
        );

        if (seasonIndex !== -1) {
          setCurrentSeasonIndex(seasonIndex);

          const episodeIndex = show.seasons[seasonIndex].episodes.findIndex(
            (e) => e.path === videoUrl
          );

          if (episodeIndex !== -1) {
            setCurrentEpisodeIndex(episodeIndex);
          }
        }
      } catch (error) {
        console.error('Error fetching show data:', error);
      } finally {
        setLoading(false);
      }
    };

    setProgressRestored(false);
    fetchShowData();
  }, [videoUrl]);

  // Restore video progress and setup event listeners
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;

    const handleKeyPress = (e: KeyboardEvent) => {
      // Make sure we have a valid video reference
      const currentVideo = videoRef.current;
      if (!currentVideo) return;

      // Prevent default behavior for all our shortcuts
      if (['Space', 'KeyM', 'KeyF', 'KeyC', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Comma', 'Period'].includes(e.code)) {
        e.preventDefault();
      }

      switch (e.code) {
        case 'Space':
          if (currentVideo.paused) {
            currentVideo.play();
          } else {
            currentVideo.pause();
          }
          break;
        case 'KeyM':
          currentVideo.muted = !currentVideo.muted;
          break;
        case 'KeyF':
          if (!document.fullscreenElement) {
            currentVideo.requestFullscreen();
          } else {
            document.exitFullscreen();
          }
          break;
        case 'KeyC':
          // Toggle captions
          if (currentVideo.textTracks.length > 0) {
            const track = currentVideo.textTracks[0];
            const newMode = track.mode === 'showing' ? 'hidden' : 'showing';
            track.mode = newMode;
            setCaptionsEnabled(newMode === 'showing');
          }
          break;
        case 'ArrowLeft':
          currentVideo.currentTime = Math.max(0, currentVideo.currentTime - 5);
          break;
        case 'ArrowRight':
          currentVideo.currentTime = Math.min(currentVideo.duration, currentVideo.currentTime + 5);
          break;
        case 'ArrowUp':
          currentVideo.volume = Math.min(1, currentVideo.volume + 0.1);
          break;
        case 'ArrowDown':
          currentVideo.volume = Math.max(0, currentVideo.volume - 0.1);
          break;
        case 'Comma':
          // Subtitle sync: earlier (subtitles appear sooner)
          saveSubtitleSync(Math.max(-10, subtitleSync - 0.1));
          break;
        case 'Period':
          // Subtitle sync: later (subtitles appear later)
          saveSubtitleSync(Math.min(10, subtitleSync + 0.1));
          break;
      }
    };

    const handleLoadedMetadata = () => {
      // Enable captions by default when loaded
      const trackElement = video.querySelector('track');
      if (trackElement) {
        trackElement.addEventListener('load', () => {
          if (video.textTracks.length > 0) {
            const track = video.textTracks[0];
            track.mode = 'showing';
            setCaptionsEnabled(true);
          }
        });
      }

      // Restore saved volume (if the settings arrived first; otherwise the
      // settings effect applies it when they do)
      if (savedVolumeRef.current !== null) {
        video.volume = savedVolumeRef.current;
      }

      // Restore saved progress
      const saved = savedProgressRef.current;
      if (!videoUrl || saved?.videoUrl !== videoUrl) {
        progressReadyRef.current = true;
        return;
      }
      saved.position.then(savedTime => {
        // Ignore the answer if the player has moved on to another episode.
        if (savedProgressRef.current !== saved) return;
        if (!progressRestored && savedTime && savedTime > 0) {
          video.currentTime = savedTime;
          console.log(`Restored video progress: ${savedTime}s`);
        }
        setProgressRestored(true);
        progressReadyRef.current = true;
      });
    };

    const handleTimeUpdate = () => {
      // Save progress every few seconds (throttled in saveProgress)
      if (video.duration && videoUrl) {
        saveProgress(videoUrl, video.currentTime, video.duration);
      }
    };

    // Save right away when playback stops or the page goes away, so the last
    // few seconds aren't lost to the throttle.
    const saveNow = (keepalive: boolean) => {
      if (video.duration && videoUrl) {
        saveProgress(videoUrl, video.currentTime, video.duration, { force: true, keepalive });
      }
    };
    const handlePause = () => saveNow(false);
    const handlePageHide = () => saveNow(true);

    const handleEnded = () => {
      // Finished: the server clears the progress and the continue-watching entry
      if (videoUrl && video.duration) {
        saveProgress(videoUrl, video.duration, video.duration, { force: true });
      }

      // Autoplay next episode
      const nextEp = getNextEpisode();
      if (nextEp) {
        const params = new URLSearchParams({
          video: nextEp.episode.path,
          title: `${nextEp.showName} - ${nextEp.seasonName} - ${nextEp.episode.name}`,
          ...(nextEp.episode.subtitles ? { subtitles: nextEp.episode.subtitles } : {}),
        });
        router.push(`/watch?${params.toString()}`);
      }
    };

    const handleVolumeChange = () => {
      // Save volume whenever the user changes it (not while the saved value
      // is still on its way from the server)
      if (settingsLoadedRef.current && video.volume !== savedVolumeRef.current) {
        savedVolumeRef.current = video.volume;
        saveSettings({ volume: video.volume });
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('ended', handleEnded);
    video.addEventListener('volumechange', handleVolumeChange);
    video.addEventListener('pause', handlePause);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.removeEventListener('keydown', handleKeyPress);
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('ended', handleEnded);
      video.removeEventListener('volumechange', handleVolumeChange);
      video.removeEventListener('pause', handlePause);
      window.removeEventListener('pagehide', handlePageHide);
      // Leaving the player inside the app (back button, next episode) is not
      // a pagehide, so save here too.
      saveNow(true);
    };
  }, [videoUrl, progressRestored, showData, currentSeasonIndex, currentEpisodeIndex, router, subtitleSync]);

  if (!videoUrl) {
    return (
      <div className="min-h-screen bg-canvas text-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl mb-4">No video specified</h1>
          <button
            onClick={() => router.push('/')}
            className="bg-red-600 hover:bg-red-700 px-6 py-3 rounded-lg transition-colors"
          >
            Go Back Home
          </button>
        </div>
      </div>
    );
  }

  // Get show ID for back button
  const getShowId = (): string | null => {
    if (!videoUrl) return null;
    const parsedInfo = parseVideoUrl(videoUrl);
    return parsedInfo ? toShowId(parsedInfo.showName) : null;
  };

  // Build next episode URL
  const handleNextEpisode = () => {
    const nextEp = getNextEpisode();
    if (!nextEp) return;

    const params = new URLSearchParams({
      video: nextEp.episode.path,
      title: `${nextEp.showName} - ${nextEp.seasonName} - ${nextEp.episode.name}`,
      ...(nextEp.episode.subtitles ? { subtitles: nextEp.episode.subtitles } : {}),
    });
    router.push(`/watch?${params.toString()}`);
  };

  const nextEpisodeInfo = getNextEpisode();
  const showId = getShowId();

  const info = parseVideoUrl(videoUrl);
  const hasSubtitles = Boolean(subtitlesUrl);
  const episodeTitle = info ? info.episodeName.replace(/\.(mp4|mkv)$/i, '') : decodeURIComponent(title);
  const episodeRating = socialKey ? social.ratings[socialKey] : undefined;
  const episodeComments = socialKey ? (social.commentCounts[socialKey] ?? 0) : 0;
  const season = showData && currentSeasonIndex >= 0 ? showData.seasons[currentSeasonIndex] : null;
  const episodeHref = (episode: Episode) =>
    `/watch?${new URLSearchParams({
      video: episode.path,
      title: `${showData?.name ?? ''} - ${season?.name ?? ''} - ${episode.name}`,
      ...(episode.subtitles ? { subtitles: episode.subtitles } : {}),
    }).toString()}`;
  const CONTROL =
    'h-9 px-3 inline-flex items-center gap-2 rounded-lg text-sm font-medium transition-colors';

  return (
    <div className="min-h-screen bg-canvas text-gray-50">
      <header className="h-14 px-3 sm:px-6 flex items-center gap-3 border-b border-gray-800">
        <button
          onClick={() => router.push(showId ? `/show/${showId}` : '/')}
          aria-label={showId ? 'Back to the show' : 'Back to home'}
          className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-lg text-gray-300 hover:text-white hover:bg-gray-800"
        >
          <ArrowLeftIcon />
        </button>
        <Link href="/" className="text-xl font-extrabold tracking-tight text-red-500">
          Streamour
        </Link>
      </header>

      <main className="mx-auto max-w-[100rem] sm:px-6 lg:px-8 sm:py-6 xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-8">
        <div className="min-w-0">
        <div className="relative bg-black sm:rounded-xl overflow-hidden">
          {/* Subtitle styles */}
          <style>{`
            video::cue {
              background-color: rgba(0, 0, 0, 0.8);
              color: white;
              font-size: 1.2em;
              line-height: 1.4;
            }
          `}</style>

          {videoError && (
            <div className="bg-red-950 text-red-200 px-4 py-3 text-center text-sm" role="alert">
              <p className="font-semibold">Video playback error</p>
              <p className="mt-1">{videoError}</p>
            </div>
          )}

              <video
                ref={videoRef}
                controls
                className="w-full aspect-video"
              preload="metadata"
              playsInline
              {...(subtitlesUrl ? { crossOrigin: "anonymous" } : {})}
              key={videoUrl}
              onError={(e) => {
                const video = e.currentTarget;
                const error = video.error;

                // Log full error details
                console.error('=== VIDEO PLAYBACK ERROR ===');
                console.error('Video URL:', videoUrl);
                console.error('Error object:', error);
                console.error('Error code:', error?.code);
                console.error('Error message:', error?.message);
                console.error('Network state:', video.networkState);
                console.error('Ready state:', video.readyState);
                console.error('Current src:', video.currentSrc);
                console.error('User Agent:', navigator.userAgent);
                console.error('============================');

                // Ignore if no actual error (can happen during navigation)
                if (!error) {
                  setVideoError('Unknown error occurred. Check browser console for details.');
                  return;
                }

                let errorMessage = 'Failed to load video.';
                const errorCodeNames: Record<number, string> = {
                  1: 'MEDIA_ERR_ABORTED',
                  2: 'MEDIA_ERR_NETWORK',
                  3: 'MEDIA_ERR_DECODE',
                  4: 'MEDIA_ERR_SRC_NOT_SUPPORTED',
                };

                switch (error.code) {
                  case MediaError.MEDIA_ERR_ABORTED:
                    errorMessage = 'Video loading was aborted. This may be a server or connection issue.';
                    break;
                  case MediaError.MEDIA_ERR_NETWORK:
                    errorMessage = 'Network error while loading video. Check your connection and server.';
                    break;
                  case MediaError.MEDIA_ERR_DECODE:
                    errorMessage = 'Cannot decode video. The codec may not be supported (try H.264/AAC).';
                    break;
                  case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
                    errorMessage = 'Video source not supported. Check server response and video format.';
                    break;
                }

                const codeName = errorCodeNames[error.code] || 'UNKNOWN';
                errorMessage += ` [${codeName}]`;
                if (error.message) {
                  errorMessage += ` - ${error.message}`;
                }

                setVideoError(errorMessage);
              }}
              onLoadStart={() => setVideoError(null)}
            >
              {/* Only use source element for non-MKV files; HLS sets src directly */}
              {videoUrl && !videoUrl.includes('.mkv') && (
                <source key={videoUrl} src={videoUrl} type={getVideoMimeType(videoUrl)} />
              )}
              {subtitlesUrl && subtitlesUrl !== '' && (
                <track
                  key={subtitlesUrl}
                  kind="subtitles"
                  src={subtitlesUrl}
                  srcLang="en"
                  label="English"
                />
              )}
              Your browser does not support the video tag.
              </video>

          {/* First-time conversion progress */}
          {hlsLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/85" role="status">
              <div className="text-center w-72 px-4">
                <svg className="animate-spin h-9 w-9 mx-auto mb-4" viewBox="0 0 24 24" aria-hidden="true">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <p className="font-semibold mb-2">
                  {transcodeProgress !== null && transcodeProgress < 100 ? 'Getting this episode ready…' : 'Loading…'}
                </p>
                {transcodeProgress !== null && transcodeProgress < 100 && (
                  <>
                    <div className="w-full bg-gray-700 rounded-full h-2 mb-2">
                      <div className="bg-red-500 h-2 rounded-full transition-all" style={{ width: `${transcodeProgress}%` }} />
                    </div>
                    <p className="text-sm text-gray-400">
                      {transcodeProgress}% · the first play of an episode takes longer
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-0">
          <h1 className="text-xl sm:text-2xl font-bold mt-4 leading-snug">{episodeTitle}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 mt-2">
            <p className="text-sm text-gray-400 mr-auto">
              {info && showId ? (
                <Link href={`/show/${showId}`} className="font-semibold text-gray-100 hover:text-red-300">
                  {info.showName}
                </Link>
              ) : null}
              {info ? ` · ${info.seasonName}` : ''}
              {episodeRating?.average != null ? (
                <span className="text-rec font-semibold"> · ★ {episodeRating.average.toFixed(1)}</span>
              ) : null}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a href="#discussion" className={`${CONTROL} bg-gray-800 hover:bg-gray-700 text-gray-50`}>
                <CommentIcon width={18} height={18} />
                {episodeComments > 0 ? `${episodeComments} comment${episodeComments === 1 ? '' : 's'}` : 'Rate & comment'}
              </a>
              {canParty && (
                <button
                  onClick={startParty}
                  disabled={startingParty}
                  title="Watch this episode together: open a watch party"
                  className={`${CONTROL} bg-gray-800 hover:bg-gray-700 text-gray-50 disabled:opacity-60`}
                >
                  <PartyIcon width={18} height={18} />
                  {startingParty ? 'Opening room…' : 'Watch together'}
                </button>
              )}
              {nextEpisodeInfo && (
                <button onClick={handleNextEpisode} className={`${CONTROL} bg-gray-100 hover:bg-white text-gray-950`}>
                  Next episode <ChevronRightIcon width={16} height={16} />
                </button>
              )}
            </div>
          </div>

          {/* Audio, subtitles and their settings */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4">
            <TrackMenu
              idPrefix="watch"
              tracks={tracks}
              audio={audioTrack}
              subtitle={subtitleId}
              onAudio={chooseAudio}
              onSubtitle={chooseSubtitle}
            />
            {hasSubtitles && (
              <div className="flex items-center gap-2 ml-auto">
                <button
                  onClick={() => {
                    const video = videoRef.current;
                    if (video && video.textTracks.length > 0) {
                      const track = video.textTracks[0];
                      const showing = track.mode === 'showing';
                      track.mode = showing ? 'hidden' : 'showing';
                      setCaptionsEnabled(!showing);
                    }
                  }}
                  aria-pressed={captionsEnabled}
                  title="Toggle captions (C)"
                  className={`${CONTROL} ${captionsEnabled ? 'bg-gray-100 text-gray-950' : 'bg-gray-800 hover:bg-gray-700 text-gray-200'}`}
                >
                  CC {captionsEnabled ? 'on' : 'off'}
                </button>
                <button
                  onClick={() => setShowSubtitleSettings(!showSubtitleSettings)}
                  aria-expanded={showSubtitleSettings}
                  className={`${CONTROL} ${showSubtitleSettings ? 'bg-gray-700 text-white' : 'bg-gray-800 hover:bg-gray-700 text-gray-200'}`}
                >
                  Subtitle timing
                </button>
              </div>
            )}
          </div>

          {showSubtitleSettings && hasSubtitles && (
            <div className="mt-3 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="text-xs text-gray-400 mb-2">Position</p>
                <div className="flex gap-1">
                  {(['top', 'middle', 'bottom'] as const).map((pos) => (
                    <button
                      key={pos}
                      onClick={() => saveSubtitlePosition(pos)}
                      aria-pressed={subtitlePosition === pos}
                      className={`flex-1 h-9 text-sm rounded-lg capitalize ${
                        subtitlePosition === pos ? 'bg-gray-100 text-gray-950 font-semibold' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs text-gray-400 mb-2">
                  Timing:{' '}
                  <span className="text-white font-mono">
                    {subtitleSync >= 0 ? '+' : ''}
                    {subtitleSync.toFixed(1)}s
                  </span>{' '}
                  {subtitleSync > 0 ? '(later)' : subtitleSync < 0 ? '(earlier)' : ''}
                </p>
                <div className="flex gap-1">
                  <button onClick={() => saveSubtitleSync(Math.max(-10, subtitleSync - 0.5))} className="flex-1 h-9 text-sm rounded-lg bg-gray-800 hover:bg-gray-700">
                    Earlier
                  </button>
                  <button onClick={() => saveSubtitleSync(0)} className="flex-1 h-9 text-sm rounded-lg bg-gray-800 hover:bg-gray-700">
                    Reset
                  </button>
                  <button onClick={() => saveSubtitleSync(Math.min(10, subtitleSync + 0.5))} className="flex-1 h-9 text-sm rounded-lg bg-gray-800 hover:bg-gray-700">
                    Later
                  </button>
                </div>
              </div>
            </div>
          )}

          {socialKey && (
            <section id="discussion" aria-labelledby="discussion-heading" className="mt-8 scroll-mt-4">
              <h2 id="discussion-heading" className="text-lg font-bold mb-4">
                Ratings &amp; comments on this episode
              </h2>
              <Discussion
                key={socialKey}
                targetKey={socialKey}
                rating={episodeRating}
                onRate={score => rate(socialKey, score)}
                onCommentCount={count => setCommentCount(socialKey, count)}
                viewer={viewer}
              />
            </section>
          )}

          {/* Keyboard shortcuts: desktop only, tucked away */}
          {!isMobile && (
            <details className="mt-6 mb-8 text-sm text-gray-400">
              <summary className="cursor-pointer hover:text-gray-200 w-fit">Keyboard shortcuts</summary>
              <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1.5 max-w-2xl">
                {[
                  ['Space', 'Play or pause'],
                  ['F', 'Fullscreen'],
                  ['M', 'Mute'],
                  ['← / →', 'Back or forward 5s'],
                  ['↑ / ↓', 'Volume'],
                  ['C', 'Captions'],
                  [',', 'Subtitles earlier'],
                  ['.', 'Subtitles later'],
                ].map(([key, what]) => (
                  <div key={key} className="flex items-center gap-2">
                    <dt>
                      <kbd className="bg-gray-800 text-gray-200 px-1.5 py-0.5 rounded text-xs font-mono">{key}</kbd>
                    </dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </div>
        </div>

        {season && (
          <aside aria-label="Episodes" className="px-4 sm:px-0 mt-8 xl:mt-0 pb-10">
            <h2 className="text-lg font-bold">{season.name}</h2>
            <p className="text-sm text-gray-400 mb-3">
              {season.episodes.length} episode{season.episodes.length === 1 ? '' : 's'}
            </p>
            <ol className="space-y-1">
              {season.episodes.map((episode, index) => {
                const playing = index === currentEpisodeIndex;
                const upNext = index === currentEpisodeIndex + 1;
                return (
                  <li key={episode.path}>
                    <Link
                      href={episodeHref(episode)}
                      prefetch={false}
                      aria-current={playing ? 'true' : undefined}
                      className={`group flex items-center gap-3 p-2 -mx-2 rounded-xl ${playing ? 'bg-gray-900 ring-1 ring-gray-800' : 'hover:bg-gray-900'}`}
                    >
                      <span className="relative block w-36 shrink-0 aspect-video rounded-lg overflow-hidden bg-gray-800">
                        {/* eslint-disable-next-line @next/next/no-img-element -- resized by our own /api/img */}
                        <img
                          src={imageUrl(getThumbnailUrl(episode.path), 320)}
                          alt=""
                          width={320}
                          height={180}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 w-full h-full object-cover"
                          onError={event => {
                            event.currentTarget.style.visibility = 'hidden';
                          }}
                        />
                        {playing && (
                          <span className="absolute inset-0 bg-canvas/60 flex items-center justify-center">
                            <PlayIcon width={20} height={20} />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0">
                        {(playing || upNext) && (
                          <span className={`block text-[11px] font-bold uppercase tracking-wider ${playing ? 'text-gray-400' : 'text-red-400'}`}>
                            {playing ? 'Now playing' : 'Up next'}
                          </span>
                        )}
                        <span className="block text-sm font-semibold leading-snug line-clamp-2 group-hover:text-red-300">
                          {episode.name}
                        </span>
                        <span className="block text-xs text-gray-400 mt-0.5">Episode {index + 1}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
            {nextEpisodeInfo?.isNextSeason && (
              <button
                onClick={handleNextEpisode}
                className="mt-4 w-full h-10 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold"
              >
                Continue to {nextEpisodeInfo.seasonName}
              </button>
            )}
          </aside>
        )}
      </main>
    </div>
  );
}

export default function WatchPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-canvas text-gray-50 flex items-center justify-center">
        <div className="text-2xl">Loading player...</div>
      </div>
    }>
      <WatchPageContent />
    </Suspense>
  );
}
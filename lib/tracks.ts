// Audio and subtitle tracks of an episode, as the player lists them. Pure
// types and helpers, shared by the browser and the server; the probing itself
// is in lib/media-probe.ts.

export interface AudioTrack {
  /** Position among the file's audio streams (0 = the default one). */
  id: number;
  label: string;
  language: string;
}

export interface SubtitleTrack {
  /** "ext" for a subtitle file next to the video, "s<stream index>" for an embedded track. */
  id: string;
  label: string;
  language: string;
  /** Where the player loads the WebVTT from. */
  url: string;
}

export interface EpisodeTracks {
  audio: AudioTrack[];
  subtitles: SubtitleTrack[];
}

/** A chosen subtitle: a track id, or "off". */
export type SubtitleChoice = string;
export const SUBTITLES_OFF = 'off';

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', eng: 'English',
  ja: 'Japanese', jpn: 'Japanese',
  es: 'Spanish', spa: 'Spanish',
  fr: 'French', fre: 'French', fra: 'French',
  de: 'German', ger: 'German', deu: 'German',
  it: 'Italian', ita: 'Italian',
  pt: 'Portuguese', por: 'Portuguese',
  ko: 'Korean', kor: 'Korean',
  zh: 'Chinese', chi: 'Chinese', zho: 'Chinese',
  ru: 'Russian', rus: 'Russian',
  ar: 'Arabic', ara: 'Arabic',
  hi: 'Hindi', hin: 'Hindi',
  vi: 'Vietnamese', vie: 'Vietnamese',
  th: 'Thai', tha: 'Thai',
  nl: 'Dutch', dut: 'Dutch', nld: 'Dutch',
  pl: 'Polish', pol: 'Polish',
  tr: 'Turkish', tur: 'Turkish',
  id: 'Indonesian', ind: 'Indonesian',
};

export function languageName(code: string): string | null {
  return LANGUAGE_NAMES[code.toLowerCase()] ?? null;
}

/** "English Dub" / "Japanese" / "Japanese · Commentary" / "Track 2". */
export function trackLabel(title: string, language: string, position: number): string {
  const name = languageName(language);
  const cleanTitle = title.trim();
  if (cleanTitle && name && !cleanTitle.toLowerCase().includes(name.toLowerCase())) {
    return `${name} · ${cleanTitle}`;
  }
  return cleanTitle || name || `Track ${position + 1}`;
}

export function isEnglish(language: string, label = ''): boolean {
  const code = language.toLowerCase();
  return code === 'en' || code === 'eng' || label.toLowerCase().includes('english');
}

/** The subtitles the player starts with: the file next to the video, else English, else the first. */
export function defaultSubtitle(tracks: SubtitleTrack[]): SubtitleChoice {
  const pick =
    tracks.find(t => t.id === 'ext') ?? tracks.find(t => isEnglish(t.language, t.label)) ?? tracks[0];
  return pick ? pick.id : SUBTITLES_OFF;
}

/** Keeps a choice only if the episode really has that track. */
export function validAudio(tracks: AudioTrack[], id: unknown): number {
  return typeof id === 'number' && tracks.some(t => t.id === id) ? id : 0;
}

export function validSubtitle(tracks: SubtitleTrack[], id: unknown): SubtitleChoice {
  if (id === SUBTITLES_OFF) return SUBTITLES_OFF;
  return typeof id === 'string' && tracks.some(t => t.id === id) ? id : defaultSubtitle(tracks);
}

/** `/api/media/...mkv` → `/api/hls/...mkv/master.m3u8` (null for files played directly). */
export function hlsMasterUrl(videoUrl: string): string | null {
  const path = videoUrl.split('?')[0];
  if (!/\.mkv$/i.test(path) || !path.startsWith('/api/media/')) return null;
  return path.replace('/api/media/', '/api/hls/') + '/master.m3u8';
}

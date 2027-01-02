export type AudioRemixMode = 'normal' | 'slowed-reverb' | 'nightcore' | '8d-spatial' | 'bass-boost';
export type StreamQuality = 'max' | 'high' | 'saver' | 'lossless-addon';

export interface Track {
  id: string;
  videoId: string;
  title: string;
  artist: string;
  artists?: string[];
  album?: string;
  durationSec: number;
  artwork: string;
  genre?: string;
  language?: string;
  year?: number;
  releaseDate?: string;
  playCount?: number;
  source: 'youtube' | 'deezer' | 'spotify-import' | 'apple-import' | 'radio' | 'addon';
  streamUrl?: string;
  previewUrl?: string;
  explicit?: boolean;
  isrc?: string;
}

export interface ArtistSummary {
  id: string;
  name: string;
  artwork: string;
  genre?: string;
  language?: string;
  reason?: string;
  subscribers?: string;
}

export interface PlaylistSummary {
  id: string;
  title: string;
  subtitle: string;
  artwork: string;
  kind: 'playlist' | 'album';
}

export interface DailyMix {
  id: string;
  kind: 'daylist' | 'artist' | 'genre' | 'language' | 'rediscover' | 'repeat' | 'discover-artists';
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  tracks: Track[];
  generatedAt: number;
}

export interface PlayRecord {
  videoId: string;
  title: string;
  artist: string;
  album?: string;
  genre?: string;
  language?: string;
  artwork: string;
  durationSec: number;
  listenedMs: number;
  playedAt: number;
  skipped: boolean;
}

export interface UserPlaylist {
  id: string;
  name: string;
  sourceService: 'local' | 'spotify' | 'apple_music' | 'youtube_music' | 'deezer';
  pinned?: boolean;
  createdAt: number;
  tracks: Track[];
}

export interface RadioStation {
  stationuuid: string;
  name: string;
  url: string;
  favicon: string;
  country: string;
  language: string;
  tags: string;
  bitrate: number;
}

export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface LyricsResult {
  source: string;
  synced: boolean;
  lines: LyricLine[];
  plain: string;
}

export interface ImportedCollection {
  service: 'spotify' | 'apple_music' | 'youtube_music' | 'deezer' | 'csv';
  title: string;
  subtitle: string;
  artwork?: string;
  tracks: Track[];
  detectedGenres: string[];
  detectedLanguages: string[];
  detectedArtists: string[];
  note?: string;
}

export interface AddonSource {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  status: 'ready' | 'error' | 'checking';
  description?: string;
}

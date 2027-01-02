import type { ArtistSummary, ImportedCollection, LyricsResult, PlaylistSummary, RadioStation, Track } from '../types/music';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json();
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

export interface SearchOptions {
  page?: number;
  lang?: string;
  genre?: string;
  latestOnly?: boolean;
}

export const api = {
  home: (languages: string[] = []) => {
    const qs = languages.length ? `?languages=${encodeURIComponent(languages.join(','))}` : '';
    return jsonFetch<{ tracks: Track[]; artists: ArtistSummary[]; playlists: PlaylistSummary[]; source: string }>(`/api/home${qs}`);
  },
  personalizedFeed: (languages: string[], genres: string[], artists: string[]) =>
    jsonFetch<{ tracks: Track[]; playlists?: PlaylistSummary[]; artists?: ArtistSummary[] }>('/api/personalized-feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ languages, genres, artists }),
    }),
  search: (q: string, opts: SearchOptions = {}) => {
    const params = new URLSearchParams({ q });
    if (opts.page && opts.page > 1) params.set('page', String(opts.page));
    if (opts.lang) params.set('lang', opts.lang);
    if (opts.genre) params.set('genre', opts.genre);
    if (opts.latestOnly) params.set('latest', '1');
    return jsonFetch<{ tracks: Track[]; artists: ArtistSummary[]; playlists: PlaylistSummary[]; hasMore?: boolean; page?: number }>(
      `/api/search?${params.toString()}`,
    );
  },
  collection: (id: string) =>
    jsonFetch<{ title: string; subtitle: string; artwork: string; tracks: Track[] }>(
      `/api/collection/${encodeURIComponent(id)}`,
    ),
  related: (title: string, artist: string, page = 1, latestOnly = false) => {
    const params = new URLSearchParams({ title, artist });
    if (page > 1) params.set('page', String(page));
    if (latestOnly) params.set('latest', '1');
    return jsonFetch<{ tracks: Track[]; artistTracks: Track[]; artists: ArtistSummary[]; hasMore?: boolean }>(
      `/api/related?${params.toString()}`,
    );
  },
  lyrics: (title: string, artist: string, durationSec?: number) =>
    jsonFetch<LyricsResult>(
      `/api/lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&duration=${durationSec || 0}`,
    ),
  radio: (q = '', tag = '') =>
    jsonFetch<{ stations: RadioStation[] }>(`/api/radio?q=${encodeURIComponent(q)}&tag=${encodeURIComponent(tag)}`),
  importUrl: (url: string) =>
    jsonFetch<ImportedCollection>('/api/import/url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }),
  importCsv: (csv: string, name: string) =>
    jsonFetch<ImportedCollection>('/api/import/csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csv, name }),
    }),
  importSpotifySession: (spDc: string) =>
    jsonFetch<{ userName: string; collections: ImportedCollection[] }>('/api/import/spotify-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spDc }),
    }),
  spotifyAuthStatus: () => jsonFetch<{ oauthConfigured: boolean }>('/api/auth/spotify/status'),
  claimSpotifySync: (syncId: string) =>
    jsonFetch<{ userName: string; collections: ImportedCollection[] }>(`/api/auth/spotify/claim/${encodeURIComponent(syncId)}`),
  probeAddon: (url: string) =>
    jsonFetch<{ name: string; description?: string; url: string }>('/api/addons/probe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }),
  streamUrl: (track: Track) => {
    if (track.streamUrl) return track.streamUrl;
    const qs = new URLSearchParams({
      title: track.title,
      artist: track.artist,
      duration: String(track.durationSec || 0),
    });
    return `/api/stream/${encodeURIComponent(track.videoId)}?${qs.toString()}`;
  },
  downloadUrl: (track: Track) => {
    const qs = new URLSearchParams({
      name: `${track.artist} - ${track.title}`,
      title: track.title,
      artist: track.artist,
      duration: String(track.durationSec || 0),
    });
    return `/api/download/${encodeURIComponent(track.videoId)}?${qs.toString()}`;
  },
};

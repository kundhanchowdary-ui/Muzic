import type { ArtistSummary, ImportedCollection, LyricsResult, PlaylistSummary, RadioStation, Track } from '../types/music';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json();
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  home: () =>
    jsonFetch<{ tracks: Track[]; artists: ArtistSummary[]; playlists: PlaylistSummary[]; source: string }>('/api/home'),
  personalizedFeed: (languages: string[], genres: string[], artists: string[]) =>
    jsonFetch<{ tracks: Track[] }>('/api/personalized-feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ languages, genres, artists }),
    }),
  search: (q: string) =>
    jsonFetch<{ tracks: Track[]; artists: ArtistSummary[]; playlists: PlaylistSummary[] }>(
      `/api/search?q=${encodeURIComponent(q)}`,
    ),
  collection: (id: string) =>
    jsonFetch<{ title: string; subtitle: string; artwork: string; tracks: Track[] }>(
      `/api/collection/${encodeURIComponent(id)}`,
    ),
  related: (title: string, artist: string) =>
    jsonFetch<{ tracks: Track[]; artistTracks: Track[]; artists: ArtistSummary[] }>(
      `/api/related?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`,
    ),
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

import type { Request, Response } from 'express';
import { Innertube, Platform, type Types } from 'youtubei.js';
import ytSearch from 'yt-search';
import type { ArtistSummary, Track } from '../../types/music.ts';
import { detectLanguage } from '../../utils/daylist.ts';
import { scoreTrackMatch } from '../../utils/tasteModel.ts';
import { findJioSaavnStream } from './jiosaavnService.ts';

export interface PlaylistSummary {
  id: string;
  title: string;
  subtitle: string;
  artwork: string;
  kind: 'playlist' | 'album';
}

let ytInstance: Promise<Innertube> | null = null;
const genreCache = new Map<string, string>();
const streamUrlCache = new Map<string, { url: string; mime: string; expiresAt: number }>();

Platform.shim.eval = async (data: Types.BuildScriptResult, env: Record<string, Types.VMPrimative>) => {
  const properties: string[] = [];
  if (env.n) properties.push(`n: exportedVars.nFunction(${JSON.stringify(env.n)})`);
  if (env.sig) properties.push(`sig: exportedVars.sigFunction(${JSON.stringify(env.sig)})`);
  return new Function(`${data.output}\nreturn { ${properties.join(', ')} }`)();
};

async function getInnertube(): Promise<Innertube> {
  if (!ytInstance) {
    ytInstance = Innertube.create({ retrieve_player: true }).catch((err) => {
      ytInstance = null;
      throw err;
    });
  }
  return ytInstance;
}

export async function lookupArtistGenre(artist: string): Promise<string | undefined> {
  const clean = artist.split(/,|&|feat\.?|ft\.?/i)[0]?.trim();
  if (!clean) return undefined;
  const cached = genreCache.get(clean.toLowerCase());
  if (cached) return cached;

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&media=music&entity=musicArtist&limit=3`;
    const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (res.ok) {
      const data = (await res.json()) as { results?: { primaryGenreName?: string }[] };
      const hit = data.results?.find((r) => r.primaryGenreName && r.primaryGenreName !== 'Music');
      if (hit?.primaryGenreName) {
        genreCache.set(clean.toLowerCase(), hit.primaryGenreName);
        return hit.primaryGenreName;
      }
    }
  } catch {
    // Non-fatal
  }
  return undefined;
}

function parseDurationSec(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  if (typeof raw === 'string') {
    const parts = raw.split(':').map(Number);
    if (parts.length >= 2 && parts.every((n) => Number.isFinite(n))) {
      return parts.reduce((acc, n) => acc * 60 + n, 0);
    }
  }
  return 0;
}

function bestThumb(thumbs: unknown): string {
  if (Array.isArray(thumbs) && thumbs.length > 0) {
    const sorted = [...thumbs].sort((a, b) => (Number((b as { width?: number }).width) || 0) - (Number((a as { width?: number }).width) || 0));
    const url = (sorted[0] as { url?: string })?.url;
    if (url) return url.startsWith('//') ? `https:${url}` : url;
  }
  return '';
}

function colText(cols: unknown, idx: number): string {
  if (!Array.isArray(cols) || !cols[idx]) return '';
  const col = cols[idx] as { title?: { text?: string; runs?: { text?: string }[] }; text?: { text?: string } };
  return String(col.title?.text || col.text?.text || col.title?.runs?.map((r) => r.text).join('') || '').trim();
}

function parseSubline(sub: string): { kind: string; artist: string; album?: string; durationSec: number } {
  const parts = sub.split('•').map((s) => s.trim()).filter(Boolean);
  let kind = 'song';
  const textParts: string[] = [];
  let durationSec = 0;

  for (const p of parts) {
    if (/^(song|video|artist|playlist|album|single|ep|profile)$/i.test(p)) {
      kind = p.toLowerCase();
    } else if (/^\d+:\d{2}(:\d{2})?$/.test(p)) {
      durationSec = parseDurationSec(p);
    } else if (!/^\d+(\.\d+)?[KMB]?\s+(views|plays|monthly audience|songs)$/i.test(p)) {
      textParts.push(p);
    }
  }
  return {
    kind,
    artist: textParts[0] || 'YouTube Music',
    album: textParts[1],
    durationSec,
  };
}

function unwrapSectionItems(node: unknown): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const obj = node as Record<string, unknown> | null;
  if (!obj) return out;
  const contents = Array.isArray(obj.contents) ? obj.contents : Array.isArray(obj.items) ? obj.items : [];
  for (const child of contents) {
    const c = child as Record<string, unknown>;
    if (c.type === 'ItemSection' || c.type === 'MusicShelf' || c.type === 'MusicCarouselShelf') {
      out.push(...unwrapSectionItems(c));
    } else {
      out.push(c);
    }
  }
  return out;
}

function parseAnyMusicItem(raw: Record<string, unknown>): {
  track?: Track;
  artist?: ArtistSummary;
  playlist?: PlaylistSummary;
} {
  const payload = (raw.endpoint as { payload?: { videoId?: string; browseId?: string; browseEndpointContextSupportedConfigs?: { browseEndpointContextMusicConfig?: { pageType?: string } } } })?.payload;
  const pageType = payload?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || '';
  const browseId = payload?.browseId || (typeof raw.id === 'string' && /^(UC|VL|MPREb_|PL|RD)/.test(raw.id) ? raw.id : '');
  const videoId = payload?.videoId || (typeof raw.id === 'string' && !/^(UC|VL|MPREb_|PL|RD)/.test(raw.id) ? raw.id : '');

  const title =
    colText(raw.flex_columns, 0) ||
    String((raw.title as { text?: string })?.text || raw.title || raw.name || '').trim();
  const subline =
    colText(raw.flex_columns, 1) ||
    String((raw.subtitle as { text?: string })?.text || '').trim();
  const thumb =
    bestThumb(raw.thumbnails || (raw.thumbnail as { contents?: unknown })?.contents) ||
    (videoId && videoId.length === 11 ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');

  if (!title) return {};

  const parsedSub = parseSubline(subline);

  if (pageType === 'MUSIC_PAGE_TYPE_ARTIST' || (browseId.startsWith('UC') && parsedSub.kind === 'artist')) {
    return {
      artist: {
        id: browseId || String(raw.id || title),
        name: title,
        artwork: thumb,
        subscribers: subline,
      },
    };
  }

  if (
    pageType === 'MUSIC_PAGE_TYPE_PLAYLIST' ||
    pageType === 'MUSIC_PAGE_TYPE_ALBUM' ||
    browseId.startsWith('VL') ||
    browseId.startsWith('MPREb_') ||
    browseId.startsWith('PL') ||
    browseId.startsWith('RD')
  ) {
    return {
      playlist: {
        id: browseId,
        title,
        subtitle: subline || 'Playlist',
        artwork: thumb,
        kind: pageType === 'MUSIC_PAGE_TYPE_ALBUM' || browseId.startsWith('MPREb_') ? 'album' : 'playlist',
      },
    };
  }

  if (!videoId || videoId.length < 6) return {};

  const artistsArr = Array.isArray(raw.artists)
    ? raw.artists.map((a) => String((a as { name?: string }).name || a)).filter(Boolean)
    : [];
  const artist =
    artistsArr.join(', ') ||
    String((raw.author as { name?: string })?.name || raw.author || parsedSub.artist || 'Unknown Artist');
  const durationSec =
    parseDurationSec((raw.duration as { seconds?: number; text?: string })?.seconds ?? raw.duration) || parsedSub.durationSec;

  return {
    track: {
      id: videoId,
      videoId,
      title,
      artist,
      artists: artistsArr.length ? artistsArr : [artist],
      album: typeof raw.album === 'object' && raw.album ? String((raw.album as { name?: string }).name || '') : parsedSub.album,
      durationSec,
      artwork: thumb,
      language: detectLanguage(title, artist),
      source: 'youtube',
      explicit: Boolean(raw.is_explicit || raw.explicit),
    },
  };
}

export async function getHomeFeed(): Promise<{
  tracks: Track[];
  artists: ArtistSummary[];
  playlists: PlaylistSummary[];
  source: string;
}> {
  const tracks: Track[] = [];
  const artists: ArtistSummary[] = [];
  const playlists: PlaylistSummary[] = [];
  const seenTracks = new Set<string>();
  const seenArtists = new Set<string>();
  const seenPlaylists = new Set<string>();

  try {
    const yt = await getInnertube();
    const explore = await yt.music.getExplore();
    for (const section of (explore.sections ?? []) as unknown as Record<string, unknown>[]) {
      for (const item of unwrapSectionItems(section)) {
        const mapped = parseAnyMusicItem(item);
        if (mapped.track && !seenTracks.has(mapped.track.videoId)) {
          seenTracks.add(mapped.track.videoId);
          tracks.push(mapped.track);
        }
        if (mapped.artist && !seenArtists.has(mapped.artist.name.toLowerCase())) {
          seenArtists.add(mapped.artist.name.toLowerCase());
          artists.push(mapped.artist);
        }
      }
    }

    // Fetch real global & Bollywood trending chart playlists via YouTube Music playlist search
    const chartQueries = ['Top 50 Global Hits Playlist', 'Trending Hindi Bollywood Hits Playlist', 'Top Pop Hits 2027 Playlist'];
    const plResults = await Promise.all(
      chartQueries.map((q) => yt.music.search(q, { type: 'playlist' }).catch(() => null)),
    );
    for (const res of plResults) {
      if (!res) continue;
      for (const section of (res.contents ?? []) as unknown as Record<string, unknown>[]) {
        for (const item of unwrapSectionItems(section).slice(0, 2)) {
          const mapped = parseAnyMusicItem(item);
          if (mapped.playlist && !seenPlaylists.has(mapped.playlist.id) && playlists.length < 6) {
            seenPlaylists.add(mapped.playlist.id);
            playlists.push(mapped.playlist);
          }
        }
      }
    }
  } catch {
    // Non-fatal
  }

  // Real Apple Music Global & India Top Albums charts interleaved with Playlists
  const albums: PlaylistSummary[] = [];
  try {
    const feeds = await Promise.all([
      fetch('https://rss.applemarketingtools.com/api/v2/us/music/most-played/6/albums.json', { signal: AbortSignal.timeout(4500) })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('https://rss.applemarketingtools.com/api/v2/in/music/most-played/6/albums.json', { signal: AbortSignal.timeout(4500) })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);
    for (const feed of feeds) {
      const results = ((feed as { feed?: { results?: { name?: string; artistName?: string; artworkUrl100?: string }[] } })?.feed?.results ?? []);
      for (const a of results) {
        if (!a.name || !a.artistName) continue;
        const pid = `amalbum:${encodeURIComponent(`${a.name} ${a.artistName}`)}`;
        if (!seenPlaylists.has(pid)) {
          seenPlaylists.add(pid);
          albums.push({
            id: pid,
            title: a.name,
            subtitle: `${a.artistName} • Top Album`,
            artwork: (a.artworkUrl100 || '').replace(/100x100bb/i, '400x400bb'),
            kind: 'album',
          });
        }
      }
    }
  } catch {
    // Non-fatal
  }

  const combinedCharts: PlaylistSummary[] = [];
  const maxPairs = Math.max(playlists.length, albums.length);
  for (let i = 0; i < maxPairs; i++) {
    if (playlists[i]) combinedCharts.push(playlists[i]!);
    if (albums[i]) combinedCharts.push(albums[i]!);
  }

  try {
    const dzRes = await fetch('https://api.deezer.com/chart/0', { signal: AbortSignal.timeout(5000) });
    if (dzRes.ok) {
      const chart = (await dzRes.json()) as {
        tracks?: {
          data?: {
            id: number;
            title: string;
            duration: number;
            preview: string;
            artist: { id: number; name: string; picture_big?: string };
            album: { title: string; cover_big?: string };
          }[];
        };
        artists?: { data?: { id: number; name: string; picture_big?: string }[] };
        playlists?: { data?: { id: number; title: string; picture_big?: string; nb_tracks?: number }[] };
      };

      for (const a of (chart.artists?.data ?? []).slice(0, 24)) {
        if (!seenArtists.has(a.name.toLowerCase())) {
          seenArtists.add(a.name.toLowerCase());
          artists.push({
            id: `dz:${a.id}`,
            name: a.name,
            artwork: a.picture_big || '',
            reason: 'Trending globally',
          });
        }
      }

      for (const pl of (chart.playlists?.data ?? []).slice(0, 14)) {
        const pid = `dzpl:${pl.id}`;
        if (!seenPlaylists.has(pid)) {
          seenPlaylists.add(pid);
          playlists.push({
            id: pid,
            title: pl.title,
            subtitle: `${pl.nb_tracks || 25} tracks • Chart Playlist`,
            artwork: pl.picture_big || '',
            kind: 'playlist',
          });
        }
      }

      for (const t of (chart.tracks?.data ?? []).slice(0, 24)) {
        const tid = `dz-${t.id}`;
        if (!seenTracks.has(tid)) {
          seenTracks.add(tid);
          tracks.push({
            id: tid,
            videoId: tid,
            title: t.title,
            artist: t.artist.name,
            album: t.album?.title,
            durationSec: t.duration,
            artwork: t.album?.cover_big || t.artist.picture_big || '',
            language: detectLanguage(t.title, t.artist.name),
            source: 'deezer',
            previewUrl: t.preview,
          });
        }
      }
    }
  } catch {
    // Ignore
  }

  for (const c of combinedCharts) playlists.push(c);

  return {
    tracks: tracks.slice(0, 48),
    artists: artists.slice(0, 28),
    playlists: combinedCharts.length ? combinedCharts.slice(0, 20) : playlists.slice(0, 20),
    source: 'YouTube Music + Apple Top Charts',
  };
}

/** Fetches personalized fresh tracks for a new or returning user's languages, genres, and favorite artists. */
export async function getPersonalizedFeed(
  languages: string[],
  genres: string[],
  artists: string[],
): Promise<Track[]> {
  const queries = [
    ...artists.slice(0, 3).map((a) => `${a} top songs`),
    ...genres.slice(0, 3).map((g, i) => `${languages[i % Math.max(1, languages.length)] || ''} ${g} songs`.trim()),
    ...languages.slice(0, 3).map((l) => `latest ${l} hit songs`),
  ].filter(Boolean);

  const uniqueQueries = [...new Set(queries)].slice(0, 7);
  const results = await Promise.all(uniqueQueries.map((q) => searchCatalog(q).catch(() => ({ tracks: [] as Track[] }))));

  const seen = new Set<string>();
  const merged: Track[] = [];
  for (let i = 0; i < results.length; i++) {
    const genreHint = genres[i % Math.max(1, genres.length)];
    const langHint = languages[i % Math.max(1, languages.length)];
    for (const t of results[i]!.tracks.slice(0, 8)) {
      if (seen.has(t.videoId)) continue;
      seen.add(t.videoId);
      merged.push({
        ...t,
        genre: t.genre || genreHint,
        language: t.language || langHint || detectLanguage(t.title, t.artist, genreHint),
      });
    }
  }
  return merged;
}

export async function searchCatalog(query: string): Promise<{
  tracks: Track[];
  artists: ArtistSummary[];
  playlists: PlaylistSummary[];
}> {
  const q = query.trim();
  if (!q) return { tracks: [], artists: [], playlists: [] };

  const tracks: Track[] = [];
  const artists: ArtistSummary[] = [];
  const playlists: PlaylistSummary[] = [];
  const seenTracks = new Set<string>();
  const seenArtists = new Set<string>();
  const seenPlaylists = new Set<string>();

  try {
    const yt = await getInnertube();
    // Ask specifically for Songs shelf + All search in parallel so studio tracks always come first!
    const [songSearch, allSearch] = await Promise.all([
      yt.music.search(q, { type: 'song' }).catch(() => null),
      yt.music.search(q).catch(() => null),
    ]);

    for (const source of [songSearch, allSearch]) {
      if (!source) continue;
      for (const section of (source.contents ?? []) as unknown as Record<string, unknown>[]) {
        for (const item of unwrapSectionItems(section)) {
          const mapped = parseAnyMusicItem(item);
          if (mapped.track && !seenTracks.has(mapped.track.videoId)) {
            seenTracks.add(mapped.track.videoId);
            tracks.push(mapped.track);
          }
          if (mapped.artist && !seenArtists.has(mapped.artist.name.toLowerCase())) {
            seenArtists.add(mapped.artist.name.toLowerCase());
            artists.push(mapped.artist);
          }
          if (mapped.playlist && !seenPlaylists.has(mapped.playlist.id)) {
            seenPlaylists.add(mapped.playlist.id);
            playlists.push(mapped.playlist);
          }
        }
      }
    }
  } catch {
    // Fallback below
  }

  if (tracks.length < 8) {
    try {
      const fallback = await ytSearch(q);
      for (const v of fallback.videos.slice(0, 12)) {
        if (!seenTracks.has(v.videoId)) {
          seenTracks.add(v.videoId);
          tracks.push({
            id: v.videoId,
            videoId: v.videoId,
            title: v.title,
            artist: v.author?.name || 'YouTube',
            durationSec: v.seconds,
            artwork: v.thumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
            language: detectLanguage(v.title, v.author?.name || ''),
            source: 'youtube',
          });
        }
      }
    } catch {
      // Ignore
    }
  }

  await Promise.all(
    tracks.slice(0, 6).map(async (t) => {
      if (!t.genre) t.genre = await lookupArtistGenre(t.artist);
    }),
  );

  return { tracks, artists, playlists };
}

export async function getCollectionTracks(id: string): Promise<{
  title: string;
  subtitle: string;
  artwork: string;
  tracks: Track[];
}> {
  if (id.startsWith('amalbum:')) {
    const q = decodeURIComponent(id.slice(8));
    const yt = await getInnertube();
    const albumRes = await yt.music.search(q, { type: 'album' }).catch(() => null);
    for (const section of ((albumRes?.contents ?? []) as unknown as Record<string, unknown>[])) {
      for (const item of unwrapSectionItems(section)) {
        const mapped = parseAnyMusicItem(item);
        if (mapped.playlist?.id.startsWith('MPREb_')) {
          return getCollectionTracks(mapped.playlist.id);
        }
      }
    }
    const songRes = await searchCatalog(q);
    return {
      title: q,
      subtitle: 'Top Album Matches',
      artwork: songRes.tracks[0]?.artwork || '',
      tracks: songRes.tracks.slice(0, 12),
    };
  }

  if (id.startsWith('dzpl:')) {
    const dzId = id.slice(5);
    const res = await fetch(`https://api.deezer.com/playlist/${encodeURIComponent(dzId)}`, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`Deezer playlist returned ${res.status}`);
    const data = (await res.json()) as {
      title?: string;
      creator?: { name?: string };
      picture_big?: string;
      tracks?: { data?: { id: number; title: string; duration: number; preview: string; artist: { name: string }; album: { title: string; cover_big?: string } }[] };
    };
    const tracks: Track[] = (data.tracks?.data ?? []).map((t) => ({
      id: `dz-${t.id}`,
      videoId: `dz-${t.id}`,
      title: t.title,
      artist: t.artist.name,
      album: t.album?.title,
      durationSec: t.duration,
      artwork: t.album?.cover_big || data.picture_big || '',
      language: detectLanguage(t.title, t.artist.name),
      source: 'deezer',
      previewUrl: t.preview,
    }));
    return {
      title: data.title || 'Playlist',
      subtitle: data.creator?.name || 'Deezer Chart',
      artwork: data.picture_big || '',
      tracks,
    };
  }

  const yt = await getInnertube();
  if (id.startsWith('MPREb_')) {
    const album = await yt.music.getAlbum(id);
    const title = String((album.header as { title?: { text?: string } })?.title?.text || 'Album');
    const subtitle = String((album.header as { subtitle?: { text?: string } })?.subtitle?.text || 'Album');
    const artwork = bestThumb((album.header as { thumbnails?: unknown })?.thumbnails);
    const tracks: Track[] = [];
    for (const item of ((album.contents ?? []) as unknown as Record<string, unknown>[])) {
      const mapped = parseAnyMusicItem(item);
      if (mapped.track) tracks.push({ ...mapped.track, artwork: mapped.track.artwork || artwork, album: title });
    }
    return { title, subtitle, artwork, tracks };
  }

  const playlist = await yt.music.getPlaylist(id);
  const title = String((playlist.header as { title?: { text?: string } })?.title?.text || 'Playlist');
  const subtitle = String((playlist.header as { subtitle?: { text?: string } })?.subtitle?.text || 'YouTube Music');
  const artwork = bestThumb((playlist.header as { thumbnails?: unknown })?.thumbnails);
  const tracks: Track[] = [];
  for (const item of ((playlist.items ?? []) as unknown as Record<string, unknown>[])) {
    const mapped = parseAnyMusicItem(item);
    if (mapped.track) tracks.push({ ...mapped.track, artwork: mapped.track.artwork || artwork });
  }
  return { title, subtitle, artwork, tracks };
}

export async function exploreRelated(seedTrackTitle: string, seedArtist: string): Promise<{
  tracks: Track[];
  artistTracks: Track[];
  artists: ArtistSummary[];
}> {
  const tracks: Track[] = [];
  const artists: ArtistSummary[] = [];
  const seenArtists = new Set<string>();
  const primaryArtist = seedArtist.split(/,|&|feat\.?/i)[0]?.trim() || seedArtist;

  const [sameArtistRes, dzSearchRes] = await Promise.all([
    searchCatalog(`${primaryArtist} top songs`).catch(() => ({ tracks: [] as Track[], artists: [] as ArtistSummary[] })),
    fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(primaryArtist)}&limit=1`, { signal: AbortSignal.timeout(4000) }).catch(() => null),
  ]);

  const artistTracks = sameArtistRes.tracks.slice(0, 8);

  if (dzSearchRes?.ok) {
    try {
      const sData = (await dzSearchRes.json()) as { data?: { id: number }[] };
      const artistId = sData.data?.[0]?.id;
      if (artistId) {
        const relRes = await fetch(`https://api.deezer.com/artist/${artistId}/related?limit=12`, { signal: AbortSignal.timeout(4000) });
        if (relRes.ok) {
          const relData = (await relRes.json()) as { data?: { id: number; name: string; picture_big?: string }[] };
          for (const ra of relData.data ?? []) {
            if (!seenArtists.has(ra.name.toLowerCase())) {
              seenArtists.add(ra.name.toLowerCase());
              const genre = await lookupArtistGenre(ra.name);
              artists.push({
                id: `dz:${ra.id}`,
                name: ra.name,
                artwork: ra.picture_big || '',
                genre,
                reason: `Similar to ${primaryArtist}`,
              });
            }
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  for (const a of sameArtistRes.artists) {
    if (!seenArtists.has(a.name.toLowerCase())) {
      seenArtists.add(a.name.toLowerCase());
      artists.push(a);
    }
  }

  const simQuery = artists[0]?.name ? `${artists[0].name} songs` : `${seedTrackTitle} similar songs`;
  try {
    const simRes = await searchCatalog(simQuery);
    tracks.push(...simRes.tracks.slice(0, 12));
  } catch {
    // Ignore
  }

  return {
    tracks: tracks.slice(0, 16),
    artistTracks,
    artists: artists.slice(0, 16),
  };
}

/**
 * Resolves and probes a full-track playable stream (must pass BOTH Range: bytes=0-
 * AND Range past the 1 MB PoToken cutoff so playback never hits mid-song 403).
 */
async function resolveYouTubeStream(videoId: string): Promise<{ url: string; mime: string } | null> {
  const cached = streamUrlCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) return { url: cached.url, mime: cached.mime };

  const attemptWithClientWalk = async (yt: Innertube): Promise<{ url: string; mime: string } | null> => {
    for (const client of ['YTMUSIC', 'WEB', 'ANDROID_VR', 'IOS', 'MWEB', 'ANDROID'] as const) {
      try {
        const info = await yt.getBasicInfo(videoId, { client });
        const sd = info.streaming_data as { formats?: unknown[]; adaptive_formats?: unknown[] } | undefined;

        type CandidateFmt = {
          decipher: (player: unknown) => Promise<string>;
          mime_type?: string;
          bitrate?: number;
          content_length?: number | string;
        };

        const progressiveMp4 = ((sd?.formats ?? []) as CandidateFmt[])
          .filter((f) => String(f?.mime_type || '').includes('mp4'))
          .sort((a, b) => (Number(a?.bitrate) || 0) - (Number(b?.bitrate) || 0));
        const adaptiveAudio = ((sd?.adaptive_formats ?? []) as CandidateFmt[])
          .filter((f) => String(f?.mime_type || '').startsWith('audio/'))
          .sort((a, b) => (Number(b?.bitrate) || 0) - (Number(a?.bitrate) || 0));

        // On YTMUSIC/WEB, progressive MP4 (itag=18) consistently streams full tracks without 1MB 403 gates;
        // try it right away alongside top adaptive M4A/Opus so resolution stays fast & unblocked.
        const topAdaptive = [
          adaptiveAudio.find((f) => String(f.mime_type || '').includes('mp4')),
          adaptiveAudio.find((f) => String(f.mime_type || '').includes('webm')),
        ].filter((x): x is CandidateFmt => Boolean(x));

        const candidates = client === 'YTMUSIC' || client === 'WEB'
          ? [...progressiveMp4, ...topAdaptive]
          : [...topAdaptive, ...progressiveMp4];

        for (const format of candidates) {
          const streamUrl = await format.decipher(yt.session.player).catch(() => '');
          if (!streamUrl || !streamUrl.startsWith('http')) continue;

          // Probe with the actual Range header browsers send on first play (`bytes=0-`).
          const probeStart = await fetch(streamUrl, {
            headers: { Range: 'bytes=0-' },
            signal: AbortSignal.timeout(5000),
          }).catch(() => null);
          const startOk = Boolean(probeStart && (probeStart.ok || probeStart.status === 206));
          const totalFromRange = Number((probeStart?.headers.get('content-range') || '').split('/')[1] || format.content_length || 0);
          await probeStart?.body?.cancel().catch(() => {});
          if (!startOk) continue;

          // Verify past the 1 MB PoToken cutoff when total size exceeds 1.1 MB.
          if (totalFromRange > 1_100_000) {
            const probeMid = await fetch(streamUrl, {
              headers: { Range: 'bytes=1048576-1049599' },
              signal: AbortSignal.timeout(5000),
            }).catch(() => null);
            const midOk = Boolean(probeMid && (probeMid.ok || probeMid.status === 206));
            await probeMid?.body?.cancel().catch(() => {});
            if (!midOk) continue;
          }

          const mime = format.mime_type?.split(';')[0] || 'video/mp4';
          streamUrlCache.set(videoId, { url: streamUrl, mime, expiresAt: Date.now() + 20 * 60_000 });
          return { url: streamUrl, mime };
        }
      } catch {
        // Try next Innertube client
      }
    }
    return null;
  };

  const yt = await getInnertube();
  const first = await attemptWithClientWalk(yt);
  if (first) return first;

  // Reset cached Innertube player once if every client missed (guards against rotated player JS).
  ytInstance = null;
  const refreshed = await getInnertube();
  return attemptWithClientWalk(refreshed);
}

const fileExtForMime = (mime: string) => (mime.includes('webm') ? 'webm' : mime.includes('video/mp4') ? 'mp4' : 'm4a');

export async function streamTrackAudio(
  videoId: string,
  req: Request,
  res: Response,
  asDownload = false,
  filename = 'muzic-track',
  meta?: { title?: string; artist?: string; duration?: number },
): Promise<void> {
  const tryPlayId = async (targetId: string, outName: string): Promise<boolean> => {
    const resolved = await resolveYouTubeStream(targetId);
    if (!resolved) return false;
    const ok = await proxyRemoteAudio(resolved.url, resolved.mime, req, res, asDownload, `${outName}.${fileExtForMime(resolved.mime)}`);
    if (ok) return true;
    // Cached URL may have expired or CDN rejected edge — evict cache and re-resolve once.
    if (!res.headersSent) {
      streamUrlCache.delete(targetId);
      const retried = await resolveYouTubeStream(targetId);
      if (retried) {
        return proxyRemoteAudio(retried.url, retried.mime, req, res, asDownload, `${outName}.${fileExtForMime(retried.mime)}`);
      }
    }
    return false;
  };

  // 1. Handle Deezer chart track IDs ("dz-12345")
  if (videoId.startsWith('dz-')) {
    const dzId = videoId.slice(3);
    const dzRes = await fetch(`https://api.deezer.com/track/${encodeURIComponent(dzId)}`, { signal: AbortSignal.timeout(5000) });
    if (!dzRes.ok) {
      res.status(404).json({ error: 'Track not found' });
      return;
    }
    const track = (await dzRes.json()) as { title?: string; duration?: number; artist?: { name?: string }; preview?: string };
    if (track.title && track.artist?.name) {
      const yt = await ytSearch(`${track.artist.name} ${track.title} audio`);
      const ranked = yt.videos
        .slice(0, 5)
        .map((v) => ({
          videoId: v.videoId,
          score: scoreTrackMatch(track.title!, track.artist!.name!, track.duration || 0, v.title, v.author?.name || '', v.seconds),
        }))
        .sort((a, b) => b.score - a.score);

      for (const candidate of ranked.slice(0, 3)) {
        if (await tryPlayId(candidate.videoId, `${track.artist.name} - ${track.title}`)) return;
      }
      const saavnUrl = await findJioSaavnStream(track.title, track.artist.name, track.duration || 0);
      if (saavnUrl && await proxyRemoteAudio(saavnUrl, 'audio/mp4', req, res, asDownload, `${track.artist.name} - ${track.title}.m4a`)) return;
    }
    if (track.preview && await proxyRemoteAudio(track.preview, 'audio/mpeg', req, res, asDownload, `${filename}.mp3`)) return;
    if (!res.headersSent) res.status(404).json({ error: 'No playable stream found' });
    return;
  }

  // 2. Direct YouTube videoId (with stale-cache retry)
  if (await tryPlayId(videoId, filename)) return;

  // 3. Fallback: alternative YouTube matches & JioSaavn 320kbps using track title/artist
  if (!res.headersSent && meta?.title && meta?.artist) {
    try {
      const alt = await ytSearch(`${meta.artist} ${meta.title} official audio`);
      for (const v of alt.videos.slice(0, 3)) {
        if (v.videoId !== videoId && await tryPlayId(v.videoId, `${meta.artist} - ${meta.title}`)) return;
      }
    } catch {
      // Continue to JioSaavn
    }

    const saavnUrl = await findJioSaavnStream(meta.title, meta.artist, meta.duration || 0);
    if (saavnUrl && await proxyRemoteAudio(saavnUrl, 'audio/mp4', req, res, asDownload, `${meta.artist} - ${meta.title}.m4a`)) return;
  }

  if (!res.headersSent) {
    res.status(502).json({
      error: 'Upstream stream blocked for this track on this host. Try another track or use Radio.',
    });
  }
}

async function proxyRemoteAudio(
  remoteUrl: string,
  fallbackMime: string,
  req: Request,
  res: Response,
  asDownload: boolean,
  fileName: string,
): Promise<boolean> {
  const headers: Record<string, string> = {};
  if (req.headers.range) headers.Range = String(req.headers.range);

  // Timeout ONLY applies to establishing the upstream connection; never abort mid-song streaming.
  const connCtrl = new AbortController();
  const connTimer = setTimeout(() => connCtrl.abort(), 15000);
  let upstream: globalThis.Response;
  try {
    upstream = await fetch(remoteUrl, { headers, signal: connCtrl.signal });
  } catch {
    clearTimeout(connTimer);
    return false;
  }
  clearTimeout(connTimer);

  if (!upstream.ok && upstream.status !== 206) {
    await upstream.body?.cancel().catch(() => {});
    return false;
  }

  res.status(upstream.status);
  res.setHeader('Content-Type', upstream.headers.get('content-type') || fallbackMime);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'no-store');
  const len = upstream.headers.get('content-length');
  if (len) res.setHeader('Content-Length', len);
  const range = upstream.headers.get('content-range');
  if (range) res.setHeader('Content-Range', range);
  if (asDownload) {
    const safeName = fileName.replace(/[^a-zA-Z0-9 ._-]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  }

  if (!upstream.body) {
    res.end();
    return true;
  }
  const reader = upstream.body.getReader();
  let closed = false;
  res.on('close', () => {
    closed = true;
    void reader.cancel().catch(() => {});
  });
  try {
    while (!closed) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && !closed && !res.writableEnded) {
        if (!res.write(Buffer.from(value))) {
          await new Promise<void>((resolve) => {
            if (closed || res.writableEnded) {
              resolve();
              return;
            }
            const onDone = () => {
              res.off('drain', onDone);
              res.off('close', onDone);
              resolve();
            };
            res.once('drain', onDone);
            res.once('close', onDone);
          });
        }
      }
    }
  } catch {
    // Normal when listener pauses, seeks, or switches tracks mid-buffer
  } finally {
    if (!res.writableEnded) res.end();
  }
  return true;
}

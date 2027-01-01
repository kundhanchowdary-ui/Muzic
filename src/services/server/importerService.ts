import ytSearch from 'yt-search';
import type { ImportedCollection, Track } from '../../types/music.ts';
import { detectLanguage } from '../../utils/daylist.ts';
import { scoreTrackMatch } from '../../utils/tasteModel.ts';
import { lookupArtistGenre } from './youtubeService.ts';

/**
 * Multi-service URL & CSV Importer fusing:
 * - Freyr's Spotify / Apple Music / Deezer URL parsers & public catalog calls
 * - OpenTune's Spotify embed parser (__NEXT_DATA__) & Exportify CSV support
 * - Spotifusion's TrackMatcher accuracy scoring when resolving to playable YouTube streams
 */
export async function importFromUrlOrText(input: string): Promise<ImportedCollection> {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Paste a Spotify, Apple Music, Deezer, or YouTube Music URL');

  // 1. Spotify URL (playlist, album, track) via public embed (no login required, up to 100 tracks)
  const spMatch = trimmed.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track)\/([A-Za-z0-9]{22})/);
  if (spMatch) {
    const [, kind, id] = spMatch;
    return importSpotifyEmbed(kind as 'playlist' | 'album' | 'track', id!);
  }

  // 2. Deezer URL (Freyr DeezerCore public API — zero login required)
  const dzMatch = trimmed.match(/deezer\.com(?:\/[a-z]{2})?\/(playlist|album|artist|track)\/(\d+)/);
  if (dzMatch) {
    const [, kind, id] = dzMatch;
    return importDeezer(kind as 'playlist' | 'album' | 'artist' | 'track', id!);
  }

  // 3. Apple Music URL (Freyr AppleMusic URL parser + public iTunes/Apple Music lookup)
  const amMatch = trimmed.match(/music\.apple\.com\/([a-z]{2})\/(song|album|artist|playlist)\/(?:[^/]+\/)?([A-Za-z0-9.]+)/);
  if (amMatch) {
    const [, storefront, kind, id] = amMatch;
    return importAppleMusic(storefront!, kind!, id!, trimmed);
  }

  // 4. YouTube / YouTube Music playlist URL
  const ytListMatch = trimmed.match(/[?&]list=([A-Za-z0-9_-]+)/);
  if (ytListMatch) {
    return importYouTubePlaylist(ytListMatch[1]!);
  }

  throw new Error('Unsupported link. Paste a Spotify, Apple Music, Deezer, or YouTube Music URL, or import an Exportify CSV.');
}

async function resolvePlayableMatch(title: string, artist: string, durationSec: number): Promise<string> {
  try {
    const res = await ytSearch(`${artist} ${title}`);
    let bestId = res.videos[0]?.videoId ?? '';
    let bestScore = -1;
    for (const v of res.videos.slice(0, 4)) {
      const s = scoreTrackMatch(title, artist, durationSec, v.title, v.author?.name || '', v.seconds);
      if (s > bestScore) {
        bestScore = s;
        bestId = v.videoId;
      }
    }
    return bestId;
  } catch {
    return '';
  }
}

async function enrichCollection(
  service: ImportedCollection['service'],
  title: string,
  subtitle: string,
  artwork: string | undefined,
  rawTracks: { title: string; artist: string; album?: string; durationSec: number; artwork?: string; genre?: string; previewUrl?: string }[],
  note?: string,
): Promise<ImportedCollection> {
  const tracks: Track[] = [];
  const genres = new Set<string>();
  const languages = new Set<string>();
  const artists = new Set<string>();

  // Resolve top tracks quickly in parallel (up to 15 matched immediately; remainder matched lazily on play)
  await Promise.all(
    rawTracks.slice(0, 25).map(async (item, index) => {
      const genre = item.genre || (index < 10 ? await lookupArtistGenre(item.artist) : undefined);
      const language = detectLanguage(item.title, item.artist, genre);
      const videoId = index < 10 ? await resolvePlayableMatch(item.title, item.artist, item.durationSec) : '';
      if (genre) genres.add(genre);
      languages.add(language);
      artists.add(item.artist);

      tracks.push({
        id: videoId || `${service}-${index}-${item.title}`,
        videoId: videoId || `${service}-${index}`,
        title: item.title,
        artist: item.artist,
        album: item.album,
        durationSec: item.durationSec,
        artwork: item.artwork || artwork || '',
        genre,
        language,
        source: service === 'spotify' ? 'spotify-import' : service === 'apple_music' ? 'apple-import' : 'deezer',
        previewUrl: item.previewUrl,
      });
    }),
  );

  return {
    service,
    title,
    subtitle,
    artwork,
    tracks,
    detectedGenres: [...genres],
    detectedLanguages: [...languages],
    detectedArtists: [...artists].slice(0, 12),
    note,
  };
}

async function importSpotifyEmbed(kind: 'playlist' | 'album' | 'track', id: string): Promise<ImportedCollection> {
  const url = `https://open.spotify.com/embed/${kind}/${id}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Spotify returned status ${res.status}. Make sure the playlist is public.`);
  const html = await res.text();
  const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match?.[1]) throw new Error('Could not parse Spotify embed data.');
  const json = JSON.parse(match[1]) as {
    props?: { pageProps?: { state?: { data?: { entity?: Record<string, unknown> } } } };
  };
  const entity = json.props?.pageProps?.state?.data?.entity;
  if (!entity) throw new Error('Spotify playlist or track not found or is private.');

  const name = String(entity.name || entity.title || 'Spotify Import');
  const subtitle = String(entity.subtitle || 'Spotify');
  const coverSources = (entity.coverArt as { sources?: { url?: string }[] })?.sources;
  const artwork = coverSources?.[0]?.url;

  const rawTracks =
    kind === 'track'
      ? [{ title: name, artist: subtitle, durationSec: Math.round(Number(entity.duration || 0) / 1000), artwork }]
      : ((entity.trackList as Record<string, unknown>[]) ?? []).map((t) => ({
          title: String(t.title || 'Unknown'),
          artist: String(t.subtitle || 'Unknown'),
          durationSec: Math.round(Number(t.duration || 0) / 1000),
          artwork,
        }));

  return enrichCollection(
    'spotify',
    name,
    subtitle,
    artwork,
    rawTracks,
    rawTracks.length >= 100 ? 'Spotify public embeds show the first 100 tracks. Export via Exportify CSV for full 100+ track playlists.' : undefined,
  );
}

async function importDeezer(kind: 'playlist' | 'album' | 'artist' | 'track', id: string): Promise<ImportedCollection> {
  const endpoint = kind === 'artist' ? `https://api.deezer.com/artist/${id}/top?limit=25` : `https://api.deezer.com/${kind}/${id}`;
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Deezer API returned ${res.status}`);
  const data = (await res.json()) as Record<string, unknown>;

  if (kind === 'track') {
    const artist = String((data.artist as { name?: string })?.name || 'Unknown');
    const artwork = String((data.album as { cover_big?: string })?.cover_big || '');
    return enrichCollection('deezer', String(data.title || 'Deezer Track'), artist, artwork, [
      {
        title: String(data.title || 'Track'),
        artist,
        album: String((data.album as { title?: string })?.title || ''),
        durationSec: Number(data.duration || 0),
        artwork,
        previewUrl: String(data.preview || ''),
      },
    ]);
  }

  const list = kind === 'artist'
    ? ((data.data as Record<string, unknown>[]) ?? [])
    : (((data.tracks as { data?: Record<string, unknown>[] })?.data) ?? []);
  const title = String(data.title || data.name || 'Deezer Import');
  const artwork = String(data.picture_big || data.cover_big || '');

  return enrichCollection(
    'deezer',
    title,
    'Deezer Public Catalog (Freyr Engine)',
    artwork,
    list.map((t) => ({
      title: String(t.title || 'Track'),
      artist: String((t.artist as { name?: string })?.name || 'Unknown'),
      album: String((t.album as { title?: string })?.title || title),
      durationSec: Number(t.duration || 0),
      artwork: String((t.album as { cover_big?: string })?.cover_big || artwork),
      previewUrl: String(t.preview || ''),
    })),
  );
}

async function importAppleMusic(storefront: string, kind: string, id: string, rawUrl: string): Promise<ImportedCollection> {
  // Public iTunes lookup works cleanly for albums, songs, and artists with zero Apple Developer key
  const numericId = rawUrl.match(/[?&]i=(\d+)/)?.[1] || (/^\d+$/.test(id) ? id : '');
  if (numericId) {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${numericId}&entity=song&country=${storefront}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        results?: {
          wrapperType?: string;
          collectionName?: string;
          artistName?: string;
          trackName?: string;
          primaryGenreName?: string;
          artworkUrl100?: string;
          trackTimeMillis?: number;
        }[];
      };
      const results = data.results ?? [];
      const songs = results.filter((r) => r.wrapperType === 'track' && r.trackName);
      if (songs.length > 0) {
        const first = songs[0]!;
        const artwork = first.artworkUrl100?.replace('100x100bb', '600x600bb');
        return enrichCollection(
          'apple_music',
          first.collectionName || first.trackName || 'Apple Music',
          first.artistName || 'Apple Music',
          artwork,
          songs.map((s) => ({
            title: s.trackName!,
            artist: s.artistName || 'Unknown',
            album: s.collectionName,
            durationSec: Math.round((s.trackTimeMillis ?? 0) / 1000),
            artwork: s.artworkUrl100?.replace('100x100bb', '600x600bb'),
            genre: s.primaryGenreName,
          })),
        );
      }
    }
  }

  // Fallback for Apple Music playlists (pl.xxx): extract OpenGraph / embedded tracks from public page
  const pageRes = await fetch(rawUrl, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    signal: AbortSignal.timeout(10000),
  });
  if (!pageRes.ok) throw new Error(`Apple Music page returned ${pageRes.status}`);
  const html = await pageRes.text();
  const title = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] || 'Apple Music Playlist';
  const artwork = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  const songMatches = [...html.matchAll(/"name":"([^"]{2,80})","byArtist":\[\{"@type":"MusicGroup","name":"([^"]{1,60})"/g)];
  const rawTracks = songMatches.slice(0, 30).map((m) => ({
    title: m[1]!,
    artist: m[2]!,
    durationSec: 0,
    artwork,
  }));
  if (!rawTracks.length) {
    throw new Error(`Could not extract tracks from that Apple Music ${kind} page. Try a public album/song link or Exportify/CSV import.`);
  }
  return enrichCollection('apple_music', title, 'Apple Music Public Import', artwork, rawTracks);
}

async function importYouTubePlaylist(listId: string): Promise<ImportedCollection> {
  const res = await ytSearch({ listId });
  const rawTracks = (res.videos ?? []).slice(0, 30).map((v) => ({
    title: v.title,
    artist: v.author?.name || 'YouTube',
    durationSec: v.duration?.seconds || 0,
    artwork: v.thumbnail,
  }));
  return enrichCollection('youtube_music', res.title || 'YouTube Music Playlist', 'YouTube Music', rawTracks[0]?.artwork, rawTracks);
}

/** Parses Exportify / TuneMyMusic / Soundiiz CSV exports into Muzic tracks + taste signals. */
export async function importFromCsv(csvText: string, name = 'Imported CSV Playlist'): Promise<ImportedCollection> {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) throw new Error('CSV must include a header row and at least one track.');
  const splitCsv = (row: string) => {
    const out: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i]!;
      if (ch === '"') quoted = !quoted;
      else if (ch === ',' && !quoted) {
        out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };

  const headers = splitCsv(lines[0]!).map((h) => h.toLowerCase());
  const titleIdx = headers.findIndex((h) => h.includes('track name') || h === 'title' || h === 'name');
  const artistIdx = headers.findIndex((h) => h.includes('artist'));
  const albumIdx = headers.findIndex((h) => h.includes('album'));
  const genreIdx = headers.findIndex((h) => h.includes('genre'));

  if (titleIdx < 0 || artistIdx < 0) {
    throw new Error('CSV needs "Track Name" and "Artist Name(s)" columns (like Exportify exports).');
  }

  const rawTracks = lines.slice(1, 51).map((line) => {
    const cols = splitCsv(line);
    return {
      title: cols[titleIdx] || 'Unknown',
      artist: cols[artistIdx] || 'Unknown',
      album: albumIdx >= 0 ? cols[albumIdx] : undefined,
      genre: genreIdx >= 0 ? cols[genreIdx]?.split(',')[0]?.trim() : undefined,
      durationSec: 0,
    };
  });

  return enrichCollection('csv', name, 'CSV / Library Export', undefined, rawTracks);
}

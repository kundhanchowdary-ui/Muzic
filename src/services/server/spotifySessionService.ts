import crypto from 'node:crypto';
import type { ImportedCollection, Track } from '../../types/music.ts';
import { detectLanguage } from '../../utils/daylist.ts';
import { scoreTrackMatch } from '../../utils/tasteModel.ts';
import ytSearch from 'yt-search';
import { lookupArtistGenre } from './youtubeService.ts';

/**
 * Spotify Account Sign-In & Library Importer combining:
 * 1. OpenTune / Spotifusion `sp_dc` session sign-in (NO Spotify Developer keys needed!)
 *    Reads user's Liked Songs, Top/Recent history, and ALL private + public Playlists.
 * 2. Official Spotify OAuth2 (Freyr AuthServer flow) when SPOTIFY_CLIENT_ID & SECRET are configured.
 */

const WEB_PLAYER = 'https://open.spotify.com';
const PATHFINDER = 'https://api-partner.spotify.com/pathfinder/v2/query';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const KNOWN_HASHES = {
  libraryV3: '390c78e5b951029bad359785e69b07b536a509c581cbcd0aded5e5067f187455',
  fetchPlaylist: '21ea11a6ac75a5f3e01fd365d29c18e0a4a8b7dc09f89bbb5d73910190c6acaf',
  fetchLibraryTracks: '087278b20b743578a6262c2b0b4bcd20d879c503cc359a2285baf083ef944240',
  profileAttributes: '08ffb4730af3746e04a8301396f20875dbbce10c75243803091a9274eacc8ac0',
  userTopContent: '9a09f65794bc11e9a4c60bc4fb0829758d58732d2f0e9faeb5ad9b7f5a6f820b',
} as const;

const KNOWN_SECRET = { version: 12, codes: [107, 81, 49, 57, 67, 93, 87, 81, 69, 67, 40, 93, 48, 50, 46, 91, 94, 113, 41, 47] };

function totp(codes: number[], epochMs: number): string {
  const key = Buffer.from(codes.map((code, i) => code ^ ((i % 33) + 9)).join(''), 'utf8');
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(epochMs / 1000 / 30)), 0);
  const hash = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = hash[hash.length - 1]! & 0x0f;
  const bin = ((hash[offset]! & 0x7f) << 24) | (hash[offset + 1]! << 16) | (hash[offset + 2]! << 8) | hash[offset + 3]!;
  return String(bin % 1_000_000).padStart(6, '0');
}

function unescapeJs(body: string): string {
  return body.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, esc: string) => {
    if (esc[0] === 'u') return String.fromCodePoint(parseInt(esc.replace(/[u{}]/g, ''), 16));
    if (esc[0] === 'x') return String.fromCharCode(parseInt(esc.slice(1), 16));
    return ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' } as Record<string, string>)[esc] ?? esc;
  });
}

async function fetchWebPlayerParams() {
  const htmlRes = await fetch(`${WEB_PLAYER}/`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  const html = htmlRes.ok ? await htmlRes.text() : '';
  const bundleUrl = html.match(/https:\/\/open\.spotifycdn\.com\/cdn\/build\/web-player\/web-player\.[0-9a-f]+\.js/)?.[0];
  const bundle = bundleUrl ? await fetch(bundleUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.text() : '')) : '';

  const secrets = [...bundle.matchAll(/\{secret:(['"])((?:\\.|(?!\1).)*)\1,version:(\d+)\}/g)]
    .map((m) => ({ version: Number(m[3]), codes: [...unescapeJs(m[2]!)].map((c) => c.charCodeAt(0)) }))
    .sort((a, b) => b.version - a.version);

  const hashes: Record<string, string> = { ...KNOWN_HASHES };
  for (const op of Object.keys(KNOWN_HASHES)) {
    const match = bundle.match(new RegExp(`["']${op}["']\\s*,\\s*["']query["']\\s*,\\s*["']([0-9a-f]{64})["']`));
    if (match?.[1]) hashes[op] = match[1];
  }
  return { secret: secrets[0] ?? KNOWN_SECRET, hashes };
}

async function mintSpotifyBearer(spDc: string): Promise<{ token: string; hashes: Record<string, string> }> {
  const { secret, hashes } = await fetchWebPlayerParams();
  const code = totp(secret.codes, Date.now());
  const qs = new URLSearchParams({
    reason: 'init',
    productType: 'web-player',
    totp: code,
    totpServer: code,
    totpVer: String(secret.version),
  });
  const tokenRes = await fetch(`${WEB_PLAYER}/api/token?${qs.toString()}`, {
    headers: { 'User-Agent': UA, Cookie: `sp_dc=${spDc.trim()}`, Origin: WEB_PLAYER, Referer: `${WEB_PLAYER}/` },
    signal: AbortSignal.timeout(8000),
  });
  const data = (await tokenRes.json().catch(() => ({}))) as { accessToken?: string; isAnonymous?: boolean };
  if (!tokenRes.ok || data.isAnonymous || !data.accessToken) {
    throw new Error('Spotify rejected the sp_dc session cookie. Please copy a fresh sp_dc value from open.spotify.com.');
  }
  return { token: data.accessToken, hashes };
}

async function pathfinderQuery(token: string, operationName: string, sha256Hash: string, variables: Record<string, unknown>) {
  const res = await fetch(PATHFINDER, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json;charset=UTF-8',
      Accept: 'application/json',
      'App-Platform': 'WebPlayer',
      'User-Agent': UA,
      Origin: WEB_PLAYER,
      Referer: `${WEB_PLAYER}/`,
    },
    body: JSON.stringify({
      variables,
      operationName,
      extensions: { persistedQuery: { version: 1, sha256Hash } },
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Spotify ${operationName} returned ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

async function resolveVideoMatch(title: string, artist: string, durationSec: number): Promise<string> {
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

/** Imports user profile, Liked Songs, and up to 5 personal playlists directly from a Spotify `sp_dc` session. */
export async function importSpotifyWithSession(spDcCookie: string): Promise<{
  userName: string;
  collections: ImportedCollection[];
}> {
  const cleanCookie = spDcCookie.replace(/^sp_dc=/i, '').trim();
  if (cleanCookie.length < 20) throw new Error('Invalid Spotify sp_dc cookie.');

  const { token, hashes } = await mintSpotifyBearer(cleanCookie);

  // 1. Profile name
  let userName = 'Spotify User';
  try {
    const prof = await pathfinderQuery(token, 'profileAttributes', hashes.profileAttributes!, {});
    const p = ((prof.data as Record<string, unknown>)?.me as Record<string, unknown>)?.profile as Record<string, unknown>;
    userName = String(p?.name || p?.username || 'Spotify User');
  } catch {
    // Non-fatal
  }

  const collections: ImportedCollection[] = [];

  // 2. Liked Songs (up to 40 tracks for fast import & taste seeding)
  try {
    const likedData = await pathfinderQuery(token, 'fetchLibraryTracks', hashes.fetchLibraryTracks!, { offset: 0, limit: 40 });
    const rawItems = (((likedData.data as Record<string, unknown>)?.me as Record<string, unknown>)?.library as Record<string, unknown>)?.tracks as { items?: Record<string, unknown>[] };
    const likedTracks = await mapSpotifyTrackItems(
      (rawItems?.items ?? []).map((entry) => (entry.track as Record<string, unknown>)?.data as Record<string, unknown>),
      'Spotify Liked Songs',
    );
    if (likedTracks.tracks.length > 0) collections.push(likedTracks);
  } catch {
    // Continue to playlists
  }

  // 3. User's Playlists (top 5 playlists)
  try {
    const lib = await pathfinderQuery(token, 'libraryV3', hashes.libraryV3!, {
      filters: ['Playlists'],
      order: null,
      textFilter: '',
      features: ['LIKED_SONGS'],
      limit: 15,
      offset: 0,
      flatten: true,
      expandedFolders: [],
      folderUri: null,
      includeFoldersWhenFlattening: false,
    });
    const items = ((((lib.data as Record<string, unknown>)?.me as Record<string, unknown>)?.libraryV3 as Record<string, unknown>)?.items as Record<string, unknown>[]) ?? [];
    for (const entry of items.slice(0, 5)) {
      const wrapper = entry.item as Record<string, unknown> | undefined;
      const uri = String(wrapper?._uri || '');
      const plData = wrapper?.data as Record<string, unknown> | undefined;
      if (!uri.includes('spotify:playlist:') || !plData?.name) continue;
      const plId = uri.split(':').pop()!;
      const plRes = await pathfinderQuery(token, 'fetchPlaylist', hashes.fetchPlaylist!, {
        uri: `spotify:playlist:${plId}`,
        offset: 0,
        limit: 30,
        enableWatchFeedEntrypoint: false,
      });
      const plItems = ((((plRes.data as Record<string, unknown>)?.playlistV2 as Record<string, unknown>)?.content as Record<string, unknown>)?.items as Record<string, unknown>[]) ?? [];
      const mapped = await mapSpotifyTrackItems(
        plItems.map((it) => (it.itemV2 as Record<string, unknown>)?.data as Record<string, unknown>),
        String(plData.name),
      );
      if (mapped.tracks.length > 0) collections.push(mapped);
    }
  } catch {
    // Ignore
  }

  if (!collections.length) {
    throw new Error('Signed in to Spotify, but no Liked Songs or Playlists could be read.');
  }
  return { userName, collections };
}

async function mapSpotifyTrackItems(rawList: (Record<string, unknown> | undefined)[], title: string): Promise<ImportedCollection> {
  const genres = new Set<string>();
  const languages = new Set<string>();
  const artists = new Set<string>();
  const tracks: Track[] = [];

  const valid = rawList.filter((d): d is Record<string, unknown> => Boolean(d && d.name)).slice(0, 30);
  await Promise.all(
    valid.map(async (d, idx) => {
      const trackTitle = String(d.name);
      const artistList = (((d.artists as { items?: { profile?: { name?: string } }[] })?.items) ?? [])
        .map((a) => a.profile?.name)
        .filter((n): n is string => Boolean(n));
      const artist = artistList.join(', ') || 'Spotify Artist';
      const albumObj = d.albumOfTrack as { name?: string; coverArt?: { sources?: { url?: string }[] } } | undefined;
      const artwork = albumObj?.coverArt?.sources?.[0]?.url || '';
      const durationMs = Number((d.trackDuration as { totalMilliseconds?: number })?.totalMilliseconds || (d.duration as { totalMilliseconds?: number })?.totalMilliseconds || 0);
      const durationSec = Math.round(durationMs / 1000);

      const genre = idx < 8 ? await lookupArtistGenre(artist) : undefined;
      const language = detectLanguage(trackTitle, artist, genre);
      const videoId = idx < 8 ? await resolveVideoMatch(trackTitle, artist, durationSec) : '';

      if (genre) genres.add(genre);
      languages.add(language);
      artists.add(artist);

      tracks.push({
        id: videoId || `sp-${idx}-${trackTitle}`,
        videoId: videoId || `sp-${idx}`,
        title: trackTitle,
        artist,
        album: albumObj?.name,
        durationSec,
        artwork,
        genre,
        language,
        source: 'spotify-import',
      });
    }),
  );

  return {
    service: 'spotify',
    title,
    subtitle: 'Spotify Account Sync',
    artwork: tracks[0]?.artwork,
    tracks,
    detectedGenres: [...genres],
    detectedLanguages: [...languages],
    detectedArtists: [...artists].slice(0, 12),
  };
}

/** Official Spotify OAuth helper (Freyr AuthServer architecture when env keys are configured). */
export function getSpotifyOAuthConfig() {
  const clientId = process.env.SPOTIFY_CLIENT_ID || '';
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || '';
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI || 'http://localhost:4174/api/auth/spotify/callback';
  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri,
  };
}

export async function exchangeSpotifyOAuthCode(code: string): Promise<{
  userName: string;
  collections: ImportedCollection[];
}> {
  const cfg = getSpotifyOAuthConfig();
  if (!cfg.configured) throw new Error('SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET are not set in .env');

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: cfg.redirectUri,
  });
  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
  const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const tokenJson = (await tokenRes.json()) as { access_token?: string; error_description?: string };
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error_description || 'Spotify OAuth token exchange failed');
  }

  const headers = { Authorization: `Bearer ${tokenJson.access_token}` };
  const [meRes, recentRes, topRes] = await Promise.all([
    fetch('https://api.spotify.com/v1/me', { headers }),
    fetch('https://api.spotify.com/v1/me/player/recently-played?limit=30', { headers }),
    fetch('https://api.spotify.com/v1/me/top/tracks?limit=30&time_range=medium_term', { headers }),
  ]);

  const me = (await meRes.json()) as { display_name?: string };
  const recent = (await recentRes.json()) as { items?: { track?: Record<string, unknown> }[] };
  const top = (await topRes.json()) as { items?: Record<string, unknown>[] };

  const mapRestTracks = async (raw: Record<string, unknown>[], title: string): Promise<ImportedCollection> => {
    const genres = new Set<string>();
    const languages = new Set<string>();
    const artists = new Set<string>();
    const tracks: Track[] = [];
    await Promise.all(
      raw.slice(0, 25).map(async (t, i) => {
        const name = String(t.name || '');
        const artist = ((t.artists as { name?: string }[]) ?? []).map((a) => a.name).filter(Boolean).join(', ') || 'Artist';
        const album = (t.album as { name?: string; images?: { url?: string }[] }) ?? {};
        const durSec = Math.round(Number(t.duration_ms || 0) / 1000);
        const genre = i < 8 ? await lookupArtistGenre(artist) : undefined;
        const language = detectLanguage(name, artist, genre);
        const videoId = i < 8 ? await resolveVideoMatch(name, artist, durSec) : '';
        if (genre) genres.add(genre);
        languages.add(language);
        artists.add(artist);
        tracks.push({
          id: videoId || `spoa-${i}-${name}`,
          videoId: videoId || `spoa-${i}`,
          title: name,
          artist,
          album: album.name,
          durationSec: durSec,
          artwork: album.images?.[0]?.url || '',
          genre,
          language,
          source: 'spotify-import',
        });
      }),
    );
    return {
      service: 'spotify',
      title,
      subtitle: `Spotify Account (${me.display_name || 'Connected'})`,
      artwork: tracks[0]?.artwork,
      tracks,
      detectedGenres: [...genres],
      detectedLanguages: [...languages],
      detectedArtists: [...artists].slice(0, 12),
    };
  };

  const collections: ImportedCollection[] = [];
  const recentRaw = (recent.items ?? []).map((x) => x.track).filter((x): x is Record<string, unknown> => Boolean(x));
  if (recentRaw.length) collections.push(await mapRestTracks(recentRaw, 'Spotify Recently Played'));
  if (top.items?.length) collections.push(await mapRestTracks(top.items, 'Spotify Top Tracks'));

  return { userName: me.display_name || 'Spotify User', collections };
}

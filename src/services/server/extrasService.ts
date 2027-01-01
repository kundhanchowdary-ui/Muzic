import type { LyricsResult, RadioStation } from '../../types/music.ts';

function parseLrc(lrc: string): { timeMs: number; text: string }[] {
  const lines: { timeMs: number; text: string }[] = [];
  for (const row of lrc.split('\n')) {
    const match = row.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const text = match[3]?.trim() || '';
    if (Number.isFinite(mins) && Number.isFinite(secs) && text) {
      lines.push({ timeMs: Math.round((mins * 60 + secs) * 1000), text });
    }
  }
  return lines;
}

/** Fetches synced lyrics from LRCLIB (shared open-source lyrics engine in OpenTune & Spotifusion). */
export async function fetchLyrics(title: string, artist: string, durationSec?: number): Promise<LyricsResult> {
  const cleanTitle = title.replace(/\(.*?\)|\[.*?\]|- .*?(remaster|official|audio|video).*/gi, '').trim();
  const cleanArtist = artist.split(/,|&|feat\.?/i)[0]?.trim() || artist;

  const params = new URLSearchParams({
    track_name: cleanTitle || title,
    artist_name: cleanArtist,
  });
  if (durationSec && durationSec > 0) params.set('duration', String(Math.round(durationSec)));

  try {
    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { 'User-Agent': 'Muzic/1.0 (Open-Source Fusion Player)' },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = (await res.json()) as { syncedLyrics?: string; plainLyrics?: string };
      if (data.syncedLyrics) {
        return {
          source: 'LRCLIB (Synced)',
          synced: true,
          lines: parseLrc(data.syncedLyrics),
          plain: data.plainLyrics || data.syncedLyrics,
        };
      }
      if (data.plainLyrics) {
        return { source: 'LRCLIB (Plain)', synced: false, lines: [], plain: data.plainLyrics };
      }
    }

    // Fallback search endpoint
    const searchRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanArtist} ${cleanTitle}`)}`, {
      headers: { 'User-Agent': 'Muzic/1.0 (Open-Source Fusion Player)' },
      signal: AbortSignal.timeout(6000),
    });
    if (searchRes.ok) {
      const hits = (await searchRes.json()) as { syncedLyrics?: string; plainLyrics?: string }[];
      const hit = hits.find((h) => h.syncedLyrics) ?? hits[0];
      if (hit?.syncedLyrics) {
        return { source: 'LRCLIB (Synced)', synced: true, lines: parseLrc(hit.syncedLyrics), plain: hit.plainLyrics || '' };
      }
      if (hit?.plainLyrics) {
        return { source: 'LRCLIB (Plain)', synced: false, lines: [], plain: hit.plainLyrics };
      }
    }
  } catch {
    // Return graceful empty lyrics response
  }

  return { source: 'None', synced: false, lines: [], plain: 'Lyrics not available for this track yet.' };
}

/** Fetches live radio stations from Radio Browser (OpenTune's 50,000+ community directory). */
export async function fetchRadioStations(query = '', tag = ''): Promise<RadioStation[]> {
  const endpoint = query.trim()
    ? `https://de1.api.radio-browser.info/json/stations/byname/${encodeURIComponent(query.trim())}?limit=24&hidebroken=true&order=votes&reverse=true`
    : tag.trim()
      ? `https://de1.api.radio-browser.info/json/stations/bytag/${encodeURIComponent(tag.trim())}?limit=24&hidebroken=true&order=votes&reverse=true`
      : 'https://de1.api.radio-browser.info/json/stations/topvote/24?hidebroken=true';

  const res = await fetch(endpoint, {
    headers: { 'User-Agent': 'Muzic/1.0' },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`Radio Browser returned ${res.status}`);
  const rows = (await res.json()) as Record<string, unknown>[];
  return rows
    .filter((r) => typeof r.url_resolved === 'string' && String(r.url_resolved).startsWith('http'))
    .map((r) => ({
      stationuuid: String(r.stationuuid || r.name),
      name: String(r.name || 'Live Radio'),
      url: String(r.url_resolved || r.url),
      favicon: String(r.favicon || ''),
      country: String(r.country || 'Global'),
      language: String(r.language || ''),
      tags: String(r.tags || ''),
      bitrate: Number(r.bitrate || 128),
    }));
}

/** Validates a public BitChord HTTP lossless add-on manifest URL safely (blocking localhost/private SSRF). */
export async function probeAddonManifest(rawUrl: string): Promise<{ name: string; description?: string; url: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL');
  }
  if (parsed.protocol !== 'https:') throw new Error('Audio add-on URLs must use HTTPS.');
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Private/local network add-on targets are blocked for security.');
  }

  const manifestUrl = parsed.pathname.endsWith('.json') ? parsed.toString() : `${parsed.origin}${parsed.pathname.replace(/\/$/, '')}/manifest.json`;
  const res = await fetch(manifestUrl, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`Manifest check failed (${res.status})`);
  const data = (await res.json()) as { name?: string; description?: string };
  return {
    name: data.name || host,
    description: data.description || 'BitChord HTTP Lossless Add-on',
    url: manifestUrl,
  };
}

import type { DailyMix, PlayRecord, Track } from '../types/music.ts';
import { artistKey, ListenerProfile, scoreCandidate } from './tasteModel.ts';

export type DayPart = 'early morning' | 'morning' | 'afternoon' | 'evening' | 'night' | 'late night';

export interface OnboardingPrefs {
  languages: string[];
  genres: string[];
  artists: string[];
}

export function getDayPart(date = new Date()): DayPart {
  const h = date.getHours();
  if (h >= 5 && h <= 7) return 'early morning';
  if (h >= 8 && h <= 11) return 'morning';
  if (h >= 12 && h <= 15) return 'afternoon';
  if (h >= 16 && h <= 19) return 'evening';
  if (h >= 20 && h <= 23) return 'night';
  return 'late night';
}

export function detectLanguage(title: string, artist = '', genre = ''): string {
  const text = `${title} ${artist} ${genre}`;
  if (/[\u0900-\u097F]/.test(text) || /\b(hindi|bollywood|arijit|shreya|pritam|t-series|jubin|sachin-jigar)\b/i.test(text)) return 'Hindi';
  if (/[\u0A00-\u0A7F]/.test(text) || /\b(punjabi|sidhu|diljit|ap dhillon|karan aujla|shubh)\b/i.test(text)) return 'Punjabi';
  if (/[\u0B80-\u0BFF]/.test(text) || /\b(tamil|anirudh|rahman|kollywood|sai abhyankkar)\b/i.test(text)) return 'Tamil';
  if (/[\u0C00-\u0C7F]/.test(text) || /\b(telugu|tollywood|thaman|dsp)\b/i.test(text)) return 'Telugu';
  if (/[\uAC00-\uD7AF]/.test(text) || /\b(k-pop|korean|bts|blackpink|newjeans|stray kids)\b/i.test(text)) return 'Korean';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(text) || /\b(j-pop|japanese|anime|yoasobi)\b/i.test(text)) return 'Japanese';
  if (/[\u0600-\u06FF]/.test(text)) return 'Arabic';
  if (/\b(latin|reggaeton|spanish|bad bunny|karol g|feid|peso pluma)\b/i.test(text)) return 'Spanish';
  if (/\b(french|francais|stromae|indila|aya nakamura)\b/i.test(text)) return 'French';
  return 'English';
}

function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function spaceArtists(tracks: readonly Track[]): Track[] {
  const out: Track[] = [];
  const deferred: Track[] = [];
  for (const t of tracks) {
    if (out.length > 0 && artistKey(out.at(-1)!.artist) === artistKey(t.artist)) {
      deferred.push(t);
    } else {
      out.push(t);
      const idx = deferred.findIndex((d) => artistKey(d.artist) !== artistKey(t.artist));
      if (idx >= 0) out.push(...deferred.splice(idx, 1));
    }
  }
  return [...out, ...deferred];
}

/**
 * Generates distinct, NON-OVERLAPPING Daylist, Explore Different Artists, Genre Mixes,
 * Language Radar, and Artist Daily Mixes so different playlists never show the exact same songs.
 */
export function buildDailyMixes(options: {
  history: readonly PlayRecord[];
  liked: readonly Track[];
  discoveryPool: readonly Track[];
  onboarding?: OnboardingPrefs;
  weights?: readonly number[];
  now?: Date;
  discoveryShare?: number;
}): DailyMix[] {
  const nowDate = options.now ?? new Date();
  const nowMs = nowDate.getTime();
  const profile = new ListenerProfile(options.history, options.liked, nowMs);
  const likedIds = new Set(options.liked.map((t) => t.videoId));
  const daySeed = nowDate.getFullYear() * 1000 + Math.floor((nowMs - new Date(nowDate.getFullYear(), 0, 0).getTime()) / 86_400_000);
  const part = getDayPart(nowDate);
  const weekday = nowDate.toLocaleDateString('en-US', { weekday: 'long' });

  // Incorporate onboarding choices as initial taste weights for new users
  for (const g of options.onboarding?.genres ?? []) {
    profile.genreScores.set(g, (profile.genreScores.get(g) ?? 0) + 1.5);
  }
  for (const l of options.onboarding?.languages ?? []) {
    profile.languageScores.set(l, (profile.languageScores.get(l) ?? 0) + 1.5);
  }
  for (const a of options.onboarding?.artists ?? []) {
    const ak = artistKey(a);
    if (ak) profile.artistScores.set(ak, (profile.artistScores.get(ak) ?? 0) + 1.4);
  }

  const byId = new Map<string, Track>();
  for (const t of [...options.discoveryPool, ...options.liked]) {
    if (!t.videoId) continue;
    byId.set(t.videoId, {
      ...t,
      language: t.language || detectLanguage(t.title, t.artist, t.genre),
    });
  }
  for (const r of options.history) {
    if (!byId.has(r.videoId)) {
      byId.set(r.videoId, {
        id: r.videoId,
        videoId: r.videoId,
        title: r.title,
        artist: r.artist,
        album: r.album,
        durationSec: r.durationSec,
        artwork: r.artwork,
        genre: r.genre,
        language: r.language || detectLanguage(r.title, r.artist, r.genre),
        source: 'youtube',
      });
    }
  }

  const allTracks = [...byId.values()];
  if (!allTracks.length) return [];

  const mixes: DailyMix[] = [];
  const usedAcrossMixes = new Set<string>();
  const discoveryRatio = options.discoveryShare ?? 0.35;
  const total = allTracks.length;
  const daylistLimit = total <= 12 ? Math.max(3, Math.floor(total * 0.35)) : Math.min(14, Math.max(5, Math.floor(total * 0.28)));
  const mixLimit = total <= 12 ? Math.max(2, Math.floor(total * 0.3)) : Math.min(12, Math.max(4, Math.floor(total * 0.22)));

  // Reserve top fresh-artist candidates so Explore Different Artists stays unique even on small catalogs
  const freshScored = allTracks
    .filter((t) => !profile.knowsArtist(t.artist))
    .map((t, idx) => ({
      track: t,
      score:
        profile.genreAffinity(t.genre) * 1.4 +
        profile.languageAffinity(t.language) * 1.1 +
        (1 - idx / Math.max(1, total)) * 0.5,
    }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.track);

  const reserveCount = Math.min(4, Math.max(total <= 12 ? 2 : 4, Math.floor(freshScored.length * 0.4)));
  const reservedForExplore = new Set(freshScored.slice(0, reserveCount).map((t) => t.videoId));

  const takeDistinct = (candidates: Track[], limit: number, excludeIds?: ReadonlySet<string>): Track[] => {
    const chosen = candidates
      .filter((t) => !usedAcrossMixes.has(t.videoId) && !excludeIds?.has(t.videoId))
      .slice(0, limit);
    for (const c of chosen) usedAcrossMixes.add(c.videoId);
    return chosen;
  };

  // 1. Dynamic Daylist
  const topGenres = profile.topGenres(2).map((g) => g.name);
  const topLang = profile.topLanguages(1)[0]?.name;
  const partSeed = daySeed * 17 + part.length * 31;

  const scoredForDaylist = allTracks.map((t, idx) => {
    const baseScore = scoreCandidate(t, 1 - idx / Math.max(1, total), profile, likedIds, options.weights);
    const isFresh = !profile.lastPlayed.has(t.videoId);
    const freshBoost = isFresh ? discoveryRatio * 0.45 : 0;
    const recencyPenalty = profile.fatigue(t.videoId) * 0.55;
    return { track: t, score: baseScore + freshBoost - recencyPenalty };
  });

  scoredForDaylist.sort((a, b) => b.score - a.score);
  const daylistTracks = takeDistinct(
    spaceArtists(seededShuffle(scoredForDaylist.slice(0, 26).map((x) => x.track), partSeed)),
    daylistLimit,
    reservedForExplore,
  );
  const daylistGenresText = topGenres.length ? topGenres.join(' & ') : 'Fresh Vibes';

  mixes.push({
    id: `daylist-${part.replace(/\s+/g, '-')}`,
    kind: 'daylist',
    title: `${daylistGenresText} · ${weekday} ${part}`,
    subtitle: `Tailored to your ${topLang ? `${topLang} & ` : ''}listening mood — fresh rotation every few hours`,
    badge: 'DAYLIST',
    accent: '#84ee00',
    tracks: daylistTracks,
    generatedAt: nowMs,
  });

  // 2. Explore Different Artists (different songs & new voices!)
  const explorePool = freshScored.filter((t) => !usedAcrossMixes.has(t.videoId));
  const explorePicked = takeDistinct(
    spaceArtists(seededShuffle(explorePool.length ? explorePool : allTracks, daySeed + 99)),
    mixLimit,
  );
  if (explorePicked.length > 0) {
    mixes.push({
      id: 'explore-different-artists',
      kind: 'discover-artists',
      title: 'Explore Different Artists',
      subtitle: 'Fresh artists in the genres & languages you enjoy',
      badge: 'DISCOVER',
      accent: '#7ed900',
      tracks: explorePicked,
      generatedAt: nowMs,
    });
  }

  // 3. Genre Mixes (distinct songs per genre!)
  profile.topGenres(3).forEach((g, i) => {
    const matching = allTracks.filter((t) => t.genre?.toLowerCase() === g.name.toLowerCase());
    const picked = takeDistinct(spaceArtists(seededShuffle(matching, daySeed + i * 19)), mixLimit);
    if (picked.length >= 2) {
      mixes.push({
        id: `genre-${g.name.toLowerCase()}`,
        kind: 'genre',
        title: `${g.name} Mix`,
        subtitle: `Distinct ${g.name} picks for today`,
        badge: 'GENRE',
        accent: '#6bd600',
        tracks: picked,
        generatedAt: nowMs,
      });
    }
  });

  // 4. Language Radar (distinct songs per language!)
  profile.topLanguages(2).forEach((lang, i) => {
    const matching = allTracks.filter((t) => (t.language || detectLanguage(t.title, t.artist)) === lang.name);
    const picked = takeDistinct(spaceArtists(seededShuffle(matching, daySeed + 51 + i)), mixLimit);
    if (picked.length >= 2) {
      mixes.push({
        id: `lang-${lang.name.toLowerCase()}`,
        kind: 'language',
        title: `${lang.name} Radar`,
        subtitle: `Fresh ${lang.name} songs picked for you`,
        badge: 'LANGUAGE',
        accent: '#3f8200',
        tracks: picked,
        generatedAt: nowMs,
      });
    }
  });

  // 5. Artist Mixes (top favorite / played artists)
  profile.topArtists(2).forEach((art, i) => {
    const own = allTracks.filter((t) => artistKey(t.artist) === art.name);
    const picked = takeDistinct(spaceArtists(seededShuffle(own, daySeed + 71 + i)), Math.min(10, mixLimit));
    if (picked.length >= 1) {
      mixes.push({
        id: `artist-${i}`,
        kind: 'artist',
        title: `${picked[0]!.artist} Mix`,
        subtitle: 'Songs around your favorite artist',
        badge: 'ARTIST MIX',
        accent: '#2f6e00',
        tracks: picked,
        generatedAt: nowMs,
      });
    }
  });

  return mixes;
}

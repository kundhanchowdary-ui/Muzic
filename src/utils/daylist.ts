import type { DailyMix, PlayRecord, Track } from '../types/music.ts';
import { artistKey, ListenerProfile, recencyScore, scoreCandidate } from './tasteModel.ts';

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
  if (/[\u0C00-\u0C7F]/.test(text) || /\b(telugu|tollywood|thaman|dsp|devi sri prasad|sid sriram|ram miriyala|hesam|manisharma|keervaani|ss thaman|pushpa|devara|kalki|guntur kaaram|rrr|salaar)\b/i.test(text)) return 'Telugu';
  if (/[\u0B80-\u0BFF]/.test(text) || /\b(tamil|anirudh|rahman|kollywood|sai abhyankkar|yuvan|harris jayaraj|gv prakash|pradeep kumar)\b/i.test(text)) return 'Tamil';
  if (/[\u0C80-\u0CFF]/.test(text) || /\b(kannada|sandalwood|charan raj|arjun janya|sanjith hegde)\b/i.test(text)) return 'Kannada';
  if (/[\u0D00-\u0D7F]/.test(text) || /\b(malayalam|mollywood|sushin shyam|jakes bejoy|hesham abdul wahab|vineeth sreenivasan)\b/i.test(text)) return 'Malayalam';
  if (/[\u0A00-\u0A7F]/.test(text) || /\b(punjabi|sidhu|diljit|ap dhillon|karan aujla|shubh|gurinder gill|arjandhillon)\b/i.test(text)) return 'Punjabi';
  if (/[\u0900-\u097F]/.test(text) || /\b(hindi|bollywood|arijit|shreya|pritam|t-series|jubin|sachin-jigar|vishal-shekhar|amit trivedi|atif aslam|sunidhi|darshan raval|anuv jain)\b/i.test(text)) return 'Hindi';
  if (/[\u0980-\u09FF]/.test(text) || /\b(bengali|bangla)\b/i.test(text)) return 'Bengali';
  if (/\b(marathi|ajay-atul)\b/i.test(text)) return 'Marathi';
  if (/\b(gujarati)\b/i.test(text)) return 'Gujarati';
  if (/\b(bhojpuri|khesari|pawan singh)\b/i.test(text)) return 'Bhojpuri';
  if (/\b(haryanvi|masoom sharma|sapna)\b/i.test(text)) return 'Haryanvi';
  if (/[\uAC00-\uD7AF]/.test(text) || /\b(k-pop|korean|bts|blackpink|newjeans|stray kids|jungkook|le sserafim|aespa)\b/i.test(text)) return 'Korean';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(text) || /\b(j-pop|japanese|anime|yoasobi|fujii kaze)\b/i.test(text)) return 'Japanese';
  if (/[\u0600-\u06FF]/.test(text) || /\b(arabic|urdu)\b/i.test(text)) return 'Arabic';
  if (/\b(latin|reggaeton|spanish|bad bunny|karol g|feid|peso pluma|rauw alejandro|shakira)\b/i.test(text)) return 'Spanish';
  if (/\b(french|francais|stromae|indila|aya nakamura)\b/i.test(text)) return 'French';
  if (/\b(afrobeats|burna boy|rema|wizkid|tems|asake)\b/i.test(text)) return 'Swahili';
  return 'English';
}

function normalizeLang(lang?: string): string {
  if (!lang) return '';
  const trimmed = lang.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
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
 * Spotify-grade daily recommendation & mix engine:
 * - Strictly respects selected onboarding languages when enough matching tracks exist (never floods Telugu users with English!)
 * - Strongly prioritizes latest releases (2024-2027) in Daylist, New & Fresh, and Language/Genre mixes
 * - Separates older pre-2020 songs into Throwback & Rediscover
 * - Zero duplicate tracks across mixes + rotates daily and on manual Shuffle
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
  const nowYear = nowDate.getFullYear();
  const profile = new ListenerProfile(options.history, options.liked, nowMs);
  const likedIds = new Set(options.liked.map((t) => t.videoId));
  const daySeed = nowYear * 1000 + Math.floor((nowMs - new Date(nowYear, 0, 0).getTime()) / 86_400_000);
  const part = getDayPart(nowDate);
  const weekday = nowDate.toLocaleDateString('en-US', { weekday: 'long' });

  const chosenLangs = new Set((options.onboarding?.languages ?? []).map(normalizeLang).filter(Boolean));
  const chosenGenres = (options.onboarding?.genres ?? []).map((g) => g.trim()).filter(Boolean);
  const chosenArtists = (options.onboarding?.artists ?? []).map((a) => a.trim()).filter(Boolean);

  for (const g of chosenGenres) profile.genreScores.set(g, (profile.genreScores.get(g) ?? 0) + 2.4);
  for (const l of chosenLangs) profile.languageScores.set(l, (profile.languageScores.get(l) ?? 0) + 3.0);
  for (const a of chosenArtists) {
    const ak = artistKey(a);
    if (ak) profile.artistScores.set(ak, (profile.artistScores.get(ak) ?? 0) + 2.8);
  }

  const byId = new Map<string, Track>();
  for (const t of [...options.discoveryPool, ...options.liked]) {
    if (!t.videoId) continue;
    const lang = normalizeLang(t.language) || detectLanguage(t.title, t.artist, t.genre);
    byId.set(t.videoId, { ...t, language: lang });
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
        language: normalizeLang(r.language) || detectLanguage(r.title, r.artist, r.genre),
        source: 'youtube',
      });
    }
  }

  const rawAll = [...byId.values()];
  if (!rawAll.length) return [];

  // Hard language affinity gate: if user picked languages and we have >= 8 matching tracks, keep mixes strictly aligned!
  const langMatched = chosenLangs.size > 0
    ? rawAll.filter((t) => chosenLangs.has(normalizeLang(t.language)))
    : rawAll;
  const allTracks = langMatched.length >= 8 ? langMatched : rawAll;

  const mixes: DailyMix[] = [];
  const usedAcrossMixes = new Set<string>();
  const discoveryRatio = options.discoveryShare ?? 0.35;
  const total = allTracks.length;
  const daylistLimit = total <= 18
    ? Math.max(3, Math.floor(total * 0.28))
    : Math.min(22, Math.max(6, Math.floor(total * 0.25)));
  const mixLimit = total <= 18
    ? Math.max(2, Math.floor(total * 0.18))
    : Math.min(15, Math.max(4, Math.floor(total * 0.15)));

  const freshFirst = (tracks: Track[]) =>
    [...tracks].sort((a, b) => recencyScore(b.year, nowYear) - recencyScore(a.year, nowYear) || (b.playCount ?? 0) - (a.playCount ?? 0));

  const freshScored = allTracks
    .filter((t) => !profile.knowsArtist(t.artist))
    .map((t, idx) => ({
      track: t,
      score:
        profile.genreAffinity(t.genre) * 1.4 +
        profile.languageAffinity(t.language) * 1.8 +
        recencyScore(t.year, nowYear) * 1.4 +
        (1 - idx / Math.max(1, total)) * 0.4,
    }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.track);

  const reserveCount = Math.min(5, Math.max(total <= 12 ? 2 : 3, Math.floor(freshScored.length * 0.25)));
  const reservedForExplore = new Set(freshScored.slice(0, reserveCount).map((t) => t.videoId));

  const takeDistinct = (candidates: Track[], limit: number, excludeIds?: ReadonlySet<string>): Track[] => {
    const chosen = candidates
      .filter((t) => !usedAcrossMixes.has(t.videoId) && !excludeIds?.has(t.videoId))
      .slice(0, limit);
    for (const c of chosen) usedAcrossMixes.add(c.videoId);
    return chosen;
  };

  // 1. Dynamic Daylist (latest + personalized + time-of-day rotating!)
  const topGenres = profile.topGenres(2).map((g) => g.name);
  const topLang = [...chosenLangs][0] || profile.topLanguages(1)[0]?.name;
  const partSeed = daySeed * 17 + part.length * 31;

  const scoredForDaylist = allTracks.map((t, idx) => {
    const baseScore = scoreCandidate(t, 1 - idx / Math.max(1, total), profile, likedIds, options.weights);
    const isFresh = !profile.lastPlayed.has(t.videoId);
    const freshBoost = isFresh ? discoveryRatio * 0.45 : 0;
    const latestBoost = recencyScore(t.year, nowYear) * 0.65;
    const langBoost = chosenLangs.has(normalizeLang(t.language)) ? 0.55 : 0;
    const recencyPenalty = profile.fatigue(t.videoId) * 0.55;
    return { track: t, score: baseScore + freshBoost + latestBoost + langBoost - recencyPenalty };
  });

  scoredForDaylist.sort((a, b) => b.score - a.score);
  const daylistTracks = takeDistinct(
    spaceArtists(seededShuffle(scoredForDaylist.slice(0, Math.min(40, scoredForDaylist.length)).map((x) => x.track), partSeed)),
    daylistLimit,
    reservedForExplore,
  );
  const daylistGenresText = topGenres.length ? topGenres.join(' & ') : 'Fresh Vibes';

  mixes.push({
    id: `daylist-${part.replace(/\s+/g, '-')}`,
    kind: 'daylist',
    title: `${topLang ? `${topLang} ` : ''}${daylistGenresText} · ${weekday} ${part}`,
    subtitle: `Updated daily for your ${topLang ? `${topLang} · ` : ''}taste profile (latest songs prioritized)`,
    badge: 'DAYLIST',
    accent: '#84ee00',
    tracks: daylistTracks,
    generatedAt: nowMs,
  });

  // 2. Explore Different Artists (different fresh voices in your language/genre!)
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
      subtitle: 'New artists in the languages & genres you chose',
      badge: 'DISCOVER',
      accent: '#7ed900',
      tracks: explorePicked,
      generatedAt: nowMs,
    });
  }

  // 3. Genre Mixes (prioritized before generic shelves so every chosen genre gets its own Mix!)
  profile.topGenres(3).forEach((g, i) => {
    const tokens = g.name.toLowerCase().split(/[\s/&]+/).filter((w) => w.length >= 2);
    const matching = freshFirst(
      allTracks.filter((t) => {
        const hay = `${t.genre || ''} ${t.title} ${t.album || ''}`.toLowerCase();
        return tokens.some((tok) => hay.includes(tok));
      }),
    );
    const picked = takeDistinct(spaceArtists(seededShuffle(matching, daySeed + i * 19)), mixLimit);
    if (picked.length >= 2) {
      mixes.push({
        id: `genre-${g.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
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

  // 4. New & Fresh For You (strictly latest 2024-2027 releases!)
  const latestPool = freshFirst(allTracks.filter((t) => !t.year || t.year >= nowYear - 3));
  const newPicked = takeDistinct(spaceArtists(seededShuffle(latestPool.slice(0, 30), daySeed + 13)), mixLimit);
  if (newPicked.length >= 2) {
    mixes.push({
      id: 'new-and-fresh',
      kind: 'repeat',
      title: `New & Fresh ${topLang ? `${topLang} ` : ''}Hits`,
      subtitle: 'Brand-new and recent releases matching your profile',
      badge: 'LATEST',
      accent: '#9bff26',
      tracks: newPicked,
      generatedAt: nowMs,
    });
  }

  // 5. Language Radar (one dedicated mix per selected/top language!)
  const radarLangs = chosenLangs.size > 0
    ? [...chosenLangs].slice(0, 3)
    : profile.topLanguages(2).map((l) => l.name);
  radarLangs.forEach((lang, i) => {
    const matching = freshFirst(rawAll.filter((t) => normalizeLang(t.language) === normalizeLang(lang)));
    const picked = takeDistinct(spaceArtists(seededShuffle(matching, daySeed + 51 + i)), mixLimit);
    if (picked.length >= 2) {
      mixes.push({
        id: `lang-${lang.toLowerCase()}`,
        kind: 'language',
        title: `${lang} Radar`,
        subtitle: `Latest ${lang} hits updated daily`,
        badge: 'LANGUAGE',
        accent: '#3f8200',
        tracks: picked,
        generatedAt: nowMs,
      });
    }
  });

  // 6. Artist Mixes (favorite / most-played artists)
  profile.topArtists(3).forEach((art, i) => {
    const own = freshFirst(rawAll.filter((t) => artistKey(t.artist) === art.name));
    const picked = takeDistinct(spaceArtists(seededShuffle(own, daySeed + 71 + i)), Math.min(12, mixLimit));
    if (picked.length >= 1) {
      mixes.push({
        id: `artist-${i}`,
        kind: 'artist',
        title: `${picked[0]!.artist} Mix`,
        subtitle: 'Latest & top songs from your favorite artist',
        badge: 'ARTIST MIX',
        accent: '#2f6e00',
        tracks: picked,
        generatedAt: nowMs,
      });
    }
  });

  // 7. Throwback & Rediscover (keeps older classics cleanly separated from fresh feeds!)
  const classics = rawAll.filter((t) => t.year && t.year > 1950 && t.year < nowYear - 6 && (!chosenLangs.size || chosenLangs.has(normalizeLang(t.language))));
  const classicPicked = takeDistinct(spaceArtists(seededShuffle(classics, daySeed + 137)), Math.min(14, mixLimit));
  if (classicPicked.length >= 2) {
    mixes.push({
      id: 'throwback-rediscover',
      kind: 'rediscover',
      title: 'Throwback & Classics',
      subtitle: 'Timeless favorites separated from your latest mixes',
      badge: 'CLASSICS',
      accent: '#1d4d80',
      tracks: classicPicked,
      generatedAt: nowMs,
    });
  }

  return mixes;
}

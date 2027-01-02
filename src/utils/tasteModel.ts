import type { PlayRecord, Track } from '../types/music.ts';

export const SKIP_MS = 25_000;
export const PROFILE_HALF_LIFE_MS = 45 * 24 * 60 * 60_000;
export const FATIGUE_MS = 8 * 60 * 60_000;
export const REPEAT_WITHIN_MS = 6 * 60 * 60_000;
export const MIN_DISCOVERY = 0.15;
export const DEFAULT_DISCOVERY = 0.35;
export const MAX_DISCOVERY = 0.6;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const normalize = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\p{L}\p{N}]+/gu, ' ')
    .trim();

export function artistKey(artist: string): string {
  const first = artist.split(/,|&|feat\.?|ft\.?/i)[0] ?? artist;
  return normalize(first);
}

/**
 * Spotifusion / BitChord inspired track matcher: compares title, primary artist,
 * and duration to prevent mismatched live/remix/cover hits.
 */
export function scoreTrackMatch(
  targetTitle: string,
  targetArtist: string,
  targetDurationSec: number,
  candidateTitle: string,
  candidateArtist: string,
  candidateDurationSec: number,
): number {
  const tTitle = normalize(targetTitle.replace(/\(.*?\)|\[.*?\]|- .*?(remaster|deluxe|version).*/gi, ''));
  const cTitle = normalize(candidateTitle.replace(/\(.*?\)|\[.*?\]|- .*?(remaster|deluxe|version).*/gi, ''));
  const tArtist = artistKey(targetArtist);
  const cArtist = artistKey(candidateArtist);

  let score = 0;
  if (tTitle && cTitle === tTitle) score += 0.5;
  else if (tTitle && (cTitle.includes(tTitle) || tTitle.includes(cTitle))) score += 0.35;

  if (tArtist && cArtist === tArtist) score += 0.35;
  else if (tArtist && (cArtist.includes(tArtist) || tArtist.includes(cArtist))) score += 0.2;

  if (targetDurationSec > 0 && candidateDurationSec > 0) {
    const diff = Math.abs(targetDurationSec - candidateDurationSec);
    if (diff <= 3) score += 0.15;
    else if (diff <= 10) score += 0.08;
    else if (diff > 35) score -= 0.25;
  }

  return clamp(score, 0, 1);
}

export interface HabitRates {
  fresh: number;
  known: number;
}

/** Adaptive discovery ratio (ported from OpenTune ListeningHabits). */
export function computeDiscoveryShare(rates: HabitRates): number {
  const ratio = (rates.fresh + 0.1) / (rates.known + 0.1);
  const baseline = (0.5 + 0.1) / (0.7 + 0.1);
  return clamp((DEFAULT_DISCOVERY * ratio) / baseline, MIN_DISCOVERY, MAX_DISCOVERY);
}

export function updateHabitRates(rates: HabitRates, familiarArtist: boolean, playedThrough: boolean): HabitRates {
  const rate = 0.04;
  const target = playedThrough ? 1 : 0;
  return familiarArtist
    ? { ...rates, known: clamp(rates.known + rate * (target - rates.known), 0, 1) }
    : { ...rates, fresh: clamp(rates.fresh + rate * (target - rates.fresh), 0, 1) };
}

export class ListenerProfile {
  readonly now: number;
  readonly artistScores = new Map<string, number>();
  readonly genreScores = new Map<string, number>();
  readonly languageScores = new Map<string, number>();
  readonly songScores = new Map<string, number>();
  readonly lastPlayed = new Map<string, number>();
  readonly artistByPart = new Map<string, number[]>();
  readonly partTotals = [0, 0, 0, 0];
  readonly likedArtists = new Map<string, number>();
  readonly maxArtistScore: number;
  readonly maxGenreScore: number;
  readonly maxLanguageScore: number;

  constructor(records: readonly PlayRecord[], likedTracks: readonly Track[] = [], now = Date.now()) {
    this.now = now;
    for (const r of records) {
      const age = Math.max(0, now - r.playedAt);
      const decay = 0.5 ** (age / PROFILE_HALF_LIFE_MS);
      const lenMs = r.durationSec > 0 ? r.durationSec * 1000 : 180_000;
      const engagement = r.skipped || (r.listenedMs > 0 && r.listenedMs < SKIP_MS)
        ? -0.5
        : 0.35 + clamp(r.listenedMs / lenMs, 0, 1);

      const ak = artistKey(r.artist);
      if (ak) {
        this.artistScores.set(ak, (this.artistScores.get(ak) ?? 0) + decay * engagement);
        if (engagement > 0) {
          const part = Math.floor(new Date(r.playedAt).getHours() / 6) % 4;
          const arr = this.artistByPart.get(ak) ?? [0, 0, 0, 0];
          arr[part] = (arr[part] ?? 0) + decay;
          this.artistByPart.set(ak, arr);
          this.partTotals[part] = (this.partTotals[part] ?? 0) + decay;
        }
      }

      if (r.genre) {
        const g = r.genre.trim();
        if (g) this.genreScores.set(g, (this.genreScores.get(g) ?? 0) + decay * engagement);
      }

      if (r.language) {
        const l = r.language.trim();
        if (l) this.languageScores.set(l, (this.languageScores.get(l) ?? 0) + decay * engagement);
      }

      this.songScores.set(r.videoId, (this.songScores.get(r.videoId) ?? 0) + decay * engagement);
      if (r.playedAt > (this.lastPlayed.get(r.videoId) ?? -Infinity)) {
        this.lastPlayed.set(r.videoId, r.playedAt);
      }
    }

    for (const t of likedTracks) {
      const ak = artistKey(t.artist);
      if (ak) {
        this.likedArtists.set(ak, (this.likedArtists.get(ak) ?? 0) + 1);
        this.artistScores.set(ak, (this.artistScores.get(ak) ?? 0) + 1.2);
      }
      if (t.genre) this.genreScores.set(t.genre, (this.genreScores.get(t.genre) ?? 0) + 1.4);
      if (t.language) this.languageScores.set(t.language, (this.languageScores.get(t.language) ?? 0) + 1.4);
    }

    this.maxArtistScore = Math.max(0, ...this.artistScores.values());
    this.maxGenreScore = Math.max(0, ...this.genreScores.values());
    this.maxLanguageScore = Math.max(0, ...this.languageScores.values());
  }

  knowsArtist(artist: string): boolean {
    return (this.artistScores.get(artistKey(artist)) ?? 0) > 0;
  }

  artistAffinity(artist: string): number {
    const raw = Math.max(0, this.artistScores.get(artistKey(artist)) ?? 0);
    return this.maxArtistScore <= 1e-9 ? 0 : clamp(Math.log1p(raw) / Math.log1p(this.maxArtistScore), 0, 1);
  }

  genreAffinity(genre?: string): number {
    if (!genre) return 0;
    const target = genre.trim().toLowerCase();
    let raw = Math.max(0, this.genreScores.get(genre.trim()) ?? 0);
    if (raw === 0 && target) {
      for (const [k, v] of this.genreScores.entries()) {
        if (v <= 0) continue;
        const tokens = k.toLowerCase().split(/[\s/&]+/).filter((w) => w.length >= 2);
        if (tokens.some((tok) => target.includes(tok) || tok.includes(target))) {
          raw = Math.max(raw, v);
        }
      }
    }
    return this.maxGenreScore <= 1e-9 ? 0 : clamp(Math.log1p(raw) / Math.log1p(this.maxGenreScore), 0, 1);
  }

  languageAffinity(language?: string): number {
    if (!language) return 0;
    const raw = Math.max(0, this.languageScores.get(language.trim()) ?? 0);
    return this.maxLanguageScore <= 1e-9 ? 0 : clamp(Math.log1p(raw) / Math.log1p(this.maxLanguageScore), 0, 1);
  }

  fatigue(videoId: string): number {
    const last = this.lastPlayed.get(videoId);
    if (last == null) return 0;
    return Math.exp(-Math.max(0, this.now - last) / FATIGUE_MS);
  }

  timeOfDayLift(artist: string): number {
    const parts = this.artistByPart.get(artistKey(artist));
    if (!parts) return 0;
    const total = parts.reduce((a, b) => a + b, 0);
    const all = this.partTotals.reduce((a, b) => a + b, 0);
    if (total < 2 || all <= 0) return 0;
    const part = Math.floor(new Date(this.now).getHours() / 6) % 4;
    return clamp(((parts[part] ?? 0) / total - (this.partTotals[part] ?? 0) / all) * 2, -1, 1);
  }

  topGenres(limit = 5): { name: string; score: number }[] {
    return [...this.genreScores.entries()]
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([name, score]) => ({ name, score }));
  }

  topLanguages(limit = 4): { name: string; score: number }[] {
    return [...this.languageScores.entries()]
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([name, score]) => ({ name, score }));
  }

  topArtists(limit = 6): { name: string; score: number }[] {
    return [...this.artistScores.entries()]
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([name, score]) => ({ name, score }));
  }
}

export function recencyScore(year?: number, nowYear = new Date().getFullYear()): number {
  if (!year || !Number.isFinite(year) || year < 1950) return 0.45;
  const age = Math.max(0, nowYear - year);
  if (age <= 1) return 1.0;
  if (age === 2) return 0.85;
  if (age === 3) return 0.68;
  if (age <= 5) return 0.48;
  if (age <= 8) return 0.28;
  return 0.08;
}

export const INITIAL_TASTE_WEIGHTS: readonly number[] = [
  0.2,  // bias
  1.3,  // candidate rank
  1.3,  // artist affinity
  1.5,  // genre affinity
  1.8,  // language affinity (strong personalization)
  0.75, // novel artist bonus
  0.45, // time of day lift
  -1.9, // fatigue (heard recently -> push down for fresh daily rotation)
  -2.2, // negative song score / skip history
  1.3,  // liked song
  1.45, // release freshness (latest 2025-2027 songs prioritized)
];

export function scoreCandidate(
  track: Track,
  rankScore: number,
  profile: ListenerProfile,
  likedIds: ReadonlySet<string>,
  weights: readonly number[] = INITIAL_TASTE_WEIGHTS,
): number {
  const songScore = profile.songScores.get(track.videoId) ?? 0;
  const features = [
    1,
    clamp(rankScore, 0, 1),
    profile.artistAffinity(track.artist),
    profile.genreAffinity(track.genre),
    profile.languageAffinity(track.language),
    profile.knowsArtist(track.artist) ? 0 : 1,
    profile.timeOfDayLift(track.artist),
    profile.fatigue(track.videoId),
    songScore < 0 ? 1 : 0,
    likedIds.has(track.videoId) ? 1 : 0,
    recencyScore(track.year, new Date(profile.now).getFullYear()),
  ];
  let z = 0;
  for (let i = 0; i < features.length; i++) {
    z += (weights[i] ?? 0) * (features[i] ?? 0);
  }
  return 1 / (1 + Math.exp(-z));
}

export function learnWeights(
  weights: readonly number[],
  track: Track,
  playedThrough: boolean,
  profile: ListenerProfile,
  likedIds: ReadonlySet<string>,
): number[] {
  const next = [...weights];
  const songScore = profile.songScores.get(track.videoId) ?? 0;
  const features = [
    1,
    0.5,
    profile.artistAffinity(track.artist),
    profile.genreAffinity(track.genre),
    profile.languageAffinity(track.language),
    profile.knowsArtist(track.artist) ? 0 : 1,
    profile.timeOfDayLift(track.artist),
    profile.fatigue(track.videoId),
    songScore < 0 ? 1 : 0,
    likedIds.has(track.videoId) ? 1 : 0,
    recencyScore(track.year, new Date(profile.now).getFullYear()),
  ];
  let z = 0;
  for (let i = 0; i < features.length; i++) z += (next[i] ?? 0) * (features[i] ?? 0);
  const pred = 1 / (1 + Math.exp(-z));
  const err = (playedThrough ? 1 : 0) - pred;
  const lr = 0.06;
  const l2 = 0.001;
  for (let i = 0; i < features.length; i++) {
    next[i] = (next[i] ?? 0) + lr * (err * (features[i] ?? 0) - l2 * (next[i] ?? 0));
  }
  return next;
}

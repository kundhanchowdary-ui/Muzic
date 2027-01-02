import { describe, expect, it } from 'vitest';
import type { PlayRecord, Track } from '../../src/types/music';
import { buildDailyMixes, detectLanguage, getDayPart, spaceArtists } from '../../src/utils/daylist';
import {
  computeDiscoveryShare,
  INITIAL_TASTE_WEIGHTS,
  learnWeights,
  ListenerProfile,
  scoreTrackMatch,
  updateHabitRates,
} from '../../src/utils/tasteModel';

const makeTrack = (id: string, title: string, artist: string, genre = 'Pop', language = 'English'): Track => ({
  id,
  videoId: id,
  title,
  artist,
  durationSec: 200,
  artwork: '',
  genre,
  language,
  source: 'youtube',
});

describe('Daylist & Taste Intelligence', () => {
  it('detects languages from Unicode scripts and regional hints', () => {
    expect(detectLanguage('तुम ही हो', 'Arijit Singh')).toBe('Hindi');
    expect(detectLanguage('295', 'Sidhu Moose Wala')).toBe('Punjabi');
    expect(detectLanguage('Dynamite', 'BTS', 'K-Pop')).toBe('Korean');
    expect(detectLanguage('Blinding Lights', 'The Weeknd')).toBe('English');
  });

  it('builds dynamic time-of-day Daylist, Genre Mixes, Language Radar, and Explore Different Artists', () => {
    const now = new Date('2026-12-31T21:00:00');
    expect(getDayPart(now)).toBe('night');

    const history: PlayRecord[] = [
      { videoId: 't1', title: 'Song A', artist: 'Arijit Singh', genre: 'Bollywood', language: 'Hindi', artwork: '', durationSec: 200, listenedMs: 195_000, playedAt: now.getTime() - 7_200_000, skipped: false },
      { videoId: 't2', title: 'Song B', artist: 'Arijit Singh', genre: 'Bollywood', language: 'Hindi', artwork: '', durationSec: 200, listenedMs: 195_000, playedAt: now.getTime() - 86_400_000, skipped: false },
      { videoId: 't3', title: 'Song C', artist: 'AP Dhillon', genre: 'Punjabi Pop', language: 'Punjabi', artwork: '', durationSec: 180, listenedMs: 175_000, playedAt: now.getTime() - 90_000_000, skipped: false },
      { videoId: 't4', title: 'Song D', artist: 'Diljit Dosanjh', genre: 'Punjabi Pop', language: 'Punjabi', artwork: '', durationSec: 190, listenedMs: 180_000, playedAt: now.getTime() - 120_000_000, skipped: false },
    ];

    const discoveryPool: Track[] = [
      makeTrack('n1', 'Fresh Hindi Track', 'Jubin Nautiyal', 'Bollywood', 'Hindi'),
      makeTrack('n2', 'Fresh Punjabi Track', 'Karan Aujla', 'Punjabi Pop', 'Punjabi'),
      makeTrack('n3', 'Fresh Indie Track', 'Prateek Kuhad', 'Indie', 'Hindi'),
      makeTrack('n4', 'Fresh Synth Track', 'The Weeknd', 'Pop', 'English'),
    ];

    const mixes = buildDailyMixes({ history, liked: [], discoveryPool, now });
    const daylist = mixes.find((m) => m.kind === 'daylist');
    const exploreArtists = mixes.find((m) => m.kind === 'discover-artists');

    expect(daylist).toBeDefined();
    expect(daylist!.title).toContain('night');
    expect(daylist!.tracks.length).toBeGreaterThan(0);
    expect(exploreArtists).toBeDefined();
    expect(exploreArtists!.tracks.some((t) => t.artist === 'Karan Aujla' || t.artist === 'Jubin Nautiyal')).toBe(true);
  });

  it('prevents consecutive duplicate artists in playlist output', () => {
    const tracks = [
      makeTrack('1', 'A', 'Artist X'),
      makeTrack('2', 'B', 'Artist X'),
      makeTrack('3', 'C', 'Artist Y'),
      makeTrack('4', 'D', 'Artist Z'),
    ];
    const spaced = spaceArtists(tracks);
    expect(spaced[0]!.artist).toBe('Artist X');
    expect(spaced[1]!.artist).not.toBe('Artist X');
  });

  it('updates discovery share and online weights on completions vs skips', () => {
    let rates = { fresh: 0.5, known: 0.7 };
    const start = computeDiscoveryShare(rates);
    rates = updateHabitRates(rates, false, true); // listened through a fresh artist
    rates = updateHabitRates(rates, true, false); // skipped a familiar artist
    expect(computeDiscoveryShare(rates)).toBeGreaterThan(start);

    const profile = new ListenerProfile([], []);
    const updated = learnWeights(INITIAL_TASTE_WEIGHTS, makeTrack('1', 'Track', 'New Artist', 'Indie', 'English'), true, profile, new Set());
    expect(updated[0]).not.toBe(INITIAL_TASTE_WEIGHTS[0]);
  });

  it('scores accurate track matches higher than mismatched covers/durations', () => {
    const exact = scoreTrackMatch('Blinding Lights', 'The Weeknd', 200, 'Blinding Lights', 'The Weeknd', 201);
    const mismatch = scoreTrackMatch('Blinding Lights', 'The Weeknd', 200, 'Blinding Lights (Slowed Remix)', 'Random DJ', 280);
    expect(exact).toBeGreaterThan(0.9);
    expect(mismatch).toBeLessThan(0.5);
  });

  it('builds non-overlapping personalized mixes for new users using onboarding choices', () => {
    const onboarding = {
      languages: ['Hindi', 'Punjabi'],
      genres: ['Bollywood', 'Punjabi Pop'],
      artists: ['Arijit Singh', 'AP Dhillon'],
    };
    const pool: Track[] = [
      makeTrack('h1', 'Tum Hi Ho', 'Arijit Singh', 'Bollywood', 'Hindi'),
      makeTrack('h2', 'Kesariya', 'Arijit Singh', 'Bollywood', 'Hindi'),
      makeTrack('h3', 'Raataan Lambiyan', 'Jubin Nautiyal', 'Bollywood', 'Hindi'),
      makeTrack('h4', 'Apna Bana Le', 'Sachin-Jigar', 'Bollywood', 'Hindi'),
      makeTrack('p1', 'Excuses', 'AP Dhillon', 'Punjabi Pop', 'Punjabi'),
      makeTrack('p2', 'Brown Munde', 'AP Dhillon', 'Punjabi Pop', 'Punjabi'),
      makeTrack('p3', 'Softly', 'Karan Aujla', 'Punjabi Pop', 'Punjabi'),
      makeTrack('p4', 'Lover', 'Diljit Dosanjh', 'Punjabi Pop', 'Punjabi'),
      makeTrack('e1', 'Blinding Lights', 'The Weeknd', 'Pop', 'English'),
      makeTrack('e2', 'Starboy', 'The Weeknd', 'Pop', 'English'),
      makeTrack('e3', 'Levitating', 'Dua Lipa', 'Pop', 'English'),
      makeTrack('e4', 'As It Was', 'Harry Styles', 'Pop', 'English'),
      makeTrack('e5', 'Heat Waves', 'Glass Animals', 'Indie', 'English'),
      makeTrack('e6', 'Believer', 'Imagine Dragons', 'Rock', 'English'),
      makeTrack('h5', 'Channa Mereya', 'Pritam', 'Bollywood', 'Hindi'),
      makeTrack('h6', 'Agar Tum Saath Ho', 'Alka Yagnik', 'Bollywood', 'Hindi'),
      makeTrack('p5', '295', 'Sidhu Moose Wala', 'Punjabi Pop', 'Punjabi'),
      makeTrack('p6', 'Cheques', 'Shubh', 'Punjabi Pop', 'Punjabi'),
    ];

    const mixes = buildDailyMixes({ history: [], liked: [], discoveryPool: pool, onboarding });
    expect(mixes.length).toBeGreaterThanOrEqual(3);

    const seenIds = new Set<string>();
    let overlappingTracks = 0;
    for (const mix of mixes) {
      expect(mix.tracks.length).toBeGreaterThan(0);
      for (const track of mix.tracks) {
        if (seenIds.has(track.videoId)) overlappingTracks += 1;
        seenIds.add(track.videoId);
      }
    }
    expect(overlappingTracks).toBe(0);
    expect(mixes[0]!.tracks.some((t) => t.language === 'Hindi' || t.language === 'Punjabi')).toBe(true);
  });

  it('strictly gates mixes to selected Telugu language and separates classics from latest releases', () => {
    const onboarding = { languages: ['Telugu'], genres: ['Tollywood'], artists: ['Sid Sriram'] };
    const pool: Track[] = [
      ...Array.from({ length: 10 }, (_, i) => ({
        ...makeTrack(`te-${i}`, `Telugu New ${i}`, `Artist ${i}`, 'Tollywood', 'Telugu'),
        year: i < 7 ? 2026 : 2014,
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        ...makeTrack(`en-${i}`, `English Song ${i}`, `PopStar ${i}`, 'Pop', 'English'),
        year: 2026,
      })),
    ];

    const mixes = buildDailyMixes({
      history: [],
      liked: [],
      discoveryPool: pool,
      onboarding,
      now: new Date('2027-01-02T10:00:00'),
    });
    const daylist = mixes.find((m) => m.kind === 'daylist');
    const classics = mixes.find((m) => m.kind === 'rediscover');
    expect(daylist).toBeDefined();
    expect(daylist!.tracks.every((t) => t.language === 'Telugu')).toBe(true);
    expect(classics ? classics.tracks.every((t) => (t.year ?? 0) < 2021) : true).toBe(true);
  });

  it('builds slash-separated Genre Mixes (e.g. Hip-Hop / Rap) cleanly', () => {
    const onboarding = { languages: ['English'], genres: ['Hip-Hop / Rap'], artists: [] };
    const pool: Track[] = [
      ...Array.from({ length: 8 }, (_, i) => ({
        ...makeTrack(`hh-${i}`, `Rap Anthem ${i}`, `MC ${i}`, 'Hip-Hop', 'English'),
        year: 2026,
      })),
      ...Array.from({ length: 6 }, (_, i) => ({
        ...makeTrack(`pop-${i}`, `Pop Cut ${i}`, `Singer ${i}`, 'Pop', 'English'),
        year: 2026,
      })),
    ];
    const mixes = buildDailyMixes({ history: [], liked: [], discoveryPool: pool, onboarding });
    const genreMix = mixes.find((m) => m.kind === 'genre');
    expect(genreMix).toBeDefined();
    expect(genreMix!.title).toContain('Hip-Hop / Rap');
  });
});

import { useEffect, useMemo, useState } from 'react';
import type { AddonSource, ImportedCollection, PlayRecord, StreamQuality, Track, UserPlaylist } from '../types/music';
import { buildDailyMixes, detectLanguage, type OnboardingPrefs } from '../utils/daylist';
import {
  computeDiscoveryShare,
  INITIAL_TASTE_WEIGHTS,
  learnWeights,
  ListenerProfile,
  SKIP_MS,
  updateHabitRates,
  type HabitRates,
} from '../utils/tasteModel';

const STORAGE_KEY = 'muzic:mobile:v3';

interface PersistedState {
  onboardingDone: boolean;
  vinylDefaulted?: boolean;
  onboarding: OnboardingPrefs;
  personalizedPool: Track[];
  offlineTracks: Record<string, Track>;
  playerStyle: 'classic' | 'vinyl' | 'halo';
  quality: StreamQuality;
  history: PlayRecord[];
  liked: Track[];
  playlists: UserPlaylist[];
  addons: AddonSource[];
  weights: number[];
  habits: HabitRates;
  connectedAccounts: {
    spotify: string | null;
    youtube: string | null;
    appleMusic: string | null;
  };
}

const DEFAULT_ADDONS: AddonSource[] = [
  {
    id: 'builtin-ytm',
    name: 'YouTube Music (Zero-Account InnerTube)',
    url: 'internal://ytm',
    enabled: true,
    status: 'ready',
    description: 'Auto-updates with new releases — ANDROID_VR / IOS / YTMUSIC',
  },
  {
    id: 'builtin-saavn',
    name: 'JioSaavn 320 kbps AAC Fallback',
    url: 'internal://jiosaavn',
    enabled: true,
    status: 'ready',
    description: '320 kbps encrypted AAC fallback resolver',
  },
];

const INITIAL_PERSISTED: PersistedState = {
  onboardingDone: false,
  vinylDefaulted: true,
  onboarding: { languages: [], genres: [], artists: [] },
  personalizedPool: [],
  offlineTracks: {},
  playerStyle: 'vinyl',
  quality: 'high',
  history: [],
  liked: [],
  playlists: [],
  addons: DEFAULT_ADDONS,
  weights: [...INITIAL_TASTE_WEIGHTS],
  habits: { fresh: 0.5, known: 0.7 },
  connectedAccounts: { spotify: null, youtube: null, appleMusic: null },
};

function loadPersisted(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PERSISTED;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const mergedWeights = Array.isArray(parsed.weights)
      ? INITIAL_TASTE_WEIGHTS.map((def, i) => (typeof parsed.weights![i] === 'number' ? parsed.weights![i]! : def))
      : [...INITIAL_TASTE_WEIGHTS];
    // Migrate legacy pre-turntable `'classic'` choice once while keeping user history/library
    if (!parsed.vinylDefaulted) {
      return { ...INITIAL_PERSISTED, ...parsed, weights: mergedWeights, playerStyle: 'vinyl', vinylDefaulted: true };
    }
    return { ...INITIAL_PERSISTED, ...parsed, weights: mergedWeights };
  } catch {
    return INITIAL_PERSISTED;
  }
}

export function useMuzicStore(discoveryPool: Track[]) {
  const [data, setData] = useState<PersistedState>(loadPersisted);
  const [mixSeedOffset, setMixSeedOffset] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }, [data]);

  const likedIds = useMemo(() => new Set(data.liked.map((t) => t.videoId)), [data.liked]);
  const offlineIds = useMemo(() => new Set(Object.keys(data.offlineTracks)), [data.offlineTracks]);
  const profile = useMemo(() => new ListenerProfile(data.history, data.liked), [data.history, data.liked]);
  const discoveryShare = useMemo(() => computeDiscoveryShare(data.habits), [data.habits]);

  const dailyMixes = useMemo(() => {
    const combinedPool = [
      ...data.personalizedPool,
      ...discoveryPool,
      ...data.playlists.flatMap((p) => p.tracks),
    ];
    const now = new Date(Date.now() + mixSeedOffset * 3_600_000);
    return buildDailyMixes({
      history: data.history,
      liked: data.liked,
      discoveryPool: combinedPool,
      onboarding: data.onboarding,
      weights: data.weights,
      discoveryShare,
      now,
    });
  }, [data.history, data.liked, data.playlists, data.personalizedPool, data.onboarding, data.weights, discoveryPool, discoveryShare, mixSeedOffset]);

  const saveOnboarding = (prefs: OnboardingPrefs, fetchedTracks: Track[]) => {
    setData((prev) => ({
      ...prev,
      onboardingDone: true,
      onboarding: prefs,
      personalizedPool: fetchedTracks,
    }));
    setMixSeedOffset((n) => n + 1);
  };

  const reopenOnboarding = () => setData((prev) => ({ ...prev, onboardingDone: false }));

  const markOfflineSaved = (track: Track) => {
    setData((prev) => ({
      ...prev,
      offlineTracks: { ...prev.offlineTracks, [track.videoId]: track },
    }));
  };

  const recordOutcome = (track: Track, listenedMs: number, skipped: boolean) => {
    if (listenedMs < 2000) return;
    const isSkip = skipped && listenedMs < SKIP_MS;
    const familiar = profile.knowsArtist(track.artist);
    const enrichedTrack: Track = {
      ...track,
      language: track.language || detectLanguage(track.title, track.artist, track.genre),
    };

    const record: PlayRecord = {
      videoId: enrichedTrack.videoId,
      title: enrichedTrack.title,
      artist: enrichedTrack.artist,
      album: enrichedTrack.album,
      genre: enrichedTrack.genre,
      language: enrichedTrack.language,
      artwork: enrichedTrack.artwork,
      durationSec: enrichedTrack.durationSec,
      listenedMs,
      playedAt: Date.now(),
      skipped: isSkip,
    };

    setData((prev) => ({
      ...prev,
      history: [record, ...prev.history].slice(0, 500),
      weights: learnWeights(prev.weights, enrichedTrack, !isSkip, profile, likedIds),
      habits: updateHabitRates(prev.habits, familiar, !isSkip),
    }));
  };

  const toggleLike = (track: Track) => {
    setData((prev) => {
      const exists = prev.liked.some((t) => t.videoId === track.videoId);
      return {
        ...prev,
        liked: exists ? prev.liked.filter((t) => t.videoId !== track.videoId) : [track, ...prev.liked],
      };
    });
  };

  const importCollections = (collections: ImportedCollection[], accountLabel?: string) => {
    setData((prev) => {
      const newPlaylists: UserPlaylist[] = [];
      const newHistory: PlayRecord[] = [];
      const newLiked = [...prev.liked];
      const existingLikedIds = new Set(newLiked.map((t) => t.videoId));
      let spotifyLabel = prev.connectedAccounts.spotify;
      let youtubeLabel = prev.connectedAccounts.youtube;
      let appleLabel = prev.connectedAccounts.appleMusic;

      collections.forEach((col, cIdx) => {
        if (col.title === 'Spotify Liked Songs') {
          for (const t of col.tracks) {
            if (!existingLikedIds.has(t.videoId)) {
              existingLikedIds.add(t.videoId);
              newLiked.unshift(t);
            }
          }
        }
        newPlaylists.push({
          id: `${col.service}-${Date.now()}-${cIdx}`,
          name: col.title,
          sourceService: col.service === 'csv' ? 'local' : col.service,
          pinned: cIdx === 0,
          createdAt: Date.now(),
          tracks: col.tracks,
        });
        col.tracks.slice(0, 20).forEach((t, i) => {
          newHistory.push({
            videoId: t.videoId,
            title: t.title,
            artist: t.artist,
            album: t.album,
            genre: t.genre,
            language: t.language || detectLanguage(t.title, t.artist, t.genre),
            artwork: t.artwork,
            durationSec: t.durationSec || 180,
            listenedMs: (t.durationSec || 180) * 1000,
            playedAt: Date.now() - (i + 1) * 3_600_000,
            skipped: false,
          });
        });

        if (col.service === 'spotify') spotifyLabel = accountLabel || col.subtitle || 'Connected';
        if (col.service === 'youtube_music') youtubeLabel = accountLabel || col.title;
        if (col.service === 'apple_music') appleLabel = accountLabel || col.title;
      });

      return {
        ...prev,
        liked: newLiked,
        playlists: [...newPlaylists, ...prev.playlists],
        history: [...newHistory, ...prev.history].slice(0, 500),
        connectedAccounts: { spotify: spotifyLabel, youtube: youtubeLabel, appleMusic: appleLabel },
      };
    });
  };

  const togglePinPlaylist = (id: string) => {
    setData((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) => (p.id === id ? { ...p, pinned: !p.pinned } : p)),
    }));
  };

  const createPlaylist = (name: string) => {
    if (!name.trim()) return;
    setData((prev) => ({
      ...prev,
      playlists: [
        { id: `local-${Date.now()}`, name: name.trim(), sourceService: 'local', pinned: false, createdAt: Date.now(), tracks: [] },
        ...prev.playlists,
      ],
    }));
  };

  const addAddon = (addon: AddonSource) => {
    setData((prev) => ({ ...prev, addons: [...prev.addons, addon] }));
  };

  const toggleAddon = (id: string) => {
    setData((prev) => ({
      ...prev,
      addons: prev.addons.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a)),
    }));
  };

  return {
    ...data,
    likedIds,
    offlineIds,
    profile,
    discoveryShare,
    dailyMixes,
    saveOnboarding,
    reopenOnboarding,
    markOfflineSaved,
    recordOutcome,
    toggleLike,
    importCollection: (col: ImportedCollection) => importCollections([col]),
    importCollections,
    togglePinPlaylist,
    createPlaylist,
    addAddon,
    toggleAddon,
    setPlayerStyle: (playerStyle: PersistedState['playerStyle']) => setData((prev) => ({ ...prev, playerStyle })),
    setQuality: (quality: StreamQuality) => setData((prev) => ({ ...prev, quality })),
    refreshDaylist: () => setMixSeedOffset((n) => n + 1),
  };
}

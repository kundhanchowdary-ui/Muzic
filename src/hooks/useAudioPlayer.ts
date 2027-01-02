import { useEffect, useRef, useState } from 'react';
import type { AudioRemixMode, Track } from '../types/music';
import { api } from '../services/api';

export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0],
  'Bass Boost': [6, 4, 0, -1, 1],
  'Vocal Clarity': [-2, 0, 4, 3, 1],
  'Late Night': [3, 1, 2, -2, -3],
  Electronic: [5, 2, -1, 3, 5],
};

export interface PlayerState {
  current: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  remix: AudioRemixMode;
  eqGains: number[];
  error: string | null;
}

export function useAudioPlayer(onTrackOutcome: (track: Track, listenedMs: number, skipped: boolean) => void) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const pannerRef = useRef<StereoPannerNode | null>(null);
  const startedAtRef = useRef<number>(0);
  const lastTrackRef = useRef<Track | null>(null);

  const [state, setState] = useState<PlayerState>({
    current: null,
    queue: [],
    queueIndex: -1,
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
    volume: 0.85,
    shuffle: false,
    repeat: 'off',
    remix: 'normal',
    eqGains: [0, 0, 0, 0, 0],
    error: null,
  });

  // Initialize <audio> once
  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onTime = () => setState((s) => ({ ...s, currentTime: audio.currentTime, duration: Number.isFinite(audio.duration) ? audio.duration : s.current?.durationSec || 0 }));
    const onPlay = () => setState((s) => ({ ...s, isPlaying: true, isBuffering: false, error: null }));
    const onPause = () => setState((s) => ({ ...s, isPlaying: false }));
    const onWaiting = () => setState((s) => ({ ...s, isBuffering: true }));
    const onCanPlay = () => setState((s) => ({ ...s, isBuffering: false }));
    const onError = () => {
      const cur = lastTrackRef.current;
      // Fallback transparently to 30s preview if primary stream fails
      if (cur?.previewUrl && audio.src !== cur.previewUrl) {
        audio.removeAttribute('crossOrigin');
        audio.src = cur.previewUrl;
        void audio.play().catch(() => {});
        return;
      }
      setState((s) => ({
        ...s,
        isPlaying: false,
        isBuffering: false,
        error: 'Stream unavailable on this host — trying preview or switch track.',
      }));
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('playing', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('playing', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('error', onError);
    };
  }, []);

  // Wire Web Audio API EQ + 8D spatial oscillator
  const ensureAudioGraph = () => {
    const audio = audioRef.current;
    if (!audio || audioCtxRef.current) return;
    try {
      const ctx = new AudioContext();
      const src = ctx.createMediaElementSource(audio);
      const freqs = [60, 230, 910, 3600, 14000];
      const filters = freqs.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === freqs.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.gain.value = state.eqGains[idx] ?? 0;
        return f;
      });
      const panner = ctx.createStereoPanner();
      src.connect(filters[0]!);
      for (let i = 0; i < filters.length - 1; i++) filters[i]!.connect(filters[i + 1]!);
      filters.at(-1)!.connect(panner);
      panner.connect(ctx.destination);
      audioCtxRef.current = ctx;
      filtersRef.current = filters;
      pannerRef.current = panner;
    } catch {
      // Some browsers restrict MediaElementAudioSource on cross-origin radio streams; plain audio keeps playing
    }
  };

  // Apply remix mode (Slowed + Reverb / Nightcore / 8D / Bass Boost) & EQ gains
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = state.volume;

    if (state.remix === 'slowed-reverb') {
      audio.playbackRate = 0.85;
      audio.preservesPitch = false;
    } else if (state.remix === 'nightcore') {
      audio.playbackRate = 1.22;
      audio.preservesPitch = false;
    } else {
      audio.playbackRate = 1.0;
      audio.preservesPitch = true;
    }

    filtersRef.current.forEach((f, idx) => {
      const boost = state.remix === 'bass-boost' && idx === 0 ? 7 : 0;
      f.gain.value = (state.eqGains[idx] ?? 0) + boost;
    });

    if (state.remix !== '8d-spatial') {
      if (pannerRef.current) pannerRef.current.pan.value = 0;
      return;
    }

    let raf = 0;
    const tick = (t: number) => {
      if (pannerRef.current) pannerRef.current.pan.value = Math.sin(t / 1200) * 0.85;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [state.volume, state.remix, state.eqGains]);

  const recordOutcomeIfAny = (skipped: boolean) => {
    const prev = lastTrackRef.current;
    if (prev && startedAtRef.current > 0) {
      const listenedMs = Math.max(0, Date.now() - startedAtRef.current);
      onTrackOutcome(prev, listenedMs, skipped);
    }
  };

  const playTrack = (track: Track, newQueue?: Track[], index?: number) => {
    recordOutcomeIfAny(true);
    const streamUrl = api.streamUrl(track);
    if (streamUrl.startsWith('/')) {
      audioRef.current?.setAttribute('crossOrigin', 'anonymous');
      ensureAudioGraph();
      if (audioCtxRef.current?.state === 'suspended') void audioCtxRef.current.resume().catch(() => {});
    } else {
      audioRef.current?.removeAttribute('crossOrigin');
    }

    const audio = audioRef.current;
    if (!audio) return;

    lastTrackRef.current = track;
    startedAtRef.current = Date.now();

    const queue = newQueue ?? (state.queue.some((q) => q.videoId === track.videoId) ? state.queue : [track, ...state.queue]);
    const queueIndex = index ?? queue.findIndex((q) => q.videoId === track.videoId);

    setState((s) => ({
      ...s,
      current: track,
      queue,
      queueIndex,
      isBuffering: true,
      currentTime: 0,
      duration: track.durationSec || 0,
      error: null,
    }));

    audio.src = streamUrl;
    void audio.play().catch(() => {
      setState((s) => ({ ...s, isBuffering: false }));
    });
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !state.current) return;
    if (audioCtxRef.current?.state === 'suspended') void audioCtxRef.current.resume().catch(() => {});
    if (audio.paused) void audio.play().catch(() => {});
    else audio.pause();
  };

  const next = () => {
    if (!state.queue.length) return;
    let nextIdx = state.queueIndex + 1;
    if (state.shuffle && state.queue.length > 1) {
      nextIdx = Math.floor(Math.random() * state.queue.length);
    } else if (nextIdx >= state.queue.length) {
      if (state.repeat === 'all') nextIdx = 0;
      else return;
    }
    const target = state.queue[nextIdx];
    if (target) playTrack(target, state.queue, nextIdx);
  };

  const prev = () => {
    if (!state.queue.length) return;
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    const prevIdx = state.queueIndex > 0 ? state.queueIndex - 1 : state.queue.length - 1;
    const target = state.queue[prevIdx];
    if (target) playTrack(target, state.queue, prevIdx);
  };

  // Auto-advance on track end
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const handleEnd = () => {
      recordOutcomeIfAny(false);
      startedAtRef.current = 0;
      if (state.repeat === 'one') {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
        return;
      }
      next();
    };
    audio.addEventListener('ended', handleEnd);
    return () => audio.removeEventListener('ended', handleEnd);
  });

  const seek = (sec: number) => {
    if (audioRef.current) audioRef.current.currentTime = sec;
  };

  const addToQueue = (track: Track) => {
    setState((s) => ({
      ...s,
      queue: s.queue.some((t) => t.videoId === track.videoId) ? s.queue : [...s.queue, track],
    }));
  };

  const removeFromQueue = (idx: number) => {
    setState((s) => {
      const nextQueue = s.queue.filter((_, i) => i !== idx);
      const nextIndex = idx < s.queueIndex ? s.queueIndex - 1 : s.queueIndex;
      return { ...s, queue: nextQueue, queueIndex: Math.min(nextIndex, nextQueue.length - 1) };
    });
  };

  const moveInQueue = (fromIdx: number, toIdx: number) => {
    setState((s) => {
      if (toIdx < 0 || toIdx >= s.queue.length) return s;
      const copy = [...s.queue];
      const [item] = copy.splice(fromIdx, 1);
      if (!item) return s;
      copy.splice(toIdx, 0, item);
      const currentIdx = s.current ? copy.findIndex((t) => t.videoId === s.current!.videoId) : s.queueIndex;
      return { ...s, queue: copy, queueIndex: currentIdx };
    });
  };

  const latestControlsRef = useRef({
    play: () => {},
    pause: () => {},
    next: () => {},
    prev: () => {},
    seek: (_sec: number) => {},
  });
  latestControlsRef.current = {
    play: () => {
      if (audioCtxRef.current?.state === 'suspended') void audioCtxRef.current.resume().catch(() => {});
      void audioRef.current?.play().catch(() => {});
    },
    pause: () => audioRef.current?.pause(),
    next,
    prev,
    seek,
  };

  // Register native Android MediaSession notification bridge & Web MediaSession lock-screen controls
  useEffect(() => {
    window.__muzicMediaCmd = (cmd: string) => {
      if (cmd === 'play') latestControlsRef.current.play();
      else if (cmd === 'pause') latestControlsRef.current.pause();
      else if (cmd === 'next') latestControlsRef.current.next();
      else if (cmd === 'prev') latestControlsRef.current.prev();
      else if (cmd.startsWith('seek:')) {
        const ms = Number(cmd.slice(5));
        if (Number.isFinite(ms)) latestControlsRef.current.seek(ms / 1000);
      }
    };
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => latestControlsRef.current.play());
        navigator.mediaSession.setActionHandler('pause', () => latestControlsRef.current.pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => latestControlsRef.current.next());
        navigator.mediaSession.setActionHandler('previoustrack', () => latestControlsRef.current.prev());
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details.seekTime != null) latestControlsRef.current.seek(details.seekTime);
        });
      } catch {
      }
    }
    return () => {
      delete window.__muzicMediaCmd;
    };
  }, []);

  useEffect(() => {
    const cur = state.current;
    if (!cur) {
      window.MuzicNative?.clearPlayback();
      return;
    }
    const durMs = Math.round((state.duration || cur.durationSec || 0) * 1000);
    const posMs = Math.round((state.currentTime || 0) * 1000);
    try {
      window.MuzicNative?.updatePlayback(cur.title, cur.artist, cur.artwork || '', state.isPlaying, durMs, posMs);
    } catch {
    }
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: cur.title,
          artist: cur.artist,
          album: cur.album || 'Muzic',
          artwork: cur.artwork ? [{ src: cur.artwork, sizes: '512x512', type: 'image/jpeg' }] : [],
        });
        navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
      } catch {
      }
    }
  }, [state.current?.videoId, state.isPlaying, Math.floor(state.currentTime / 5), Math.floor(state.duration)]);

  return {
    state,
    playTrack,
    togglePlay,
    next,
    prev,
    seek,
    addToQueue,
    removeFromQueue,
    moveInQueue,
    setVolume: (volume: number) => setState((s) => ({ ...s, volume })),
    toggleShuffle: () => setState((s) => ({ ...s, shuffle: !s.shuffle })),
    cycleRepeat: () =>
      setState((s) => ({ ...s, repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' })),
    setRemix: (remix: AudioRemixMode) => setState((s) => ({ ...s, remix })),
    setEqGains: (eqGains: number[]) => setState((s) => ({ ...s, eqGains })),
  };
}

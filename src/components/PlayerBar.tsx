import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Download,
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { PlayerState } from '../hooks/useAudioPlayer';
import { api } from '../services/api';
import type { LyricsResult, Track } from '../types/music';
import { EqualizerBars } from './EqualizerBars';
import { TrackRow } from './TrackRow';

interface PlayerBarProps {
  player: PlayerState;
  playerStyle: 'classic' | 'vinyl' | 'halo';
  liked: boolean;
  likedIds: ReadonlySet<string>;
  offlineIds: ReadonlySet<string>;
  miniInert?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onToggleLike: (track?: Track) => void;
  onMarkOffline: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onPlayTrack: (track: Track, list?: Track[], idx?: number) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (sec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onPlayQueueItem: (track: Track, idx: number) => void;
  onRemoveQueueItem: (idx: number) => void;
  onMoveQueueItem: (from: number, to: number) => void;
  onOpenEq: () => void;
  onExploreArtist: (artist: string) => void;
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function PlayerBar(props: PlayerBarProps) {
  const { player, playerStyle, liked } = props;
  const expandedRef = useRef<HTMLDivElement | null>(null);
  const lyricsRef = useRef<HTMLDivElement | null>(null);
  const queueRef = useRef<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [lyricsModal, setLyricsModal] = useState(false);
  const [savingOffline, setSavingOffline] = useState(false);
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [lyricsStatus, setLyricsStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [artistTracks, setArtistTracks] = useState<Track[]>([]);
  const [similarTracks, setSimilarTracks] = useState<Track[]>([]);

  useEffect(() => {
    props.onExpandedChange?.(expanded);
  }, [expanded, props.onExpandedChange]);

  useEffect(() => {
    if (lyricsModal) lyricsRef.current?.focus();
    else if (queueOpen) queueRef.current?.focus();
    else if (expanded) expandedRef.current?.focus();

    if (!expanded && !lyricsModal && !queueOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lyricsModal) setLyricsModal(false);
      else if (queueOpen) setQueueOpen(false);
      else if (expanded) setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, lyricsModal, queueOpen]);

  // Fetch inline Lyrics + Same Artist Songs + Similar Songs whenever the track changes
  useEffect(() => {
    const t = player.current;
    if (!t) return;
    let cancelled = false;
    setLyrics(null);
    setLyricsStatus('loading');
    setArtistTracks([]);
    setSimilarTracks([]);

    void api
      .lyrics(t.title, t.artist, t.durationSec)
      .then((res) => {
        if (cancelled) return;
        setLyrics(res);
        setLyricsStatus(res.synced || res.plain ? 'ready' : 'error');
      })
      .catch(() => {
        if (!cancelled) setLyricsStatus('error');
      });

    void api.related(t.title, t.artist).then((res) => {
      if (cancelled) return;
      setArtistTracks((res.artistTracks || []).filter((x) => x.videoId !== t.videoId).slice(0, 5));
      setSimilarTracks((res.tracks || []).filter((x) => x.videoId !== t.videoId).slice(0, 8));
    }).catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [player.current?.videoId]);

  if (!player.current) return null;

  const current = player.current;
  const pct = player.duration > 0 ? Math.min(100, (player.currentTime / player.duration) * 100) : 0;
  const currentMs = player.currentTime * 1000;
  const activeLyricIdx = lyrics?.lines.findLastIndex((l) => l.timeMs <= currentMs) ?? -1;
  const isSavedOffline = props.offlineIds.has(current.videoId);

  const handleSaveOffline = async () => {
    setSavingOffline(true);
    // Trigger browser/mobile file download synchronously during user gesture first
    const a = document.createElement('a');
    a.href = api.downloadUrl(current);
    a.download = `${current.artist} - ${current.title}.mp4`;
    document.body.appendChild(a);
    a.click();
    a.remove();

    try {
      const url = api.streamUrl(current);
      if ('caches' in window) {
        const cache = await caches.open('muzic-offline-v1');
        const resp = await fetch(url);
        if (resp.ok) await cache.put(url, resp);
      }
      props.onMarkOffline(current);
    } catch {
      // Ignore cache rejection
    } finally {
      setSavingOffline(false);
    }
  };

  return (
    <>
      {/* Floating Sky-Glass Mini-Player Pill */}
      <div className="mz-mini-player" inert={props.miniInert || expanded || undefined}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={() => setExpanded(true)}
            style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, textAlign: 'left' }}
          >
            <img
              src={current.artwork || 'https://placehold.co/96x96/CBE9FF/0A2540?text=M'}
              alt={current.title}
              style={{ width: 42, height: 42, borderRadius: 10, objectFit: 'cover', flexShrink: 0, boxShadow: '0 4px 12px rgba(10,37,64,0.16)' }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontWeight: 800, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {current.title}
                </span>
                {player.isPlaying && (
                  <span style={{ color: 'var(--accent-ink)', display: 'inline-flex', flexShrink: 0 }}>
                    <EqualizerBars paused={!player.isPlaying} />
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11, color: player.error ? 'var(--danger-ink)' : 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {player.isBuffering ? 'Buffering HD audio…' : player.error ? player.error : current.artist}
              </div>
            </div>
          </button>

          <button
            onClick={() => props.onToggleLike(current)}
            style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', borderRadius: '50%', color: liked ? 'var(--accent-ink)' : 'var(--text-muted)' }}
            title="Like"
            aria-label="Like track"
          >
            <Heart size={18} fill={liked ? 'var(--accent)' : 'none'} stroke={liked ? 'var(--accent-ink)' : 'currentColor'} />
          </button>

          <button
            onClick={props.onTogglePlay}
            className="mz-pill-btn"
            style={{
              width: 38,
              height: 38,
              minHeight: 38,
              padding: 0,
              borderRadius: '50%',
              flexShrink: 0,
            }}
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
          >
            {player.isPlaying ? <Pause size={17} /> : <Play size={17} fill="currentColor" />}
          </button>
        </div>

        <div className="mz-mini-progress">
          <div style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Spotify-Beating Scrollable 3D Now Playing Sheet */}
      {expanded && (
        <div
          ref={expandedRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Now Playing ${current.title}`}
          tabIndex={-1}
          className="mz-sheet"
          style={{ padding: '14px 18px 34px', gap: 16 }}
        >
          <div inert={lyricsModal || queueOpen || undefined} style={{ display: 'contents' }}>
          {/* Top Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button className="mz-icon-btn" onClick={() => setExpanded(false)} aria-label="Minimize player">
              <ChevronDown size={20} />
            </button>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', color: 'var(--accent-ink)', textTransform: 'uppercase' }}>
                Playing From Muzic
              </div>
              <div style={{ fontSize: 12, fontWeight: 700 }}>{current.genre || 'Zero-Account HD Audio'}</div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="mz-icon-btn" onClick={() => setQueueOpen(true)} title="Queue" aria-label="Open queue">
                <ListMusic size={17} />
              </button>
              <button
                className="mz-icon-btn"
                onClick={() => {
                  setExpanded(false);
                  props.onOpenEq();
                }}
                title="EQ & Remix"
                aria-label="Open EQ and Remix"
              >
                <Sliders size={16} />
              </button>
            </div>
          </div>

          {/* Old-School Rotating Circular Vinyl Music Player */}
          <div style={{ display: 'grid', placeItems: 'center', padding: '10px 0 4px' }}>
            <div className={`mz-turntable-stage ${playerStyle === 'halo' ? 'mz-turntable-halo' : ''}`}>
              <div
                data-spinning={playerStyle !== 'classic' && player.isPlaying ? 'true' : 'false'}
                className={
                  playerStyle !== 'classic'
                    ? `mz-vinyl-platter mz-vinyl ${!player.isPlaying ? 'mz-vinyl-paused' : ''}`
                    : 'mz-vinyl-platter'
                }
              >
                <img
                  src={current.artwork || 'https://placehold.co/400x400/CBE9FF/0A2540?text=M'}
                  alt={current.title}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    borderRadius: '50%',
                    display: 'block',
                    border: '2px solid rgba(255,255,255,0.72)',
                  }}
                />
                <div className="mz-vinyl-spindle" aria-hidden="true" />
              </div>

              {/* Pivoting Old-Player Tonearm Needle */}
              <svg
                className="mz-tonearm"
                viewBox="0 0 96 132"
                aria-hidden="true"
                style={{
                  transform: playerStyle !== 'classic' && player.isPlaying ? 'rotate(18deg)' : 'rotate(-6deg)',
                }}
              >
                <circle cx="76" cy="20" r="14" fill="#E5F4FF" stroke="#3F8200" strokeWidth="2.5" />
                <circle cx="76" cy="20" r="5" fill="#0A2540" />
                <path d="M74 26 L44 96 L35 112" fill="none" stroke="#0A2540" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="28" y="106" width="14" height="20" rx="4" transform="rotate(24 35 116)" fill="#84EE00" stroke="#071A06" strokeWidth="1.5" />
              </svg>
            </div>
          </div>

          {/* Track Title + Artist + Download + Like */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 21, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {current.title}
              </div>
              <button
                style={{ fontSize: 14, color: 'var(--text-muted)', fontWeight: 700, padding: 0, marginTop: 2 }}
                onClick={() => {
                  setExpanded(false);
                  props.onExploreArtist(current.artist);
                }}
              >
                {current.artist}
              </button>
            </div>

            <button
              onClick={handleSaveOffline}
              disabled={savingOffline}
              className="mz-icon-btn"
              data-active={isSavedOffline}
              title="Download / Save Offline"
              aria-label="Download or Save Offline"
            >
              {isSavedOffline ? <Check size={17} /> : <Download size={17} />}
            </button>

            <button
              onClick={() => props.onToggleLike(current)}
              className="mz-icon-btn"
              style={{
                background: liked ? 'var(--accent-soft)' : undefined,
                borderColor: liked ? 'var(--accent-ink-soft)' : undefined,
                color: liked ? 'var(--accent-ink)' : 'var(--text-muted)',
              }}
              aria-label="Like current track"
            >
              <Heart size={20} fill={liked ? 'var(--accent)' : 'none'} stroke={liked ? 'var(--accent-ink)' : 'currentColor'} />
            </button>
          </div>

          {player.error && <div className="mz-error-box">{player.error}</div>}

          {/* Custom Electric Lime Seekbar */}
          <div>
            <input
              type="range"
              className="mz-range"
              min={0}
              max={Math.max(1, player.duration)}
              value={Math.min(player.currentTime, Math.max(1, player.duration))}
              onChange={(e) => props.onSeek(Number(e.target.value))}
              style={{ '--pct': `${pct}%` } as CSSProperties}
              aria-label="Playback position"
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginTop: 4 }}>
              <span>{fmtTime(player.currentTime)}</span>
              <span>{fmtTime(player.duration)}</span>
            </div>
          </div>

          {/* Primary Transport Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' }}>
            <button
              onClick={props.onToggleShuffle}
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                background: player.shuffle ? 'var(--accent-soft)' : 'transparent',
                color: player.shuffle ? 'var(--accent-ink)' : 'var(--text-muted)',
              }}
              aria-label="Toggle shuffle"
            >
              <Shuffle size={19} />
            </button>
            <button className="mz-icon-btn" onClick={props.onPrev} aria-label="Previous track">
              <SkipBack size={22} />
            </button>
            <button
              onClick={props.onTogglePlay}
              className="mz-pill-btn"
              style={{
                width: 66,
                height: 66,
                borderRadius: '50%',
                padding: 0,
              }}
              aria-label={player.isPlaying ? 'Pause' : 'Play'}
            >
              {player.isPlaying ? <Pause size={28} /> : <Play size={28} fill="currentColor" />}
            </button>
            <button className="mz-icon-btn" onClick={props.onNext} aria-label="Next track">
              <SkipForward size={22} />
            </button>
            <button
              onClick={props.onCycleRepeat}
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
                background: player.repeat !== 'off' ? 'var(--accent-soft)' : 'transparent',
                color: player.repeat !== 'off' ? 'var(--accent-ink)' : 'var(--text-muted)',
              }}
              aria-label="Cycle repeat"
            >
              <Repeat size={19} />
              {player.repeat === 'one' && (
                <span style={{ position: 'absolute', fontSize: 9, fontWeight: 900, bottom: 5, right: 6 }}>1</span>
              )}
            </button>
          </div>

          {/* Embedded Lyrics Card Directly Below Transport Controls */}
          <section
            className="mz-card"
            style={{
              marginTop: 6,
              padding: 16,
              background: 'linear-gradient(155deg, rgba(255,255,255,0.9), rgba(206,237,255,0.8) 65%, rgba(188,255,112,0.34))',
              borderColor: 'rgba(63,130,0,0.3)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontSize: 14, color: 'var(--text)' }}>Lyrics</strong>
              <button
                className="mz-ghost-btn"
                disabled={lyricsStatus !== 'ready'}
                style={{ padding: '4px 10px', minHeight: 30, fontSize: 11, opacity: lyricsStatus !== 'ready' ? 0.5 : 1 }}
                onClick={() => setLyricsModal(true)}
              >
                <Maximize2 size={12} /> Expand
              </button>
            </div>
            {lyricsStatus === 'loading' ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Loading synced lyrics…</p>
            ) : lyricsStatus === 'error' || !lyrics ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Lyrics unavailable for this track.</p>
            ) : lyrics.synced && lyrics.lines.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 175, overflowY: 'auto' }}>
                {lyrics.lines.slice(Math.max(0, activeLyricIdx - 1), Math.max(0, activeLyricIdx) + 5).map((line, idx) => {
                  const realIdx = Math.max(0, activeLyricIdx - 1) + idx;
                  const isCurrent = realIdx === activeLyricIdx;
                  return (
                    <button
                      key={`${line.timeMs}-${idx}`}
                      onClick={() => props.onSeek(line.timeMs / 1000)}
                      style={{
                        textAlign: 'left',
                        fontSize: isCurrent ? 16.5 : 13.5,
                        fontWeight: isCurrent ? 800 : 600,
                        color: isCurrent ? 'var(--accent-contrast)' : 'var(--text-muted)',
                        background: isCurrent ? 'rgba(132, 238, 0, 0.34)' : 'transparent',
                        padding: isCurrent ? '5px 8px' : '2px 4px',
                        borderRadius: 8,
                        transition: 'all 180ms ease',
                      }}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)', whiteSpace: 'pre-line', maxHeight: 140, overflow: 'hidden' }}>
                {lyrics.plain}
              </p>
            )}
          </section>

          {/* More by This Artist Directly Below Lyrics */}
          {artistTracks.length > 0 && (
            <section className="mz-card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}>More by {current.artist.split(/,|&/)[0]}</strong>
                <button
                  style={{ fontSize: 12, color: 'var(--accent-ink)', fontWeight: 800 }}
                  onClick={() => {
                    setExpanded(false);
                    props.onExploreArtist(current.artist);
                  }}
                >
                  Open Artist
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {artistTracks.map((t, idx) => (
                  <TrackRow
                    key={`${t.videoId}-${idx}`}
                    track={t}
                    active={t.videoId === current.videoId}
                    liked={props.likedIds.has(t.videoId)}
                    onPlay={() => props.onPlayTrack(t, artistTracks, idx)}
                    onToggleLike={() => props.onToggleLike(t)}
                    onAddToQueue={() => props.onAddToQueue(t)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Similar Songs You Might Like */}
          {similarTracks.length > 0 && (
            <section className="mz-card" style={{ padding: 14 }}>
              <strong style={{ fontSize: 15, display: 'block', marginBottom: 10 }}>Similar Songs You Might Like</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {similarTracks.map((t, idx) => (
                  <TrackRow
                    key={`${t.videoId}-${idx}`}
                    track={t}
                    active={t.videoId === current.videoId}
                    liked={props.likedIds.has(t.videoId)}
                    onPlay={() => props.onPlayTrack(t, similarTracks, idx)}
                    onToggleLike={() => props.onToggleLike(t)}
                    onAddToQueue={() => props.onAddToQueue(t)}
                  />
                ))}
              </div>
            </section>
          )}

          </div>

          {/* Fullscreen Lyrics Overlay */}
          {lyricsModal && lyrics && (
            <div
              ref={lyricsRef}
              role="dialog"
              aria-modal="true"
              aria-label={`${current.title} full lyrics`}
              tabIndex={-1}
              className="mz-sheet"
              style={{ padding: 20, gap: 14, zIndex: 75 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{current.title} — Lyrics</strong>
                <button className="mz-icon-btn" onClick={() => setLyricsModal(false)} aria-label="Close lyrics">
                  <X size={18} />
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {lyrics.synced && lyrics.lines.length > 0 ? (
                  lyrics.lines.map((line, i) => (
                    <button
                      key={`${line.timeMs}-${i}`}
                      onClick={() => props.onSeek(line.timeMs / 1000)}
                      style={{
                        textAlign: 'left',
                        fontSize: i === activeLyricIdx ? 19 : 15,
                        fontWeight: i === activeLyricIdx ? 800 : 600,
                        color: i === activeLyricIdx ? 'var(--accent-contrast)' : 'var(--text-muted)',
                        background: i === activeLyricIdx ? 'rgba(132, 238, 0, 0.36)' : 'transparent',
                        padding: i === activeLyricIdx ? '6px 10px' : '2px 4px',
                        borderRadius: 10,
                      }}
                    >
                      {line.text}
                    </button>
                  ))
                ) : (
                  <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 15, color: 'var(--text)', margin: 0 }}>{lyrics.plain}</pre>
                )}
              </div>
            </div>
          )}

          {/* Queue Editor Overlay */}
          {queueOpen && (
            <div
              ref={queueRef}
              role="dialog"
              aria-modal="true"
              aria-label="Play queue"
              tabIndex={-1}
              className="mz-sheet"
              style={{ padding: 18, gap: 12, zIndex: 75 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Queue ({player.queue.length})</strong>
                <button className="mz-icon-btn" onClick={() => setQueueOpen(false)} aria-label="Close queue">
                  <X size={18} />
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {player.queue.map((item, idx) => (
                  <div
                    key={`${item.videoId}-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: idx === player.queueIndex ? 'var(--accent-soft)' : 'var(--bg-card)',
                      border: idx === player.queueIndex ? '1px solid var(--accent-ink-soft)' : '1px solid var(--border)',
                    }}
                  >
                    <button style={{ flex: 1, textAlign: 'left', minWidth: 0 }} onClick={() => props.onPlayQueueItem(item, idx)}>
                      <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.artist}</div>
                    </button>
                    <button
                      disabled={idx === 0}
                      style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', borderRadius: '50%', opacity: idx === 0 ? 0.35 : 1 }}
                      onClick={() => props.onMoveQueueItem(idx, idx - 1)}
                      aria-label="Move up"
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      disabled={idx === player.queue.length - 1}
                      style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', borderRadius: '50%', opacity: idx === player.queue.length - 1 ? 0.35 : 1 }}
                      onClick={() => props.onMoveQueueItem(idx, idx + 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      style={{ width: 36, height: 36, display: 'grid', placeItems: 'center', borderRadius: '50%' }}
                      onClick={() => props.onRemoveQueueItem(idx)}
                      aria-label="Remove"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

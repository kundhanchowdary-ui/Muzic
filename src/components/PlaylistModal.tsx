import { Play, Shuffle, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import type { PlaylistSummary, Track } from '../types/music';
import { TrackRow } from './TrackRow';

interface PlaylistModalProps {
  playlist: PlaylistSummary;
  activeVideoId?: string;
  likedIds: ReadonlySet<string>;
  onClose: () => void;
  onPlayTrack: (track: Track, queue?: Track[], idx?: number) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
}

export function PlaylistModal(props: PlaylistModalProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState(props.playlist.title);
  const [subtitle, setSubtitle] = useState(props.playlist.subtitle);
  const [artwork, setArtwork] = useState(props.playlist.artwork);
  const [tracks, setTracks] = useState<Track[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void api
      .collection(props.playlist.id)
      .then((res) => {
        if (cancelled) return;
        setTitle(res.title || props.playlist.title);
        setSubtitle(res.subtitle || props.playlist.subtitle);
        if (res.artwork) setArtwork(res.artwork);
        setTracks(res.tracks);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load playlist');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [props.playlist.id]);

  useEffect(() => {
    sheetRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') props.onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [props.onClose]);

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className="mz-sheet"
      style={{ padding: 16, gap: 14 }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent-ink)' }}>
          {props.playlist.kind.toUpperCase()}
        </span>
        <button className="mz-icon-btn" onClick={props.onClose} aria-label="Close playlist">
          <X size={18} />
        </button>
      </div>

      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <img
          src={artwork || 'https://placehold.co/160x160/CBE9FF/0A2540?text=M'}
          alt={title}
          style={{ width: 92, height: 92, borderRadius: 14, objectFit: 'cover', boxShadow: '0 8px 20px rgba(10,37,64,0.16)' }}
        />
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>{title}</h2>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{subtitle}</p>
          <p style={{ margin: '4px 0 0', fontSize: 12, fontWeight: 700, color: 'var(--accent-ink)' }}>{tracks.length} songs</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button
          className="mz-pill-btn"
          style={{ flex: 1 }}
          disabled={!tracks.length}
          onClick={() => tracks[0] && props.onPlayTrack(tracks[0], tracks, 0)}
        >
          <Play size={15} fill="currentColor" /> Play All
        </button>
        <button
          className="mz-ghost-btn"
          style={{ flex: 1 }}
          disabled={!tracks.length}
          onClick={() => {
            if (!tracks.length) return;
            const shuffled = [...tracks].sort(() => Math.random() - 0.5);
            props.onPlayTrack(shuffled[0]!, shuffled, 0);
          }}
        >
          <Shuffle size={15} /> Shuffle
        </button>
      </div>

      {loading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading tracks…</p>}
      {error && <div className="mz-error-box">{error}</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {tracks.map((t, idx) => (
          <TrackRow
            key={`${t.videoId}-${idx}`}
            track={t}
            active={props.activeVideoId === t.videoId}
            liked={props.likedIds.has(t.videoId)}
            onPlay={() => props.onPlayTrack(t, tracks, idx)}
            onToggleLike={() => props.onToggleLike(t)}
            onAddToQueue={() => props.onAddToQueue(t)}
          />
        ))}
      </div>
    </div>
  );
}

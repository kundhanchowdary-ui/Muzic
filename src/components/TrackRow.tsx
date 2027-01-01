import { Download, Heart, ListPlus } from 'lucide-react';
import { api } from '../services/api';
import type { Track } from '../types/music';
import { EqualizerBars } from './EqualizerBars';

interface TrackRowProps {
  track: Track;
  index?: number;
  active?: boolean;
  liked?: boolean;
  onPlay: () => void;
  onToggleLike: () => void;
  onAddToQueue: () => void;
}

export function TrackRow({ track, active, liked, onPlay, onToggleLike, onAddToQueue }: TrackRowProps) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '48px minmax(0, 1fr) auto auto auto',
        alignItems: 'center',
        gap: 8,
        padding: '7px 8px',
        borderRadius: 14,
        background: active ? 'var(--accent-soft)' : 'rgba(255, 255, 255, 0.46)',
        border: active ? '1px solid var(--accent-ink-soft)' : '1px solid rgba(45, 118, 184, 0.12)',
        boxShadow: active ? '0 4px 16px rgba(132, 238, 0, 0.18)' : 'none',
        transition: 'transform 180ms var(--spring), background-color 160ms ease, border-color 160ms ease',
      }}
    >
      <button
        onClick={onPlay}
        aria-label={`Play ${track.title}`}
        style={{ position: 'relative', width: 48, height: 48, padding: 0, borderRadius: 10, overflow: 'hidden' }}
      >
        <img
          src={track.artwork || 'https://placehold.co/96x96/CBE9FF/0A2540?text=M'}
          alt={track.title}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
        {active && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(7, 26, 6, 0.62)',
              display: 'grid',
              placeItems: 'center',
              color: 'var(--accent)',
            }}
          >
            <EqualizerBars />
          </div>
        )}
      </button>

      <div style={{ minWidth: 0, cursor: 'pointer' }} onClick={onPlay}>
        <div
          style={{
            fontWeight: 700,
            fontSize: 13.5,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: active ? 'var(--accent-ink)' : 'var(--text)',
          }}
        >
          {track.title}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {track.artist}
          {track.genre ? ` • ${track.genre}` : ''}
        </div>
      </div>

      <button
        onClick={onToggleLike}
        style={{
          width: 34,
          height: 34,
          display: 'grid',
          placeItems: 'center',
          borderRadius: '50%',
          color: liked ? 'var(--accent-ink)' : 'var(--text-muted)',
        }}
        title="Like"
        aria-label={`Like ${track.title}`}
      >
        <Heart size={16} fill={liked ? 'var(--accent)' : 'none'} stroke={liked ? 'var(--accent-ink)' : 'currentColor'} />
      </button>
      <button
        onClick={onAddToQueue}
        style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', borderRadius: '50%', color: 'var(--text-muted)' }}
        title="Add to queue"
        aria-label={`Queue ${track.title}`}
      >
        <ListPlus size={16} />
      </button>
      <a
        href={api.downloadUrl(track)}
        download
        style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', borderRadius: '50%', color: 'var(--text-muted)' }}
        title="Download"
        aria-label={`Download ${track.title}`}
      >
        <Download size={15} />
      </a>
    </div>
  );
}

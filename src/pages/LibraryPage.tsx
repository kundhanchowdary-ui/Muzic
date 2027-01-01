import { Link2, Pin, Plus, Search, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { TrackRow } from '../components/TrackRow';
import type { PlayRecord, Track, UserPlaylist } from '../types/music';
import type { ListenerProfile } from '../utils/tasteModel';

interface LibraryPageProps {
  liked: Track[];
  history: PlayRecord[];
  playlists: UserPlaylist[];
  profile: ListenerProfile;
  discoveryShare: number;
  connectedAccounts: { spotify: string | null; youtube: string | null; appleMusic: string | null };
  activeVideoId?: string;
  likedIds: ReadonlySet<string>;
  onPlayTrack: (track: Track, list?: Track[], index?: number) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onTogglePin: (id: string) => void;
  onCreatePlaylist: (name: string) => void;
  onOpenImport: () => void;
}

export function LibraryPage(props: LibraryPageProps) {
  const [tab, setTab] = useState<'playlists' | 'liked' | 'taste'>('playlists');
  const [filter, setFilter] = useState('');
  const [newName, setNewName] = useState('');
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);

  const sortedPlaylists = [...props.playlists].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  const activePlaylist = sortedPlaylists.find((p) => p.id === openPlaylistId) ?? null;

  const q = filter.trim().toLowerCase();
  const visibleLiked = props.liked.filter((t) => !q || `${t.title} ${t.artist}`.toLowerCase().includes(q));
  const visiblePlaylistTracks = activePlaylist
    ? activePlaylist.tracks.filter((t) => !q || `${t.title} ${t.artist}`.toLowerCase().includes(q))
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Your Library</h1>
        <button className="mz-pill-btn" style={{ padding: '8px 14px', minHeight: 38 }} onClick={props.onOpenImport}>
          <Link2 size={14} /> Sign In / Sync
        </button>
      </div>

      {/* Connected Status Banner */}
      <div className="mz-card" style={{ padding: 13, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)' }}>Spotify Account</span>
          <strong style={{ color: props.connectedAccounts.spotify ? 'var(--accent-ink)' : 'var(--text-muted)' }}>
            {props.connectedAccounts.spotify || 'Not synced (Tap Sign In / Sync)'}
          </strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--text-muted)' }}>YouTube Music</span>
          <strong style={{ color: 'var(--accent-ink)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className="mz-pulse-dot" /> Active (Zero-Account)
          </strong>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button className="mz-ghost-btn" data-active={tab === 'playlists'} style={{ flex: 1 }} onClick={() => setTab('playlists')}>
          Playlists ({sortedPlaylists.length})
        </button>
        <button className="mz-ghost-btn" data-active={tab === 'liked'} style={{ flex: 1 }} onClick={() => setTab('liked')}>
          Liked ({props.liked.length})
        </button>
        <button className="mz-ghost-btn" data-active={tab === 'taste'} style={{ flex: 1 }} onClick={() => setTab('taste')}>
          <Sparkles size={13} /> Replay
        </button>
      </div>

      <div style={{ position: 'relative' }}>
        <Search size={14} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--text-muted)' }} />
        <input
          className="mz-input"
          aria-label="Filter library or playlist tracks"
          style={{ paddingLeft: 34 }}
          placeholder="Find in library or playlist…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      {tab === 'playlists' && (
        <>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="mz-input"
              aria-label="New playlist name"
              placeholder="New playlist name…"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button
              className="mz-ghost-btn"
              onClick={() => {
                props.onCreatePlaylist(newName);
                setNewName('');
              }}
            >
              <Plus size={15} /> Create
            </button>
          </div>

          {sortedPlaylists.length === 0 ? (
            <div className="mz-card" style={{ padding: 16, fontSize: 13, color: 'var(--text-muted)' }}>
              No playlists imported yet. Tap <strong>Sign In / Sync</strong> above to log into your Spotify account or paste Apple Music / YouTube Music / Deezer links!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sortedPlaylists.map((pl) => (
                <div
                  key={pl.id}
                  className="mz-card mz-card-interactive"
                  style={{
                    padding: 12,
                    borderLeft: pl.pinned ? '4px solid var(--accent-ink-soft)' : undefined,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <button style={{ textAlign: 'left', flex: 1, minWidth: 0 }} onClick={() => setOpenPlaylistId(pl.id === openPlaylistId ? null : pl.id)}>
                    <div style={{ fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {pl.sourceService.toUpperCase()} · {pl.tracks.length} songs
                    </div>
                  </button>
                  <button
                    onClick={() => props.onTogglePin(pl.id)}
                    style={{
                      width: 36,
                      height: 36,
                      display: 'grid',
                      placeItems: 'center',
                      borderRadius: '50%',
                      color: pl.pinned ? 'var(--accent-ink)' : 'var(--text-muted)',
                    }}
                    title="Pin"
                    aria-label={`Pin ${pl.name}`}
                  >
                    <Pin size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {activePlaylist && (
            <div className="mz-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 14 }}>{activePlaylist.name}</strong>
              {visiblePlaylistTracks.map((t, idx) => (
                <TrackRow
                  key={`${t.videoId}-${idx}`}
                  track={t}
                  active={props.activeVideoId === t.videoId}
                  liked={props.likedIds.has(t.videoId)}
                  onPlay={() => props.onPlayTrack(t, visiblePlaylistTracks, idx)}
                  onToggleLike={() => props.onToggleLike(t)}
                  onAddToQueue={() => props.onAddToQueue(t)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'liked' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {visibleLiked.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Tap the heart on any song to save it offline in your library.</p>
          ) : (
            visibleLiked.map((t, idx) => (
              <TrackRow
                key={`${t.videoId}-${idx}`}
                track={t}
                active={props.activeVideoId === t.videoId}
                liked
                onPlay={() => props.onPlayTrack(t, visibleLiked, idx)}
                onToggleLike={() => props.onToggleLike(t)}
                onAddToQueue={() => props.onAddToQueue(t)}
              />
            ))
          )}
        </div>
      )}

      {tab === 'taste' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="mz-grid-2">
            <div className="mz-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>Plays Absorbed</div>
              <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--accent-ink)' }}>{props.history.length}</div>
            </div>
            <div className="mz-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>New Artist Ratio</div>
              <div style={{ fontSize: 26, fontWeight: 800 }}>{Math.round(props.discoveryShare * 100)}%</div>
            </div>
          </div>
          <div className="mz-card" style={{ padding: 14 }}>
            <strong style={{ fontSize: 13 }}>Top Genres & Languages Learned</strong>
            <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
              Genres: {props.profile.topGenres(5).map((g) => g.name).join(', ') || 'Play or sync Spotify to learn'}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
              Languages: {props.profile.topLanguages(4).map((l) => l.name).join(', ') || 'Multi-language detection ready'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

import { Search } from 'lucide-react';
import { useState } from 'react';
import { TrackRow } from '../components/TrackRow';
import { api } from '../services/api';
import type { ArtistSummary, PlaylistSummary, Track } from '../types/music';

interface SearchPageProps {
  activeVideoId?: string;
  likedIds: ReadonlySet<string>;
  onPlayTrack: (track: Track, list?: Track[], index?: number) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onExploreArtist: (artist: string) => void;
  onOpenPlaylist: (pl: PlaylistSummary) => void;
}

const BROWSE_CARDS = [
  { label: 'Bollywood & Hindi', query: 'Hindi top hits Arijit Singh', bg: 'linear-gradient(135deg, #d8ff9e, #a7f442)' },
  { label: 'Punjabi Pop', query: 'Punjabi top songs Diljit Karan Aujla', bg: 'linear-gradient(135deg, #c7ebff, #8ed4ff)' },
  { label: 'English Pop', query: 'Top Pop hits The Weeknd Dua Lipa', bg: 'linear-gradient(135deg, #c8fff0, #88ebcd)' },
  { label: 'Hip-Hop & Rap', query: 'Hip hop rap top hits Kendrick Drake', bg: 'linear-gradient(135deg, #e2f5ff, #a9ddff)' },
  { label: 'Tamil & Telugu', query: 'Anirudh Tamil Telugu hits', bg: 'linear-gradient(135deg, #dfffb0, #b4f75c)' },
  { label: 'K-Pop & J-Pop', query: 'K-pop BTS NewJeans top songs', bg: 'linear-gradient(135deg, #d6ecff, #9ecfff)' },
  { label: 'Lo-Fi & Chill', query: 'Lofi chill beats study', bg: 'linear-gradient(135deg, #dcfff7, #9eeedd)' },
  { label: 'Workout & Bass', query: 'Workout phonk bass electronic', bg: 'linear-gradient(135deg, #ccff8c, #8ce61c)' },
];

export function SearchPage(props: SearchPageProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<ArtistSummary[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async (q = query) => {
    if (!q.trim()) return;
    setQuery(q);
    setHasSearched(true);
    setLoading(true);
    setError(null);
    try {
      const res = await api.search(q);
      setTracks(res.tracks);
      setArtists(res.artists);
      setPlaylists(res.playlists);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Search</h1>

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          className="mz-input"
          aria-label="Search songs, artists, albums, or playlists"
          placeholder="Songs, artists, albums, playlists…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) setHasSearched(false);
          }}
          onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
        />
        <button className="mz-pill-btn" onClick={() => void runSearch()} aria-label="Search">
          <Search size={15} />
        </button>
      </div>

      {loading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Searching songs, artists & playlists…</p>}
      {error && <div className="mz-error-box">{error}</div>}

      {!loading && hasSearched && !error && !tracks.length && !artists.length && !playlists.length && (
        <div className="mz-card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No results found for “{query}”.</span>
          <button
            className="mz-ghost-btn"
            onClick={() => {
              setQuery('');
              setHasSearched(false);
            }}
          >
            Browse Categories
          </button>
        </div>
      )}

      {!loading && !hasSearched && !tracks.length && !artists.length && !playlists.length && (
        <section>
          <h3 style={{ margin: '4px 0 10px', fontSize: 15, fontWeight: 800 }}>Browse All</h3>
          <div className="mz-grid-2">
            {BROWSE_CARDS.map((c) => (
              <button
                key={c.label}
                className="mz-card-interactive"
                style={{
                  background: c.bg,
                  color: 'var(--text)',
                  borderRadius: 16,
                  padding: '18px 14px',
                  textAlign: 'left',
                  fontWeight: 800,
                  fontSize: 14,
                  border: '1px solid rgba(255,255,255,0.85)',
                  boxShadow: '0 8px 20px rgba(18,76,132,0.10)',
                }}
                onClick={() => void runSearch(c.query)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {artists.length > 0 && (
        <section>
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Artists</h3>
          <div className="mz-hscroll">
            {artists.map((a) => (
              <button key={a.id} style={{ width: 92, textAlign: 'center', flexShrink: 0 }} onClick={() => props.onExploreArtist(a.name)}>
                <img
                  src={a.artwork || 'https://placehold.co/120x120/CBE9FF/0A2540?text=A'}
                  alt={a.name}
                  style={{ width: 76, height: 76, borderRadius: '50%', objectFit: 'cover', margin: '0 auto 6px', display: 'block', border: '2px solid var(--accent)' }}
                />
                <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {playlists.length > 0 && (
        <section>
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Playlists & Albums</h3>
          <div className="mz-hscroll">
            {playlists.map((pl) => (
              <button
                key={pl.id}
                className="mz-card mz-card-interactive"
                style={{ width: 138, padding: 8, textAlign: 'left', flexShrink: 0 }}
                onClick={() => props.onOpenPlaylist(pl)}
              >
                <img
                  src={pl.artwork || 'https://placehold.co/150x150/CBE9FF/0A2540?text=PL'}
                  alt={pl.title}
                  style={{ width: '100%', height: 108, borderRadius: 10, objectFit: 'cover', marginBottom: 6 }}
                />
                <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.title}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.subtitle}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {tracks.length > 0 && (
        <section>
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Songs</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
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
        </section>
      )}
    </div>
  );
}

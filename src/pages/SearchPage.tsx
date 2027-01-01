import { Clock, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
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

const RECENT_KEY = 'muzic:recent-searches:v1';

const BROWSE_CARDS = [
  { label: 'Pop Hits', query: 'Global Pop hits Taylor Swift The Weeknd Dua Lipa', bg: 'linear-gradient(135deg, #c8fff0, #88ebcd)' },
  { label: 'Hip-Hop & Rap', query: 'Hip hop rap top hits Kendrick Drake Travis Scott', bg: 'linear-gradient(135deg, #e2f5ff, #a9ddff)' },
  { label: 'Bollywood & Hindi', query: 'Hindi Bollywood trending songs 2027', bg: 'linear-gradient(135deg, #d8ff9e, #a7f442)' },
  { label: 'Telugu Hits', query: 'Telugu trending songs Sid Sriram Thaman DSP', bg: 'linear-gradient(135deg, #dfffb0, #b4f75c)' },
  { label: 'Tamil Hits', query: 'Tamil trending songs Anirudh AR Rahman', bg: 'linear-gradient(135deg, #c7f0ff, #7ccbff)' },
  { label: 'Punjabi Pop', query: 'Punjabi top songs Diljit Dosanjh Karan Aujla', bg: 'linear-gradient(135deg, #c7ebff, #8ed4ff)' },
  { label: 'K-Pop & J-Pop', query: 'K-pop BTS NewJeans Jungkook YOASOBI', bg: 'linear-gradient(135deg, #d6ecff, #9ecfff)' },
  { label: 'Workout & Gym', query: 'Workout gym phonk bass electronic motivation', bg: 'linear-gradient(135deg, #ccff8c, #8ce61c)' },
  { label: 'R&B & Soul', query: 'R&B soul SZA Frank Ocean Weeknd', bg: 'linear-gradient(135deg, #e4f2ff, #b3daff)' },
  { label: 'Latin & Reggaeton', query: 'Bad Bunny Karol G reggaeton Latin hits', bg: 'linear-gradient(135deg, #d7ffb8, #9ef05a)' },
  { label: 'Afrobeats', query: 'Burna Boy Rema Tems Wizkid afrobeats', bg: 'linear-gradient(135deg, #d0fff2, #8de6ce)' },
  { label: 'Lo-Fi & Study', query: 'Lofi chill beats study focus', bg: 'linear-gradient(135deg, #dcfff7, #9eeedd)' },
  { label: 'Romance & Love', query: 'Romantic love songs acoustic', bg: 'linear-gradient(135deg, #e8f7ff, #bde3ff)' },
  { label: 'Party & EDM', query: 'EDM dance party Calvin Harris Martin Garrix', bg: 'linear-gradient(135deg, #d6ff99, #9bf03a)' },
  { label: 'Rock & Indie', query: 'Indie rock Coldplay Imagine Dragons Arctic Monkeys', bg: 'linear-gradient(135deg, #cfe8ff, #99ccff)' },
  { label: 'Classical & Devotional', query: 'Classical instrumental devotional peaceful music', bg: 'linear-gradient(135deg, #e1f6ff, #b0e0ff)' },
];

type SearchFilter = 'all' | 'songs' | 'artists' | 'playlists';

function loadRecent(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function SearchPage(props: SearchPageProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [artists, setArtists] = useState<ArtistSummary[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const saveRecent = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setRecent((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const runSearch = async (q = query, remember = true) => {
    const clean = q.trim();
    if (!clean) return;
    setQuery(clean);
    setHasSearched(true);
    setLoading(true);
    setError(null);
    if (remember) saveRecent(clean);
    try {
      const res = await api.search(clean);
      setTracks(res.tracks);
      setArtists(res.artists);
      setPlaylists(res.playlists);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  // Live debounced Spotify-style search as you type
  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) return;
    const timer = window.setTimeout(() => {
      void runSearch(clean, false);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [query]);

  const clearSearch = () => {
    setQuery('');
    setHasSearched(false);
    setFilter('all');
    setTracks([]);
    setArtists([]);
    setPlaylists([]);
    setError(null);
  };

  const showArtists = (filter === 'all' || filter === 'artists') && artists.length > 0;
  const showPlaylists = (filter === 'all' || filter === 'playlists') && playlists.length > 0;
  const showTracks = (filter === 'all' || filter === 'songs') && tracks.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Search</h1>

      <div style={{ display: 'flex', gap: 6, minWidth: 0 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <input
            className="mz-input"
            aria-label="Search songs, artists, albums, or playlists"
            placeholder="Artists, songs, albums, genres…"
            style={{ paddingRight: query ? 34 : 12 }}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!e.target.value.trim()) clearSearch();
            }}
            onKeyDown={(e) => e.key === 'Enter' && void runSearch(query, true)}
          />
          {query && (
            <button
              aria-label="Clear search"
              onClick={clearSearch}
              style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 26, height: 26, display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}
            >
              <X size={15} />
            </button>
          )}
        </div>
        <button className="mz-pill-btn" style={{ flexShrink: 0, padding: '10px 14px' }} onClick={() => void runSearch(query, true)} aria-label="Search">
          <Search size={15} />
        </button>
      </div>

      {hasSearched && (tracks.length > 0 || artists.length > 0 || playlists.length > 0) && (
        <div className="mz-hscroll">
          {([
            { id: 'all', label: 'All' },
            { id: 'songs', label: `Songs (${tracks.length})` },
            { id: 'artists', label: `Artists (${artists.length})` },
            { id: 'playlists', label: `Playlists (${playlists.length})` },
          ] as const).map((chip) => (
            <button
              key={chip.id}
              className="mz-ghost-btn"
              data-active={filter === chip.id}
              style={{ flexShrink: 0 }}
              onClick={() => setFilter(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {loading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Searching global songs, artists & playlists…</p>}
      {error && <div className="mz-error-box">{error}</div>}

      {!loading && hasSearched && !error && !tracks.length && !artists.length && !playlists.length && (
        <div className="mz-card" style={{ padding: 14, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No results found for “{query}”.</span>
          <button className="mz-ghost-btn" onClick={clearSearch}>Browse Categories</button>
        </div>
      )}

      {!loading && !hasSearched && recent.length > 0 && (
        <section>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>Recent Searches</h3>
            <button
              className="mz-ghost-btn"
              style={{ minHeight: 28, padding: '4px 10px', fontSize: 11 }}
              onClick={() => {
                setRecent([]);
                try { localStorage.removeItem(RECENT_KEY); } catch {}
              }}
            >
              Clear
            </button>
          </div>
          <div className="mz-hscroll">
            {recent.map((item) => (
              <button key={item} className="mz-ghost-btn" style={{ flexShrink: 0 }} onClick={() => void runSearch(item, true)}>
                <Clock size={12} /> {item}
              </button>
            ))}
          </div>
        </section>
      )}

      {!loading && !hasSearched && !tracks.length && !artists.length && !playlists.length && (
        <section>
          <h3 style={{ margin: '2px 0 10px', fontSize: 15, fontWeight: 800 }}>Browse All Genres &amp; Moods</h3>
          <div className="mz-grid-2">
            {BROWSE_CARDS.map((c) => (
              <button
                key={c.label}
                className="mz-card-interactive"
                style={{
                  background: c.bg,
                  color: 'var(--text)',
                  borderRadius: 16,
                  padding: '15px 12px',
                  textAlign: 'left',
                  fontWeight: 800,
                  fontSize: 13.5,
                  minWidth: 0,
                  border: '1px solid rgba(255,255,255,0.85)',
                  boxShadow: '0 8px 20px rgba(18,76,132,0.10)',
                }}
                onClick={() => void runSearch(c.query, true)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {showArtists && (
        <section>
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Artists</h3>
          <div className="mz-hscroll">
            {artists.map((a) => (
              <button key={a.id} style={{ width: 88, textAlign: 'center', flexShrink: 0 }} onClick={() => props.onExploreArtist(a.name)}>
                <img
                  src={a.artwork || 'https://placehold.co/120x120/CBE9FF/0A2540?text=A'}
                  alt={a.name}
                  style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover', margin: '0 auto 6px', display: 'block', border: '2px solid var(--accent)' }}
                />
                <div style={{ fontSize: 11.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {showPlaylists && (
        <section>
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Playlists &amp; Albums</h3>
          <div className="mz-hscroll">
            {playlists.map((pl) => (
              <button
                key={pl.id}
                className="mz-card mz-card-interactive"
                style={{ width: 136, padding: 8, textAlign: 'left', flexShrink: 0 }}
                onClick={() => props.onOpenPlaylist(pl)}
              >
                <img
                  src={pl.artwork || 'https://placehold.co/150x150/CBE9FF/0A2540?text=PL'}
                  alt={pl.title}
                  style={{ width: '100%', height: 104, borderRadius: 10, objectFit: 'cover', marginBottom: 6 }}
                />
                <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.title}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.subtitle}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {showTracks && (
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

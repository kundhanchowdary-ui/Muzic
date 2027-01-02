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

interface BrowseCard {
  label: string;
  query: string;
  lang?: string;
  genre?: string;
  bg: string;
}

const BROWSE_CARDS: BrowseCard[] = [
  { label: 'Pop Hits', query: 'pop hits 2026', lang: 'english', genre: 'Pop', bg: 'linear-gradient(135deg, #c8fff0, #88ebcd)' },
  { label: 'Hip-Hop & Rap', query: 'hip hop rap hits', lang: 'english', genre: 'Hip-Hop', bg: 'linear-gradient(135deg, #e2f5ff, #a9ddff)' },
  { label: 'Bollywood & Hindi', query: 'latest hindi bollywood hits', lang: 'hindi', genre: 'Bollywood', bg: 'linear-gradient(135deg, #d8ff9e, #a7f442)' },
  { label: 'Telugu Hits', query: 'latest telugu songs', lang: 'telugu', genre: 'Tollywood', bg: 'linear-gradient(135deg, #dfffb0, #b4f75c)' },
  { label: 'Tamil Hits', query: 'latest tamil songs', lang: 'tamil', genre: 'Kollywood', bg: 'linear-gradient(135deg, #c7f0ff, #7ccbff)' },
  { label: 'Punjabi Pop', query: 'latest punjabi hits', lang: 'punjabi', genre: 'Punjabi Pop', bg: 'linear-gradient(135deg, #c7ebff, #8ed4ff)' },
  { label: 'Kannada Hits', query: 'latest kannada songs', lang: 'kannada', genre: 'Sandalwood', bg: 'linear-gradient(135deg, #d6ecff, #9ecfff)' },
  { label: 'Malayalam Hits', query: 'latest malayalam songs', lang: 'malayalam', genre: 'Mollywood', bg: 'linear-gradient(135deg, #c8f5e9, #8ae6c9)' },
  { label: 'Workout & Gym', query: 'workout gym phonk energy', genre: 'Workout', bg: 'linear-gradient(135deg, #ccff8c, #8ce61c)' },
  { label: 'R&B & Soul', query: 'r&b soul hits', lang: 'english', genre: 'R&B', bg: 'linear-gradient(135deg, #e4f2ff, #b3daff)' },
  { label: 'K-Pop & J-Pop', query: 'kpop bts newjeans jungkook', lang: 'korean', genre: 'K-Pop', bg: 'linear-gradient(135deg, #d6ecff, #a2c8ff)' },
  { label: 'Latin & Reggaeton', query: 'reggaeton bad bunny karol g', lang: 'spanish', genre: 'Reggaeton', bg: 'linear-gradient(135deg, #d7ffb8, #9ef05a)' },
  { label: 'Afrobeats', query: 'afrobeats burna boy rema', genre: 'Afrobeats', bg: 'linear-gradient(135deg, #d0fff2, #8de6ce)' },
  { label: 'Lo-Fi & Study', query: 'lofi chill beats study', genre: 'Lo-Fi', bg: 'linear-gradient(135deg, #dcfff7, #9eeedd)' },
  { label: 'Party & EDM', query: 'edm dance party hits', genre: 'EDM', bg: 'linear-gradient(135deg, #d6ff99, #9bf03a)' },
  { label: 'Rock & Indie', query: 'indie rock coldplay', genre: 'Rock', bg: 'linear-gradient(135deg, #cfe8ff, #99ccff)' },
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
  const [activeLang, setActiveLang] = useState('');
  const [activeGenre, setActiveGenre] = useState('');
  const [latestOnly, setLatestOnly] = useState(false);
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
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

  const runSearch = async (q = query, opts?: { remember?: boolean; lang?: string; genre?: string; latest?: boolean; nextPage?: number }) => {
    const clean = q.trim();
    if (!clean) return;
    const lang = opts?.lang !== undefined ? opts.lang : activeLang;
    const genre = opts?.genre !== undefined ? opts.genre : activeGenre;
    const latest = opts?.latest !== undefined ? opts.latest : latestOnly;
    const targetPage = opts?.nextPage ?? 1;

    setQuery(clean);
    setActiveLang(lang);
    setActiveGenre(genre);
    setHasSearched(true);
    if (targetPage === 1) {
      setLoading(true);
      setError(null);
      if (opts?.remember !== false) saveRecent(clean);
    } else {
      setLoadingMore(true);
    }

    try {
      const res = await api.search(clean, { page: targetPage, lang, genre, latestOnly: latest });
      setPage(targetPage);
      setHasMore(Boolean(res.hasMore));
      if (targetPage === 1) {
        setTracks(res.tracks);
        setArtists(res.artists);
        setPlaylists(res.playlists);
      } else {
        setTracks((prev) => {
          const seen = new Set(prev.map((t) => t.videoId));
          return [...prev, ...res.tracks.filter((t) => !seen.has(t.videoId))];
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2) return;
    const timer = window.setTimeout(() => {
      void runSearch(clean, { remember: false, nextPage: 1 });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [query]);

  const clearSearch = () => {
    setQuery('');
    setActiveLang('');
    setActiveGenre('');
    setHasSearched(false);
    setFilter('all');
    setPage(1);
    setHasMore(false);
    setTracks([]);
    setArtists([]);
    setPlaylists([]);
    setError(null);
  };

  const toggleLatest = () => {
    const next = !latestOnly;
    setLatestOnly(next);
    if (hasSearched && query.trim()) void runSearch(query, { remember: false, latest: next, nextPage: 1 });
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
            placeholder="Artists, songs, albums, playlists…"
            style={{ paddingRight: query ? 34 : 12 }}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveLang('');
              setActiveGenre('');
              if (!e.target.value.trim()) clearSearch();
            }}
            onKeyDown={(e) => e.key === 'Enter' && void runSearch(query, { remember: true, lang: '', genre: '', nextPage: 1 })}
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
        <button className="mz-pill-btn" style={{ flexShrink: 0, padding: '10px 14px' }} onClick={() => void runSearch(query, { remember: true, nextPage: 1 })} aria-label="Search">
          <Search size={15} />
        </button>
      </div>

      {hasSearched && (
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
          <button className="mz-ghost-btn" data-active={latestOnly} style={{ flexShrink: 0 }} onClick={toggleLatest}>
            Latest Only
          </button>
        </div>
      )}

      {loading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Searching songs, artists &amp; playlists…</p>}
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
              <button key={item} className="mz-ghost-btn" style={{ flexShrink: 0 }} onClick={() => void runSearch(item, { remember: true, lang: '', genre: '', nextPage: 1 })}>
                <Clock size={12} /> {item}
              </button>
            ))}
          </div>
        </section>
      )}

      {!loading && !hasSearched && !tracks.length && !artists.length && !playlists.length && (
        <section>
          <h3 style={{ margin: '2px 0 10px', fontSize: 15, fontWeight: 800 }}>Browse All Genres &amp; Languages</h3>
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
                onClick={() => {
                  setLatestOnly(true);
                  void runSearch(c.query, { remember: true, lang: c.lang || '', genre: c.genre || '', latest: true, nextPage: 1 });
                }}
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
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Playlists &amp; Albums ({playlists.length})</h3>
          <div className={filter === 'playlists' ? 'mz-grid-2' : 'mz-hscroll'}>
            {playlists.map((pl) => (
              <button
                key={pl.id}
                className="mz-card mz-card-interactive"
                style={{ width: filter === 'playlists' ? '100%' : 138, padding: 8, textAlign: 'left', flexShrink: 0 }}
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
          <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Songs ({tracks.length}{hasMore ? '+' : ''})</h3>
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
          {hasMore && (
            <button
              className="mz-ghost-btn"
              style={{ width: '100%', marginTop: 10, minHeight: 40 }}
              disabled={loadingMore}
              onClick={() => void runSearch(query, { remember: false, nextPage: page + 1 })}
            >
              {loadingMore ? 'Loading more songs…' : 'Load More Songs'}
            </button>
          )}
        </section>
      )}
    </div>
  );
}

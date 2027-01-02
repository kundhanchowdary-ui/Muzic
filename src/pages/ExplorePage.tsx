import { Compass, Play, Radio, Shuffle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TrackRow } from '../components/TrackRow';
import { api } from '../services/api';
import type { ArtistSummary, RadioStation, Track } from '../types/music';

interface ExplorePageProps {
  initialArtist?: string;
  preferredArtists?: string[];
  trendingArtists?: ArtistSummary[];
  activeVideoId?: string;
  likedIds: ReadonlySet<string>;
  onPlayTrack: (track: Track, list?: Track[], index?: number) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
}

const DIVERSE_POOL = [
  'The Weeknd', 'Taylor Swift', 'Kendrick Lamar', 'SZA', 'Dua Lipa',
  'Bad Bunny', 'BTS', 'Billie Eilish', 'Anirudh Ravichander', 'Diljit Dosanjh',
  'Burna Boy', 'Drake', 'Sid Sriram', 'Shreya Ghoshal', 'Karan Aujla',
  'Travis Scott', 'Sabrina Carpenter', 'NewJeans', 'A.R. Rahman', 'Coldplay',
];

export function ExplorePage(props: ExplorePageProps) {
  const chipPool = useMemo(() => {
    const names = [
      ...(props.preferredArtists ?? []),
      ...(props.trendingArtists ?? []).map((a) => a.name),
      ...DIVERSE_POOL,
    ];
    return [...new Set(names.filter(Boolean))].slice(0, 22);
  }, [props.preferredArtists, props.trendingArtists]);

  const pickInitial = () => {
    if (props.initialArtist) return props.initialArtist;
    if (props.preferredArtists?.length) {
      return props.preferredArtists[Math.floor(Math.random() * props.preferredArtists.length)]!;
    }
    return DIVERSE_POOL[Math.floor(Math.random() * DIVERSE_POOL.length)]!;
  };

  const [view, setView] = useState<'artists' | 'radio'>('artists');
  const [seed, setSeed] = useState<string>(pickInitial);
  const [latestOnly, setLatestOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [artists, setArtists] = useState<ArtistSummary[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [radioQuery, setRadioQuery] = useState('');

  const discover = async (artistOrMood: string, targetPage = 1, latest = latestOnly) => {
    const clean = artistOrMood.trim();
    if (!clean) return;
    setView('artists');
    setSeed(clean);
    if (targetPage === 1) {
      setLoading(true);
      setError(null);
    } else {
      setLoadingMore(true);
    }
    try {
      const res = await api.related(clean, clean, targetPage, latest);
      setPage(targetPage);
      setHasMore(Boolean(res.hasMore));
      if (targetPage === 1) {
        setArtists(res.artists);
        setTracks(res.tracks);
      } else {
        setTracks((prev) => {
          const seen = new Set(prev.map((t) => t.videoId));
          return [...prev, ...res.tracks.filter((t) => !seen.has(t.videoId))];
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to discover artists right now.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const shuffleArtist = () => {
    const candidates = chipPool.filter((c) => c.toLowerCase() !== seed.toLowerCase());
    const next = candidates[Math.floor(Math.random() * candidates.length)] || DIVERSE_POOL[0]!;
    void discover(next, 1, latestOnly);
  };

  const loadRadio = async (q = '') => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.radio(q);
      setStations(res.stations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live radio stations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const next = props.initialArtist || seed;
    void discover(next, 1, latestOnly);
  }, [props.initialArtist]);

  useEffect(() => {
    if (view === 'radio' && stations.length === 0) void loadRadio();
  }, [view]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <button className="mz-ghost-btn" data-active={view === 'artists'} style={{ flex: 1, minWidth: 0 }} onClick={() => setView('artists')}>
          <Compass size={14} /> Explore
        </button>
        <button className="mz-ghost-btn" data-active={view === 'radio'} style={{ flex: 1, minWidth: 0 }} onClick={() => setView('radio')}>
          <Radio size={14} /> Radio (50k+)
        </button>
      </div>

      {view === 'artists' ? (
        <>
          <div style={{ display: 'flex', gap: 6, minWidth: 0 }}>
            <input
              className="mz-input"
              aria-label="Explore artist, genre, or language"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              placeholder="Artist, genre, or language…"
              onKeyDown={(e) => e.key === 'Enter' && void discover(seed, 1, latestOnly)}
            />
            <button className="mz-ghost-btn" style={{ flexShrink: 0 }} onClick={shuffleArtist} title="Shuffle Artist" aria-label="Shuffle Artist">
              <Shuffle size={15} />
            </button>
            <button className="mz-pill-btn" style={{ flexShrink: 0, padding: '10px 14px' }} onClick={() => void discover(seed, 1, latestOnly)}>Go</button>
          </div>

          <div className="mz-hscroll">
            <button
              className="mz-ghost-btn"
              data-active={latestOnly}
              style={{ flexShrink: 0 }}
              onClick={() => {
                const next = !latestOnly;
                setLatestOnly(next);
                void discover(seed, 1, next);
              }}
            >
              Latest Only
            </button>
            {chipPool.map((c) => (
              <button
                key={c}
                className="mz-ghost-btn"
                data-active={c.toLowerCase() === seed.toLowerCase()}
                style={{ flexShrink: 0 }}
                onClick={() => void discover(c, 1, latestOnly)}
              >
                {c}
              </button>
            ))}
          </div>

          {loading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Discovering songs &amp; artists…</p>}
          {error && <div className="mz-error-box">{error}</div>}

          {artists.length > 0 && (
            <section>
              <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Similar &amp; Different Artists</h3>
              <div className="mz-hscroll">
                {artists.map((a) => (
                  <button
                    key={a.id}
                    className="mz-card mz-card-interactive"
                    style={{ width: 112, padding: 8, textAlign: 'center', flexShrink: 0 }}
                    onClick={() => void discover(a.name, 1, latestOnly)}
                  >
                    <img
                      src={a.artwork || 'https://placehold.co/100x100/CBE9FF/0A2540?text=A'}
                      alt={a.name}
                      style={{ width: 62, height: 62, borderRadius: '50%', objectFit: 'cover', margin: '0 auto 6px', display: 'block', border: '2px solid var(--accent)' }}
                    />
                    <div style={{ fontSize: 11.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-ink)' }}>{a.genre || a.language || 'Explore'}</div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {tracks.length > 0 && (
            <section>
              <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>
                Tracks for “{seed}” ({tracks.length}{hasMore ? '+' : ''})
              </h3>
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
                  onClick={() => void discover(seed, page + 1, latestOnly)}
                >
                  {loadingMore ? 'Loading more songs…' : 'Load More Songs'}
                </button>
              )}
            </section>
          )}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 6, minWidth: 0 }}>
            <input
              className="mz-input"
              aria-label="Search global FM and radio stations"
              placeholder="Search 50,000+ FM & radio stations…"
              value={radioQuery}
              onChange={(e) => setRadioQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void loadRadio(radioQuery)}
            />
            <button className="mz-pill-btn" style={{ flexShrink: 0 }} onClick={() => void loadRadio(radioQuery)}>Find</button>
          </div>
          {loading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading radio stations…</p>}
          {error && <div className="mz-error-box">{error}</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {stations.map((st) => (
              <button
                key={st.stationuuid}
                className="mz-card mz-card-interactive"
                style={{ padding: 10, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', width: '100%' }}
                onClick={() =>
                  props.onPlayTrack(
                    {
                      id: st.stationuuid,
                      videoId: st.stationuuid,
                      title: st.name,
                      artist: `${st.country} Live Radio`,
                      durationSec: 0,
                      artwork: st.favicon,
                      source: 'radio',
                      streamUrl: st.url,
                    },
                    [],
                    0,
                  )
                }
              >
                <img src={st.favicon || 'https://placehold.co/64x64/CBE9FF/0A2540?text=FM'} alt="" style={{ width: 42, height: 42, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{st.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{st.country} · {st.bitrate} kbps</div>
                </div>
                <span
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, var(--accent-bright), var(--accent))',
                    color: 'var(--accent-contrast)',
                    display: 'grid',
                    placeItems: 'center',
                    boxShadow: '0 3px 10px var(--accent-glow)',
                    flexShrink: 0,
                  }}
                >
                  <Play size={14} fill="currentColor" />
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

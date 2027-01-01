import { Compass, Play, Radio } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TrackRow } from '../components/TrackRow';
import { api } from '../services/api';
import type { ArtistSummary, RadioStation, Track } from '../types/music';

interface ExplorePageProps {
  initialArtist?: string;
  activeVideoId?: string;
  likedIds: ReadonlySet<string>;
  onPlayTrack: (track: Track, list?: Track[], index?: number) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
}

const CHIPS = ['Arijit Singh', 'The Weeknd', 'Diljit Dosanjh', 'Anirudh', 'BTS', 'Karan Aujla', 'Billie Eilish', 'Bad Bunny'];

export function ExplorePage(props: ExplorePageProps) {
  const [view, setView] = useState<'artists' | 'radio'>('artists');
  const [seed, setSeed] = useState(props.initialArtist || 'Arijit Singh');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [artists, setArtists] = useState<ArtistSummary[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [stations, setStations] = useState<RadioStation[]>([]);
  const [radioQuery, setRadioQuery] = useState('');

  const discover = async (artistOrMood: string) => {
    setView('artists');
    setLoading(true);
    setError(null);
    setSeed(artistOrMood);
    try {
      const res = await api.related(artistOrMood, artistOrMood);
      setArtists(res.artists);
      setTracks(res.tracks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to discover artists right now.');
    } finally {
      setLoading(false);
    }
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
    void discover(props.initialArtist || 'Arijit Singh');
  }, [props.initialArtist]);

  useEffect(() => {
    if (view === 'radio' && stations.length === 0) void loadRadio();
  }, [view]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="mz-ghost-btn" data-active={view === 'artists'} style={{ flex: 1 }} onClick={() => setView('artists')}>
          <Compass size={14} /> Explore Artists
        </button>
        <button className="mz-ghost-btn" data-active={view === 'radio'} style={{ flex: 1 }} onClick={() => setView('radio')}>
          <Radio size={14} /> Global Radio (50k+)
        </button>
      </div>

      {view === 'artists' ? (
        <>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="mz-input"
              aria-label="Explore artist, genre, or language"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              placeholder="Artist, genre, or language…"
              onKeyDown={(e) => e.key === 'Enter' && void discover(seed)}
            />
            <button className="mz-pill-btn" onClick={() => void discover(seed)}>Go</button>
          </div>

          <div className="mz-hscroll">
            {CHIPS.map((c) => (
              <button key={c} className="mz-ghost-btn" style={{ flexShrink: 0 }} onClick={() => void discover(c)}>
                {c}
              </button>
            ))}
          </div>

          {loading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Discovering different artists & songs…</p>}
          {error && <div className="mz-error-box">{error}</div>}

          {artists.length > 0 && (
            <section>
              <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Similar & Different Artists</h3>
              <div className="mz-hscroll">
                {artists.map((a) => (
                  <button
                    key={a.id}
                    className="mz-card mz-card-interactive"
                    style={{ width: 120, padding: 10, textAlign: 'center', flexShrink: 0 }}
                    onClick={() => void discover(a.name)}
                  >
                    <img
                      src={a.artwork || 'https://placehold.co/100x100/CBE9FF/0A2540?text=A'}
                      alt={a.name}
                      style={{ width: 66, height: 66, borderRadius: '50%', objectFit: 'cover', margin: '0 auto 6px', display: 'block', border: '2px solid var(--accent)' }}
                    />
                    <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent-ink)' }}>{a.genre || 'Explore'}</div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {tracks.length > 0 && (
            <section>
              <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800 }}>Fresh Tracks for “{seed}”</h3>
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
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="mz-input"
              aria-label="Search global FM and radio stations"
              placeholder="Search 50,000+ FM & radio stations…"
              value={radioQuery}
              onChange={(e) => setRadioQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void loadRadio(radioQuery)}
            />
            <button className="mz-pill-btn" onClick={() => void loadRadio(radioQuery)}>Find</button>
          </div>
          {loading && <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading radio stations…</p>}
          {error && <div className="mz-error-box">{error}</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {stations.map((st) => (
              <button
                key={st.stationuuid}
                className="mz-card mz-card-interactive"
                style={{ padding: 10, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}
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
                <img src={st.favicon || 'https://placehold.co/64x64/CBE9FF/0A2540?text=FM'} alt="" style={{ width: 42, height: 42, borderRadius: 10, objectFit: 'cover' }} />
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

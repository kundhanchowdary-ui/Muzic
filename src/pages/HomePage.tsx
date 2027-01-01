import { Play, RefreshCw, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { TrackRow } from '../components/TrackRow';
import type { ArtistSummary, DailyMix, PlaylistSummary, Track } from '../types/music';
import type { ListenerProfile } from '../utils/tasteModel';

interface HomePageProps {
  loading: boolean;
  feedError?: string | null;
  onRetryFeed?: () => void;
  feedTracks: Track[];
  personalizedTracks: Track[];
  trendingArtists: ArtistSummary[];
  trendingPlaylists: PlaylistSummary[];
  dailyMixes: DailyMix[];
  profile: ListenerProfile;
  discoveryShare: number;
  activeVideoId?: string;
  likedIds: ReadonlySet<string>;
  onPlayTrack: (track: Track, list?: Track[], index?: number) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onRefreshDaylist: () => void;
  onExploreArtist: (artist: string) => void;
  onOpenPlaylist: (pl: PlaylistSummary) => void;
  onOpenSync: () => void;
  onCustomizeTaste: () => void;
}

export function HomePage(props: HomePageProps) {
  const { dailyMixes, feedTracks, personalizedTracks, trendingArtists, trendingPlaylists, profile, discoveryShare } = props;
  const [filterChip, setFilterChip] = useState<'all' | 'daylist' | 'playlists' | 'artists'>('all');
  const [selectedMix, setSelectedMix] = useState<DailyMix | null>(null);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const daylist = dailyMixes.find((m) => m.kind === 'daylist');
  const otherMixes = dailyMixes.filter((m) => m.kind !== 'daylist');
  const topGenres = profile.topGenres(3).map((g) => g.name);
  const topLangs = profile.topLanguages(2).map((l) => l.name);
  const quickPicks = personalizedTracks.length >= 6 ? personalizedTracks : feedTracks;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--accent-ink)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {greeting}
          </div>
          <h1 style={{ margin: '2px 0 0', fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>Muzic</h1>
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <button className="mz-ghost-btn" onClick={props.onOpenSync}>
            Sync Spotify
          </button>
          <button className="mz-icon-btn" onClick={props.onRefreshDaylist} title="Rotate Daylist" aria-label="Rotate Daylist">
            <RefreshCw size={15} />
          </button>
        </div>
      </div>

      <div className="mz-hscroll">
        {(['all', 'daylist', 'playlists', 'artists'] as const).map((chip) => (
          <button
            key={chip}
            className="mz-ghost-btn"
            data-active={filterChip === chip}
            style={{ textTransform: 'capitalize', flexShrink: 0 }}
            onClick={() => setFilterChip(chip)}
          >
            {chip === 'all' ? 'All' : chip === 'daylist' ? 'Daylist & Mixes' : chip}
          </button>
        ))}
        <button className="mz-ghost-btn" style={{ flexShrink: 0 }} onClick={props.onCustomizeTaste}>
          <Sparkles size={12} color="var(--accent-ink)" /> Customize Taste
        </button>
      </div>

      {(filterChip === 'all' || filterChip === 'daylist') && daylist && (
        <section
          className="mz-card"
          style={{
            padding: 18,
            background: 'linear-gradient(145deg, rgba(255,255,255,0.92), rgba(192,233,255,0.82) 58%, rgba(182,255,104,0.42))',
            borderColor: 'rgba(63,130,0,0.34)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span
              style={{
                fontSize: 10,
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 99,
                background: 'linear-gradient(135deg, var(--accent-bright), var(--accent))',
                color: 'var(--accent-contrast)',
                boxShadow: '0 3px 10px var(--accent-glow)',
              }}
            >
              YOUR DAYLIST · {Math.round(discoveryShare * 100)}% DISCOVERY
            </span>
            <Sparkles size={16} color="var(--accent-ink)" />
          </div>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: 'var(--text)' }}>{daylist.title}</h2>
          <p style={{ margin: '5px 0 14px', fontSize: 12.5, color: 'var(--text-muted)' }}>
            {topGenres.length ? `Genres: ${topGenres.join(', ')}` : 'Learns from your tastes & skips'}
            {topLangs.length ? ` · ${topLangs.join(', ')}` : ''}
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="mz-pill-btn"
              style={{ flex: 1 }}
              disabled={!daylist.tracks.length}
              onClick={() => daylist.tracks[0] && props.onPlayTrack(daylist.tracks[0], daylist.tracks, 0)}
            >
              <Play size={14} fill="currentColor" /> Play Daylist
            </button>
            <button
              className="mz-ghost-btn"
              onClick={() => setSelectedMix(selectedMix?.id === daylist.id ? null : daylist)}
            >
              {selectedMix?.id === daylist.id ? 'Hide' : `${daylist.tracks.length} songs`}
            </button>
          </div>
        </section>
      )}

      {selectedMix && (
        <section className="mz-card" style={{ padding: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: 14 }}>{selectedMix.title}</strong>
            <button className="mz-ghost-btn" onClick={() => setSelectedMix(null)}>Close</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {selectedMix.tracks.map((t, idx) => (
              <TrackRow
                key={`${t.videoId}-${idx}`}
                track={t}
                active={props.activeVideoId === t.videoId}
                liked={props.likedIds.has(t.videoId)}
                onPlay={() => props.onPlayTrack(t, selectedMix.tracks, idx)}
                onToggleLike={() => props.onToggleLike(t)}
                onAddToQueue={() => props.onAddToQueue(t)}
              />
            ))}
          </div>
        </section>
      )}

      {(filterChip === 'all' || filterChip === 'daylist') && otherMixes.length > 0 && (
        <section>
          <h3 style={{ margin: '0 0 10px', fontSize: 16, fontWeight: 800 }}>Made For You</h3>
          <div className="mz-hscroll">
            {otherMixes.map((mix) => (
              <button
                key={mix.id}
                className="mz-card mz-card-interactive"
                style={{ width: 148, padding: 10, textAlign: 'left', flexShrink: 0 }}
                onClick={() => setSelectedMix(mix)}
              >
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, height: 112, borderRadius: 10, overflow: 'hidden', background: 'var(--bg-elevated)', marginBottom: 8 }}>
                  {mix.tracks.slice(0, 4).map((t, i) => (
                    <img key={i} src={t.artwork || 'https://placehold.co/80x80/CBE9FF/0A2540?text=M'} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ))}
                </div>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent-ink)' }}>{mix.badge}</div>
                <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mix.title}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {(filterChip === 'all' || filterChip === 'playlists') && trendingPlaylists.length > 0 && (
        <section>
          <h3 style={{ margin: '0 0 10px', fontSize: 16, fontWeight: 800 }}>Trending Playlists & Albums</h3>
          <div className="mz-hscroll">
            {trendingPlaylists.map((pl) => (
              <button
                key={pl.id}
                className="mz-card mz-card-interactive"
                style={{ width: 144, padding: 10, textAlign: 'left', flexShrink: 0 }}
                onClick={() => props.onOpenPlaylist(pl)}
              >
                <img
                  src={pl.artwork || 'https://placehold.co/160x160/CBE9FF/0A2540?text=PL'}
                  alt={pl.title}
                  style={{ width: '100%', height: 116, borderRadius: 10, objectFit: 'cover', marginBottom: 8 }}
                />
                <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.title}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pl.subtitle}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {(filterChip === 'all' || filterChip === 'artists') && trendingArtists.length > 0 && (
        <section>
          <h3 style={{ margin: '0 0 10px', fontSize: 16, fontWeight: 800 }}>Popular Artists</h3>
          <div className="mz-hscroll">
            {trendingArtists.map((a) => (
              <button
                key={a.id}
                style={{ width: 96, textAlign: 'center', flexShrink: 0 }}
                onClick={() => props.onExploreArtist(a.name)}
              >
                <img
                  src={a.artwork || 'https://placehold.co/120x120/CBE9FF/0A2540?text=A'}
                  alt={a.name}
                  style={{
                    width: 82,
                    height: 82,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    margin: '0 auto 6px',
                    display: 'block',
                    border: '2.5px solid var(--accent)',
                    boxShadow: '0 6px 18px rgba(116, 224, 0, 0.28)',
                  }}
                />
                <div style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {filterChip === 'all' && (
        <section>
          <h3 style={{ margin: '0 0 10px', fontSize: 16, fontWeight: 800 }}>
            {personalizedTracks.length >= 6 ? 'Quick Picks For You' : 'Quick Picks'}
          </h3>
          {props.loading && !quickPicks.length ? (
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>Loading zero-account music feed…</p>
          ) : props.feedError && !quickPicks.length ? (
            <div className="mz-error-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span>{props.feedError}</span>
              {props.onRetryFeed && (
                <button className="mz-ghost-btn" onClick={props.onRetryFeed}>Retry</button>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {quickPicks.slice(0, 20).map((t, idx) => (
                <TrackRow
                  key={`${t.videoId}-${idx}`}
                  track={t}
                  active={props.activeVideoId === t.videoId}
                  liked={props.likedIds.has(t.videoId)}
                  onPlay={() => props.onPlayTrack(t, quickPicks, idx)}
                  onToggleLike={() => props.onToggleLike(t)}
                  onAddToQueue={() => props.onAddToQueue(t)}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

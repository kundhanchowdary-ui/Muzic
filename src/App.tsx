import { useEffect, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ImporterPanel } from './components/ImporterPanel';
import { OnboardingModal } from './components/OnboardingModal';
import { PlayerBar } from './components/PlayerBar';
import { PlaylistModal } from './components/PlaylistModal';
import { TopBar, type MainTab, type SubPage } from './components/TopBar';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useMuzicStore } from './hooks/useMuzicStore';
import { AboutPage } from './pages/AboutPage';
import { ExplorePage } from './pages/ExplorePage';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { SearchPage } from './pages/SearchPage';
import { SettingsPage } from './pages/SettingsPage';
import { api } from './services/api';
import type { ArtistSummary, PlaylistSummary, Track } from './types/music';
import { checkForAppUpdate, type UpdateCheckResult } from './utils/updateCheck';

export function App() {
  const [page, setPage] = useState<SubPage>('home');
  const [exploreSeed, setExploreSeed] = useState<string | undefined>(undefined);
  const [showImporter, setShowImporter] = useState(false);
  const [activePlaylist, setActivePlaylist] = useState<PlaylistSummary | null>(null);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [feedTracks, setFeedTracks] = useState<Track[]>([]);
  const [trendingArtists, setTrendingArtists] = useState<ArtistSummary[]>([]);
  const [trendingPlaylists, setTrendingPlaylists] = useState<PlaylistSummary[]>([]);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateCheckResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const store = useMuzicStore(feedTracks);
  const player = useAudioPlayer((track, listenedMs, skipped) => {
    store.recordOutcome(track, listenedMs, skipped);
  });

  const loadHome = (langs: string[] = store.onboarding.languages) => {
    setLoadingFeed(true);
    setFeedError(null);
    return api
      .home(langs)
      .then((res) => {
        setFeedTracks(res.tracks);
        setTrendingArtists(res.artists);
        setTrendingPlaylists(res.playlists ?? []);
      })
      .catch((err) => {
        setFeedError(err instanceof Error ? err.message : 'Unable to reach music feed right now.');
      })
      .finally(() => {
        setLoadingFeed(false);
      });
  };

  const langKey = store.onboarding.languages.join(',');

  useEffect(() => {
    void loadHome(store.onboarding.languages);
  }, [langKey]);

  useEffect(() => {
    void checkForAppUpdate()
      .then((res) => { if (res.hasUpdate) setAvailableUpdate(res); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const syncId = params.get('spotifySyncId');
    if (!syncId) return;
    window.history.replaceState({}, '', '/');
    void api
      .claimSpotifySync(syncId)
      .then((res) => {
        store.importCollections(res.collections as never, res.userName);
        setPage('library');
      })
      .catch(() => {});
  }, []);

  const openArtistExplore = (artist: string) => {
    setExploreSeed(artist);
    setPage('explore');
  };

  const toggleTopSubpage = (target: 'settings' | 'about') => {
    setPage((cur) => (cur === target ? 'home' : target));
  };

  const appModalOpen = !store.onboardingDone || Boolean(activePlaylist) || showImporter;
  const anyOverlayOpen = appModalOpen || playerExpanded;

  return (
    <div className="mz-phone-stage">
      <div className="mz-mobile-app">
        <TopBar
          activePage={page}
          inert={anyOverlayOpen}
          onGoHome={() => setPage('home')}
          onGoSearch={() => setPage('search')}
          onTogglePage={toggleTopSubpage}
        />

        <main className="mz-scroll" inert={anyOverlayOpen || undefined}>
          {toast && (
            <div
              className="mz-card"
              role="status"
              style={{
                marginBottom: 10,
                padding: '9px 12px',
                fontSize: 12,
                fontWeight: 800,
                color: 'var(--accent-contrast)',
                background: 'var(--accent-soft)',
                borderColor: 'var(--accent-ink-soft)',
              }}
            >
              {toast}
            </div>
          )}
          {availableUpdate && (
            <div
              className="mz-card"
              style={{
                marginBottom: 10,
                padding: '9px 11px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                borderColor: 'var(--accent-ink-soft)',
                background: 'var(--accent-soft)',
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent-contrast)' }}>
                Update v{availableUpdate.latestVersion} ready
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <a
                  href={availableUpdate.downloadUrl}
                  download="Muzic-universal.apk"
                  className="mz-pill-btn"
                  style={{ minHeight: 30, padding: '4px 12px', fontSize: 11.5, textDecoration: 'none' }}
                >
                  Update
                </a>
                <button className="mz-ghost-btn" style={{ minHeight: 30, padding: '4px 10px', fontSize: 11.5 }} onClick={() => setAvailableUpdate(null)}>
                  Later
                </button>
              </div>
            </div>
          )}
          <div key={page} className="mz-page-enter">
            {page === 'home' && (
              <HomePage
                loading={loadingFeed}
                feedError={feedError}
                onRetryFeed={() => void loadHome()}
                feedTracks={feedTracks}
                personalizedTracks={store.personalizedPool}
                trendingArtists={trendingArtists}
                trendingPlaylists={trendingPlaylists}
                dailyMixes={store.dailyMixes}
                profile={store.profile}
                discoveryShare={store.discoveryShare}
                activeVideoId={player.state.current?.videoId}
                likedIds={store.likedIds}
                onPlayTrack={player.playTrack}
                onToggleLike={store.toggleLike}
                onAddToQueue={player.addToQueue}
                onRefreshDaylist={store.refreshDaylist}
                onExploreArtist={openArtistExplore}
                onOpenPlaylist={setActivePlaylist}
                onOpenSync={() => setShowImporter(true)}
                onCustomizeTaste={store.reopenOnboarding}
              />
            )}
            {page === 'search' && (
              <SearchPage
                activeVideoId={player.state.current?.videoId}
                likedIds={store.likedIds}
                onPlayTrack={player.playTrack}
                onToggleLike={store.toggleLike}
                onAddToQueue={player.addToQueue}
                onExploreArtist={openArtistExplore}
                onOpenPlaylist={setActivePlaylist}
              />
            )}
            {page === 'explore' && (
              <ExplorePage
                initialArtist={exploreSeed}
                preferredArtists={store.onboarding.artists}
                trendingArtists={trendingArtists}
                activeVideoId={player.state.current?.videoId}
                likedIds={store.likedIds}
                onPlayTrack={player.playTrack}
                onToggleLike={store.toggleLike}
                onAddToQueue={player.addToQueue}
              />
            )}
            {page === 'library' && (
              <LibraryPage
                liked={store.liked}
                history={store.history}
                playlists={store.playlists}
                profile={store.profile}
                discoveryShare={store.discoveryShare}
                connectedAccounts={store.connectedAccounts}
                activeVideoId={player.state.current?.videoId}
                likedIds={store.likedIds}
                onPlayTrack={player.playTrack}
                onToggleLike={store.toggleLike}
                onAddToQueue={player.addToQueue}
                onTogglePin={store.togglePinPlaylist}
                onCreatePlaylist={store.createPlaylist}
                onOpenImport={() => setShowImporter(true)}
              />
            )}
            {page === 'settings' && (
              <SettingsPage
                playerStyle={store.playerStyle}
                quality={store.quality}
                remix={player.state.remix}
                eqGains={player.state.eqGains}
                addons={store.addons}
                onSetPlayerStyle={store.setPlayerStyle}
                onSetQuality={store.setQuality}
                onSetRemix={player.setRemix}
                onSetEq={player.setEqGains}
                onAddAddon={store.addAddon}
                onToggleAddon={store.toggleAddon}
                onCustomizeTaste={store.reopenOnboarding}
              />
            )}
            {page === 'about' && <AboutPage />}
          </div>
        </main>

        <PlayerBar
          player={player.state}
          playerStyle={store.playerStyle}
          liked={player.state.current ? store.likedIds.has(player.state.current.videoId) : false}
          likedIds={store.likedIds}
          offlineIds={store.offlineIds}
          miniInert={appModalOpen}
          onExpandedChange={setPlayerExpanded}
          onToggleLike={(t) => store.toggleLike(t ?? player.state.current!)}
          onMarkOffline={store.markOfflineSaved}
          onAddToQueue={player.addToQueue}
          onPlayTrack={player.playTrack}
          onTogglePlay={player.togglePlay}
          onNext={player.next}
          onPrev={player.prev}
          onSeek={player.seek}
          onToggleShuffle={player.toggleShuffle}
          onCycleRepeat={player.cycleRepeat}
          onPlayQueueItem={(track, idx) => player.playTrack(track, player.state.queue, idx)}
          onRemoveQueueItem={player.removeFromQueue}
          onMoveQueueItem={player.moveInQueue}
          onOpenEq={() => setPage('settings')}
          onExploreArtist={openArtistExplore}
        />

        <BottomNav activePage={page} inert={anyOverlayOpen} onSelect={(tab: MainTab) => setPage(tab)} />

        {!store.onboardingDone && (
          <OnboardingModal
            initial={store.onboarding}
            onComplete={(prefs, tracks) => {
              store.saveOnboarding(prefs, tracks);
              void loadHome(prefs.languages);
              setPage('home');
              setToast(`Personalized for ${prefs.languages.slice(0, 3).join(', ') || 'your taste'} (${tracks.length} songs ready)`);
              window.setTimeout(() => setToast(null), 4000);
            }}
            onSkip={() => store.saveOnboarding(store.onboarding, [])}
          />
        )}

        {activePlaylist && (
          <PlaylistModal
            playlist={activePlaylist}
            activeVideoId={player.state.current?.videoId}
            likedIds={store.likedIds}
            onClose={() => setActivePlaylist(null)}
            onPlayTrack={player.playTrack}
            onToggleLike={store.toggleLike}
            onAddToQueue={player.addToQueue}
          />
        )}

        {showImporter && (
          <ImporterPanel
            onClose={() => setShowImporter(false)}
            onImported={(cols, name) => store.importCollections(cols, name)}
          />
        )}
      </div>
    </div>
  );
}

export default App;

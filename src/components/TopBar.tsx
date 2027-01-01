import { Disc3, Info, Search, Settings } from 'lucide-react';

export type MainTab = 'home' | 'search' | 'explore' | 'library';
export type SubPage = MainTab | 'settings' | 'about';

interface TopBarProps {
  activePage: SubPage;
  inert?: boolean;
  onGoSearch: () => void;
  onTogglePage: (page: 'settings' | 'about') => void;
  onGoHome: () => void;
}

export function TopBar({ activePage, inert, onGoSearch, onTogglePage, onGoHome }: TopBarProps) {
  return (
    <header className="mz-topbar" inert={inert || undefined}>
      <button
        onClick={onGoHome}
        className="mz-pill-btn"
        style={{
          width: 38,
          height: 38,
          minHeight: 38,
          padding: 0,
          borderRadius: 12,
          flexShrink: 0,
        }}
        aria-label="Muzic Home"
      >
        <Disc3 size={19} color="var(--accent-contrast)" />
      </button>

      <button className="mz-top-search" onClick={onGoSearch} aria-label="Search music">
        <Search size={15} color="var(--accent-ink)" />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Search songs, artists, playlists…
        </span>
      </button>

      <button
        className="mz-icon-btn"
        data-active={activePage === 'settings'}
        onClick={() => onTogglePage('settings')}
        title="EQ, Remix & Settings"
        aria-label="EQ, Remix & Settings"
      >
        <Settings size={17} />
      </button>

      <button
        className="mz-icon-btn"
        data-active={activePage === 'about'}
        onClick={() => onTogglePage('about')}
        title="About Muzic"
        aria-label="About Muzic"
      >
        <Info size={17} />
      </button>
    </header>
  );
}

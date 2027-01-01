import { Compass, Home, Library, Search } from 'lucide-react';
import type { MainTab, SubPage } from './TopBar';

interface BottomNavProps {
  activePage: SubPage;
  inert?: boolean;
  onSelect: (tab: MainTab) => void;
}

const TABS: { id: MainTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'library', label: 'Library', icon: Library },
];

export function BottomNav({ activePage, inert, onSelect }: BottomNavProps) {
  return (
    <nav className="mz-bottom-nav" aria-label="Primary Navigation" inert={inert || undefined}>
      {TABS.map((t) => {
        const Icon = t.icon;
        const active = activePage === t.id;
        return (
          <button
            key={t.id}
            className="mz-bottom-tab"
            data-active={active}
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(t.id)}
          >
            <span className="mz-bottom-pill">
              <Icon size={19} strokeWidth={active ? 2.5 : 2} />
            </span>
            <span>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

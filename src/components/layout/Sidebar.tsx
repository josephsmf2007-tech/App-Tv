import {
  Heart,
  Home,
  Library,
  Search,
  Settings,
} from 'lucide-react';
import { NavSection, Track } from '../../types/music';
import { CoverArt } from '../ui/CoverArt';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  favoritesCount: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  onOpenNowPlaying: () => void;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof Home }[] = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'buscar', label: 'Buscar', icon: Search },
  { id: 'biblioteca', label: 'Biblioteca', icon: Library },
  { id: 'favoritos', label: 'Favoritos', icon: Heart },
  { id: 'ajustes', label: 'Ajustes', icon: Settings },
];

export function Sidebar({
  activeSection,
  onNavigate,
  favoritesCount,
  currentTrack,
  isPlaying,
  onOpenNowPlaying,
}: SidebarProps) {
  return (
    <aside
      aria-label="Navegación principal"
      className="flex h-full w-64 shrink-0 flex-col border-r border-white/[0.07] bg-[#0b0b0e] px-5 py-7 lg:w-72"
    >
      {/* Brand Logo */}
      <button
        type="button"
        data-tv-item="true"
        onClick={() => onNavigate('inicio')}
        className="tv-focusable tv-focusable-btn mb-10 flex items-center gap-3.5 rounded-xl px-2 py-2 text-left"
      >
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e50914] shadow-[0_8px_24px_rgba(229,9,20,0.35)]">
          <svg
            viewBox="0 0 24 24"
            className="h-6 w-6 text-white"
            fill="none"
            aria-hidden="true"
          >
            <rect x="4" y="9" width="2.4" height="6" rx="1.2" fill="currentColor" />
            <rect x="8.8" y="5" width="2.4" height="14" rx="1.2" fill="currentColor" />
            <rect x="13.6" y="7.5" width="2.4" height="9" rx="1.2" fill="currentColor" />
            <rect x="18.4" y="10" width="2.2" height="4" rx="1.1" fill="currentColor" />
          </svg>
        </div>
        <span className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          SONORA <span className="text-[#e50914]">TV</span>
        </span>
      </button>

      {/* Primary Navigation */}
      <nav className="flex flex-1 flex-col gap-1.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-tv-item="true"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`tv-focusable tv-focusable-nav flex items-center justify-between rounded-xl px-4 py-3.5 text-left text-base font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white/[0.10] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100'
              }`}
            >
              <span className="flex items-center gap-4">
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    isActive ? 'text-[#e50914]' : 'text-zinc-400'
                  }`}
                  strokeWidth={isActive ? 2.25 : 1.9}
                />
                <span>{item.label}</span>
              </span>
              {item.id === 'favoritos' && favoritesCount > 0 && (
                <span className="font-mono-time text-xs text-zinc-400">
                  {favoritesCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Compact Re-entry to Full-Screen Player when a track is loaded */}
      {currentTrack && (
        <button
          type="button"
          data-tv-item="true"
          onClick={onOpenNowPlaying}
          className="tv-focusable tv-focusable-btn mb-4 flex items-center gap-3 rounded-xl bg-white/[0.07] p-2.5 text-left transition-colors hover:bg-white/[0.12]"
        >
          <CoverArt
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            monogram={currentTrack.coverMonogram}
            accent={currentTrack.coverAccent}
            className="h-11 w-11 shrink-0 rounded-lg"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-sm font-semibold text-white">
              {currentTrack.title}
            </p>
            <p className="truncate text-xs text-zinc-400">
              {isPlaying ? 'Reproduciendo' : 'En pausa'} · Abrir
            </p>
          </div>
        </button>
      )}

      {/* Quiet Remote Legend */}
      <div className="border-t border-white/[0.07] px-2 pt-5 text-xs leading-relaxed text-zinc-500">
        <p className="text-zinc-400">Control remoto</p>
        <p className="mt-1">Flechas · OK · Atrás · Reproducir</p>
      </div>
    </aside>
  );
}

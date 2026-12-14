import { LayoutDashboard, LogIn, ShieldCheck } from 'lucide-react';
import type { GameSlug } from '../../types/database.ts';
import { GameLogo } from '../shared/GameLogo.tsx';

export type AppView = 'public' | 'login' | 'dashboard';

interface NavbarPillProps {
  currentView: AppView;
  activeGame: GameSlug;
  isAuthorized: boolean;
  userEmail: string | null;
  onSelectGame: (game: GameSlug) => void;
  onNavigate: (view: AppView) => void;
}

const GAME_TABS: { id: GameSlug; label: string }[] = [
  { id: 'pubgm', label: 'PUBG Mobile' },
  { id: 'ml', label: 'Mobile Legends' },
  { id: 'ff', label: 'Free Fire' },
];

export function NavbarPill({
  currentView,
  activeGame,
  isAuthorized,
  userEmail,
  onSelectGame,
  onNavigate,
}: NavbarPillProps) {
  return (
    <header className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-4 sm:gap-8">
      {/* Zone 1: Single-line brand wordmark */}
      <button
        type="button"
        onClick={() => onNavigate('public')}
        className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#74C686] rounded-xl"
      >
        <span className="w-9 h-9 rounded-2xl bg-[#385E72] text-white flex items-center justify-center font-display font-extrabold text-sm">
          EP
        </span>
        <span className="text-lg font-display font-extrabold tracking-tight text-[#1A1D1F] whitespace-nowrap">
          Esport Peninjauan
        </span>
      </button>

      {/* Zone 2: Floating Pill Navigation Tabs */}
      <nav
        aria-label="Navigasi Cabang Game"
        className="hidden md:flex items-center gap-1.5 p-1.5 bg-white rounded-full border border-[#E6EBE8]"
      >
        {GAME_TABS.map((tab) => {
          const isActive = currentView === 'public' && activeGame === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onSelectGame(tab.id);
                onNavigate('public');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#74C686] text-white'
                  : 'bg-[#F4F5F6] text-[#6F767E] hover:text-[#1A1D1F] hover:bg-[#EAECEB]'
              }`}
            >
              <GameLogo game={tab.id} size="xs" className="rounded-md" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single Primary Action */}
      <div className="flex items-center shrink-0">
        {isAuthorized ? (
          <button
            type="button"
            onClick={() =>
              onNavigate(currentView === 'dashboard' ? 'public' : 'dashboard')
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#385E72] hover:bg-[#2F5062] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={userEmail ?? undefined}
          >
            {currentView === 'dashboard' ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-[#82D193]" />
                <span>Lihat Klasemen</span>
              </>
            ) : (
              <>
                <LayoutDashboard className="w-3.5 h-3.5 text-[#82D193]" />
                <span>Panel Panitia</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1A1D1F] hover:bg-[#313639] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Login Panitia</span>
          </button>
        )}
      </div>
    </header>
  );
}

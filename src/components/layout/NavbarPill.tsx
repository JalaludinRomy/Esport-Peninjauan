import { LayoutDashboard, LogIn, ShieldCheck } from 'lucide-react';
import type { GameSlug } from '../../types/database.ts';
import { GAME_THEME } from '../../lib/assets.ts';
import { GameLogo, WebBrandLogo } from '../shared/GameLogo.tsx';

export type AppView = 'public' | 'login' | 'dashboard';

interface NavbarPillProps {
  currentView: AppView;
  activeGame: GameSlug;
  isAuthorized: boolean;
  userEmail: string | null;
  siteName?: string;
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
  siteName = 'Esport Peninjauan',
  onSelectGame,
  onNavigate,
}: NavbarPillProps) {
  return (
    <header className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-4 sm:gap-8">
      {/* Zone 1: Brand logo & single-line wordmark */}
      <button
        type="button"
        onClick={() => onNavigate('public')}
        className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl"
      >
        <WebBrandLogo size="lg" />
        <span className="text-lg font-display font-extrabold tracking-tight text-[#12161F] whitespace-nowrap">
          {siteName}
        </span>
      </button>

      {/* Zone 2: Floating Pill Navigation Tabs with per-game esports colors */}
      <nav
        aria-label="Navigasi Cabang Game"
        className="hidden md:flex items-center gap-1.5 p-1.5 bg-white rounded-full border border-[#E2E7EF]"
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
                  ? GAME_THEME[tab.id].activePill
                  : 'bg-[#F3F5F8] text-[#64748B] hover:text-[#12161F] hover:bg-[#E7ECF3] border border-transparent'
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
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={userEmail ?? undefined}
          >
            {currentView === 'dashboard' ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5 text-[#FDE047]" />
                <span>Lihat Klasemen</span>
              </>
            ) : (
              <>
                <LayoutDashboard className="w-3.5 h-3.5 text-[#FDE047]" />
                <span>Panel Panitia</span>
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#12161F] hover:bg-[#1E293B] text-white text-xs font-semibold border border-[#F2A900]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-[#F2A900]" />
            <span>Login Panitia</span>
          </button>
        )}
      </div>
    </header>
  );
}

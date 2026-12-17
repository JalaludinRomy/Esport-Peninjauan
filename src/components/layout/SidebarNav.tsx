import {
  ArrowRight,
  Crosshair,
  Flame,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Settings,
  ShieldCheck,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import type { GameSlug } from '../../types/database.ts';
import type { AuthUserProfile } from '../../lib/api.ts';
import { GameLogo, WebBrandLogo } from '../shared/GameLogo.tsx';
import type { AppView, DashboardSection } from './NavbarPill.tsx';

interface SidebarNavProps {
  currentView: AppView;
  activeGame: GameSlug;
  dashboardSection: DashboardSection;
  isAuthorized: boolean;
  user: AuthUserProfile | null;
  siteName?: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectGame: (game: GameSlug) => void;
  onSelectDashboardSection: (section: DashboardSection) => void;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
}

function getAllowedGames(user: AuthUserProfile | null): GameSlug[] {
  if (!user || user.role === 'super_admin') return ['pubgm', 'ml', 'ff'];
  if (user.role === 'panitia_pubgm') return ['pubgm'];
  if (user.role === 'panitia_ml') return ['ml'];
  return ['ff'];
}

export function SidebarNav({
  currentView,
  activeGame,
  dashboardSection,
  isAuthorized,
  user,
  siteName = 'Esport Peninjauan',
  mobileOpen,
  onCloseMobile,
  onSelectGame,
  onSelectDashboardSection,
  onNavigate,
  onLogout,
}: SidebarNavProps) {
  const allowedGames = getAllowedGames(user);
  const isSuperAdmin = user?.role === 'super_admin';

  const navContent = (
    <div className="flex flex-col justify-between h-full gap-6">
      <div className="space-y-5">
        {/* Mobile drawer brand strip */}
        <div className="flex lg:hidden items-center justify-between gap-2 pb-3 border-b border-[#E6EAF2] dark:border-[#1F273B]">
          <div className="flex items-center gap-2.5 min-w-0">
            <WebBrandLogo size="md" />
            <div className="min-w-0">
              <p className="text-sm font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9] truncate">
                {siteName}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                Portal Turnamen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
            className="w-8 h-8 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Utama */}
        <div className="space-y-1.5">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Navigasi Portal
          </p>

          <button
            type="button"
            onClick={() => {
              onNavigate('public');
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
              currentView === 'public'
                ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-[0_6px_18px_rgba(134,82,240,0.28)]'
                : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]'
            }`}
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span className="truncate">Portal Publik</span>
          </button>

          {isAuthorized && (
            <button
              type="button"
              onClick={() => {
                onSelectDashboardSection('overview');
                onNavigate('dashboard');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                currentView === 'dashboard' && dashboardSection === 'overview'
                  ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-[0_6px_18px_rgba(134,82,240,0.28)]'
                  : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span className="truncate">Dasbor {isSuperAdmin ? 'Admin' : 'Panitia'}</span>
            </button>
          )}
        </div>

        {/* Divisi Game */}
        <div className="space-y-1.5">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Divisi Turnamen
          </p>

          {(
            [
              { id: 'pubgm' as GameSlug, label: 'PUBG Mobile', Icon: Crosshair },
              { id: 'ml' as GameSlug, label: 'Mobile Legends', Icon: Swords },
              { id: 'ff' as GameSlug, label: 'Free Fire', Icon: Flame },
            ]
          )
            .filter((g) => !isAuthorized || allowedGames.includes(g.id))
            .map((game) => {
              const isActive = isAuthorized
                ? currentView === 'dashboard' && dashboardSection === game.id
                : currentView === 'public' && activeGame === game.id;
              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => {
                    onSelectGame(game.id);
                    if (isAuthorized && currentView === 'dashboard') {
                      onSelectDashboardSection(game.id);
                    } else if (isAuthorized) {
                      onSelectDashboardSection(game.id);
                      onNavigate('dashboard');
                    } else {
                      onNavigate('public');
                    }
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#6B35D9] dark:text-[#DDD6FE] border border-[#8652F0]/30'
                      : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <GameLogo game={game.id} size="xs" className="rounded-md shrink-0" />
                    <span className="truncate">{game.label}</span>
                  </span>
                  {isActive && (
                    <span className="w-2 h-2 rounded-full bg-[#00B878] shrink-0" />
                  )}
                </button>
              );
            })}
        </div>

        {/* Pengaturan / Akses */}
        <div className="space-y-1.5">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
            Sistem &amp; Akun
          </p>

          {isAuthorized ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onSelectDashboardSection('settings');
                  onNavigate('dashboard');
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                  currentView === 'dashboard' && dashboardSection === 'settings'
                    ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-[0_6px_18px_rgba(134,82,240,0.28)]'
                    : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]'
                }`}
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span className="truncate">Pengaturan</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onLogout();
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="truncate">Keluar Sesi</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                onNavigate('login');
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                currentView === 'login'
                  ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-[0_6px_18px_rgba(134,82,240,0.28)]'
                  : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]'
              }`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span className="truncate">Masuk Panitia</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom EP Feature Card matching visual reference */}
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-2xl p-4 text-white bg-gradient-to-br from-[#34237D] via-[#5D41D8] to-[#009A72] shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-display font-extrabold leading-snug">
                {siteName}
              </p>
              <p className="text-[11px] text-white/80 mt-1 leading-relaxed">
                Satu Platform, Banyak Turnamen Real-Time.
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center text-[#50F020] shrink-0">
              <Trophy className="w-4 h-4" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isAuthorized) {
                if (currentView === 'public') {
                  onSelectDashboardSection('overview');
                  onNavigate('dashboard');
                } else {
                  onNavigate('public');
                }
              } else {
                onNavigate('login');
              }
              onCloseMobile();
            }}
            className="mt-3 w-full py-2 px-3 rounded-xl bg-[#00B878] hover:bg-[#00A56B] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {isAuthorized
                ? currentView === 'public'
                  ? 'Buka Dasbor'
                  : 'Lihat Publik'
                : 'Portal Panitia'}
            </span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <p className="px-2 text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] flex items-center justify-between">
          <span>EP Platform</span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#50F020]" />
            Supabase Sync
          </span>
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        aria-label="Sidebar Navigasi EP"
        className="hidden lg:flex flex-col w-60 shrink-0 bg-white dark:bg-[#121826] border-r border-[#E6EAF2] dark:border-[#1F273B] px-3.5 py-5"
      >
        <div className="sticky top-5 h-[calc(100vh-7rem)]">{navContent}</div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-white dark:bg-[#121826] border-r border-[#E6EAF2] dark:border-[#1F273B] p-4 overflow-y-auto shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}

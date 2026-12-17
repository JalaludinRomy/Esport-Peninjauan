import { useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Calculator,
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FolderOpen,
  Gamepad2,
  GitBranch,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Settings,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { GameSlug } from '../../types/database.ts';
import type { AuthUserProfile } from '../../lib/api.ts';
import { GameLogo, WebBrandLogo } from '../shared/GameLogo.tsx';
import type {
  AppView,
  DashboardOverviewTab,
  DashboardSection,
  GameWorkspaceSubTab,
  PublicFocusSection,
} from './NavbarPill.tsx';

export type SidebarActiveKey =
  | 'dashboard'
  | 'public_beranda'
  | 'game_pubgm'
  | 'game_ml'
  | 'game_ff'
  | 'turnamen'
  | 'tim_pemain'
  | 'pendaftaran'
  | 'jadwal'
  | 'scoring'
  | 'klasemen'
  | 'bracket'
  | 'mvp'
  | 'pengumuman'
  | 'dokumen'
  | 'panitia'
  | 'pengaturan'
  | 'login';

interface SidebarNavProps {
  currentView: AppView;
  activeGame: GameSlug;
  dashboardSection: DashboardSection;
  publicFocus: PublicFocusSection;
  dashboardOverviewTab: DashboardOverviewTab;
  dashboardGameSubTab: GameWorkspaceSubTab;
  isAuthorized: boolean;
  user: AuthUserProfile | null;
  siteName?: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectPublicFocus: (focus: PublicFocusSection, targetGame?: GameSlug) => void;
  onDispatchDashboard: (
    section: DashboardSection,
    opts?: {
      overviewTab?: DashboardOverviewTab;
      game?: GameSlug;
      gameSubTab?: GameWorkspaceSubTab;
      openRegModal?: boolean;
    },
  ) => void;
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
  publicFocus,
  dashboardOverviewTab,
  dashboardGameSubTab,
  isAuthorized,
  user,
  siteName = 'Esport Peninjauan',
  mobileOpen,
  onCloseMobile,
  onSelectPublicFocus,
  onDispatchDashboard,
  onNavigate,
  onLogout,
}: SidebarNavProps) {
  const allowedGames = getAllowedGames(user);
  const isSuperAdmin = user?.role === 'super_admin';
  const [gamesExpanded, setGamesExpanded] = useState(false);

  const primaryBrGame: GameSlug = allowedGames.includes('pubgm')
    ? 'pubgm'
    : allowedGames.includes('ff')
      ? 'ff'
      : allowedGames[0];

  const activeBrForWorkspace: GameSlug =
    activeGame === 'pubgm' || activeGame === 'ff'
      ? allowedGames.includes(activeGame)
        ? activeGame
        : primaryBrGame
      : primaryBrGame;

  const activeGameAllowed: GameSlug = allowedGames.includes(activeGame)
    ? activeGame
    : allowedGames[0];

  const resolveActiveKey = (): SidebarActiveKey => {
    if (currentView === 'login') return 'login';
    if (currentView === 'public') {
      if (publicFocus === 'klasemen') return 'klasemen';
      if (publicFocus === 'bracket') return 'bracket';
      if (publicFocus === 'mvp') return 'mvp';
      if (publicFocus === 'pengumuman') return 'pengumuman';
      if (publicFocus === 'jadwal') return 'jadwal';
      if (publicFocus === 'dokumen') return 'dokumen';
      return 'public_beranda';
    }
    if (dashboardSection === 'settings') return 'pengaturan';
    if (dashboardSection === 'overview') {
      if (dashboardOverviewTab === 'posts') return 'pengumuman';
      if (dashboardOverviewTab === 'seasons') return 'turnamen';
      if (dashboardOverviewTab === 'committee') return 'panitia';
      return 'dashboard';
    }
    if (dashboardGameSubTab === 'daftar') return 'tim_pemain';
    if (dashboardGameSubTab === 'input') return 'scoring';
    if (dashboardGameSubTab === 'mvp') return 'mvp';
    if (dashboardSection === 'ml') return 'bracket';
    return 'klasemen';
  };

  const activeKey = resolveActiveKey();

  const itemClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold transition-all duration-150 cursor-pointer ${
      active
        ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-[0_6px_16px_rgba(134,82,240,0.28)]'
        : 'text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] hover:text-[#12161F] dark:hover:text-white'
    }`;

  const iconClass = (active: boolean) =>
    `w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#64748B] dark:text-[#94A3B8]'}`;

  const handlePublicNav = (focus: PublicFocusSection, targetGame?: GameSlug) => {
    onSelectPublicFocus(focus, targetGame);
    onCloseMobile();
  };

  const handleDashNav = (
    section: DashboardSection,
    opts?: {
      overviewTab?: DashboardOverviewTab;
      game?: GameSlug;
      gameSubTab?: GameWorkspaceSubTab;
      openRegModal?: boolean;
    },
  ) => {
    onDispatchDashboard(section, opts);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col justify-between h-full gap-4">
      <div className="space-y-1">
        {/* Mobile Drawer Header */}
        <div className="flex lg:hidden items-center justify-between gap-2 pb-3 mb-2 border-b border-[#E6EAF2] dark:border-[#1F273B]">
          <div className="flex items-center gap-2.5 min-w-0">
            <WebBrandLogo size="md" />
            <div className="min-w-0">
              <p className="text-sm font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9] truncate">
                {siteName}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {isAuthorized ? 'Portal Manajemen' : 'Portal Publik'}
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

        {isAuthorized ? (
          <>
            {/* 1. Dashboard */}
            <button
              type="button"
              onClick={() => handleDashNav('overview', { overviewTab: 'bento' })}
              className={itemClass(activeKey === 'dashboard')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <LayoutDashboard className={iconClass(activeKey === 'dashboard')} />
                <span className="truncate">Dashboard</span>
              </span>
            </button>

            {/* 2. Game (Expandable PUBGM / ML / FF scoped to permissions) */}
            <div>
              <button
                type="button"
                onClick={() => setGamesExpanded((v) => !v)}
                className={itemClass(false)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Gamepad2 className={iconClass(false)} />
                  <span className="truncate">Game</span>
                </span>
                {gamesExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                )}
              </button>

              {gamesExpanded && (
                <div className="mt-1 ml-3 pl-3 border-l border-[#E6EAF2] dark:border-[#1F273B] space-y-1">
                  {(['pubgm', 'ml', 'ff'] as GameSlug[])
                    .filter((g) => allowedGames.includes(g))
                    .map((g) => {
                      const isThisGame =
                        currentView === 'dashboard' && dashboardSection === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() =>
                            handleDashNav(g, { game: g, gameSubTab: 'daftar' })
                          }
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            isThisGame
                              ? 'bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#6B35D9] dark:text-[#DDD6FE]'
                              : 'text-[#64748B] dark:text-[#94A3B8] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]'
                          }`}
                        >
                          <GameLogo game={g} size="xs" className="rounded shrink-0" />
                          <span className="truncate">
                            {g === 'pubgm'
                              ? 'PUBG Mobile'
                              : g === 'ml'
                                ? 'Mobile Legends'
                                : 'Free Fire'}
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>

            {/* 3. Turnamen (Super Admin only) */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => handleDashNav('overview', { overviewTab: 'seasons' })}
                className={itemClass(activeKey === 'turnamen')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Trophy className={iconClass(activeKey === 'turnamen')} />
                  <span className="truncate">Turnamen</span>
                </span>
                <ChevronRight
                  className={`w-3.5 h-3.5 shrink-0 ${
                    activeKey === 'turnamen' ? 'text-white' : 'text-[#94A3B8]'
                  }`}
                />
              </button>
            )}

            {/* 4. Tim & Pemain */}
            <button
              type="button"
              onClick={() =>
                handleDashNav(activeGameAllowed, {
                  game: activeGameAllowed,
                  gameSubTab: 'daftar',
                })
              }
              className={itemClass(activeKey === 'tim_pemain')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Users className={iconClass(activeKey === 'tim_pemain')} />
                <span className="truncate">Tim &amp; Pemain</span>
              </span>
            </button>

            {/* 5. Pendaftaran */}
            <button
              type="button"
              onClick={() =>
                handleDashNav(activeGameAllowed, {
                  game: activeGameAllowed,
                  gameSubTab: 'daftar',
                  openRegModal: true,
                })
              }
              className={itemClass(activeKey === 'pendaftaran')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <ClipboardCheck className={iconClass(activeKey === 'pendaftaran')} />
                <span className="truncate">Pendaftaran</span>
              </span>
            </button>

            {/* 6. Jadwal & Pertandingan */}
            <button
              type="button"
              onClick={() =>
                handleDashNav(activeGameAllowed, {
                  game: activeGameAllowed,
                  gameSubTab: 'input',
                })
              }
              className={itemClass(false)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Calendar className={iconClass(false)} />
                <span className="truncate">Jadwal &amp; Pertandingan</span>
              </span>
            </button>

            {/* 7. Scoring */}
            <button
              type="button"
              onClick={() =>
                handleDashNav(activeGameAllowed, {
                  game: activeGameAllowed,
                  gameSubTab: 'input',
                })
              }
              className={itemClass(activeKey === 'scoring')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Calculator className={iconClass(activeKey === 'scoring')} />
                <span className="truncate">Scoring</span>
              </span>
            </button>

            {/* 8. Klasemen */}
            {(isSuperAdmin || allowedGames.includes('pubgm') || allowedGames.includes('ff')) && (
              <button
                type="button"
                onClick={() =>
                  handleDashNav(activeBrForWorkspace, {
                    game: activeBrForWorkspace,
                    gameSubTab: 'klasemen',
                  })
                }
                className={itemClass(activeKey === 'klasemen')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <BarChart3 className={iconClass(activeKey === 'klasemen')} />
                  <span className="truncate">Klasemen</span>
                </span>
              </button>
            )}

            {/* 9. Bracket */}
            {(isSuperAdmin || allowedGames.includes('ml')) && (
              <button
                type="button"
                onClick={() =>
                  handleDashNav('ml', {
                    game: 'ml',
                    gameSubTab: 'klasemen',
                  })
                }
                className={itemClass(activeKey === 'bracket')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <GitBranch className={iconClass(activeKey === 'bracket')} />
                  <span className="truncate">Bracket</span>
                </span>
              </button>
            )}

            {/* 10. Statistik & MVP */}
            <button
              type="button"
              onClick={() =>
                handleDashNav(activeGameAllowed, {
                  game: activeGameAllowed,
                  gameSubTab: 'mvp',
                })
              }
              className={itemClass(activeKey === 'mvp')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Award className={iconClass(activeKey === 'mvp')} />
                <span className="truncate">Statistik &amp; MVP</span>
              </span>
            </button>

            {/* 11. Pengumuman (Super Admin) */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => handleDashNav('overview', { overviewTab: 'posts' })}
                className={itemClass(activeKey === 'pengumuman')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Megaphone className={iconClass(activeKey === 'pengumuman')} />
                  <span className="truncate">Pengumuman</span>
                </span>
              </button>
            )}

            {/* 12. Dokumen (Super Admin -> Season & SK, Panitia -> Ringkasan SK) */}
            <button
              type="button"
              onClick={() =>
                handleDashNav('overview', {
                  overviewTab: isSuperAdmin ? 'seasons' : 'bento',
                })
              }
              className={itemClass(activeKey === 'dokumen')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FolderOpen className={iconClass(activeKey === 'dokumen')} />
                <span className="truncate">Dokumen</span>
              </span>
            </button>

            {/* 13. Panitia (Super Admin only) */}
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => handleDashNav('overview', { overviewTab: 'committee' })}
                className={itemClass(activeKey === 'panitia')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <UserCheck className={iconClass(activeKey === 'panitia')} />
                  <span className="truncate">Panitia</span>
                </span>
              </button>
            )}

            {/* 14. Pengaturan */}
            <button
              type="button"
              onClick={() => handleDashNav('settings')}
              className={itemClass(activeKey === 'pengaturan')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Settings className={iconClass(activeKey === 'pengaturan')} />
                <span className="truncate">Pengaturan</span>
              </span>
            </button>

            {/* Switch to Public View / Logout on mobile */}
            <div className="pt-2 mt-2 border-t border-[#E6EAF2] dark:border-[#1F273B] space-y-1">
              <button
                type="button"
                onClick={() => {
                  onNavigate('public');
                  onCloseMobile();
                }}
                className={itemClass(currentView === 'public')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Globe className={iconClass(currentView === 'public')} />
                  <span className="truncate">Portal Publik</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseMobile();
                  onLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="truncate">Keluar</span>
              </button>
            </div>
          </>
        ) : (
          <>
            {/* PUBLIC PORTAL MENU (STRICTLY NO ADMIN/PANITIA CONTROLS) */}
            <button
              type="button"
              onClick={() => handlePublicNav('beranda')}
              className={itemClass(activeKey === 'public_beranda')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <LayoutDashboard className={iconClass(activeKey === 'public_beranda')} />
                <span className="truncate">Beranda</span>
              </span>
            </button>

            <div>
              <button
                type="button"
                onClick={() => setGamesExpanded((v) => !v)}
                className={itemClass(false)}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Gamepad2 className={iconClass(false)} />
                  <span className="truncate">Game</span>
                </span>
                {gamesExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                )}
              </button>

              {gamesExpanded && (
                <div className="mt-1 ml-3 pl-3 border-l border-[#E6EAF2] dark:border-[#1F273B] space-y-1">
                  {(['pubgm', 'ml', 'ff'] as GameSlug[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => handlePublicNav('beranda', g)}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        activeGame === g
                          ? 'bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#6B35D9] dark:text-[#DDD6FE]'
                          : 'text-[#64748B] dark:text-[#94A3B8] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]'
                      }`}
                    >
                      <GameLogo game={g} size="xs" className="rounded shrink-0" />
                      <span className="truncate">
                        {g === 'pubgm'
                          ? 'PUBG Mobile'
                          : g === 'ml'
                            ? 'Mobile Legends'
                            : 'Free Fire'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                handlePublicNav(
                  'klasemen',
                  activeGame === 'ml' ? 'pubgm' : activeGame,
                )
              }
              className={itemClass(activeKey === 'klasemen')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <BarChart3 className={iconClass(activeKey === 'klasemen')} />
                <span className="truncate">Klasemen</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePublicNav('bracket', 'ml')}
              className={itemClass(activeKey === 'bracket')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <GitBranch className={iconClass(activeKey === 'bracket')} />
                <span className="truncate">Bracket</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePublicNav('mvp')}
              className={itemClass(activeKey === 'mvp')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Award className={iconClass(activeKey === 'mvp')} />
                <span className="truncate">Statistik &amp; MVP</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePublicNav('pengumuman')}
              className={itemClass(activeKey === 'pengumuman')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Megaphone className={iconClass(activeKey === 'pengumuman')} />
                <span className="truncate">Pengumuman</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePublicNav('jadwal')}
              className={itemClass(activeKey === 'jadwal')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Calendar className={iconClass(activeKey === 'jadwal')} />
                <span className="truncate">Jadwal &amp; Info</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handlePublicNav('dokumen')}
              className={itemClass(activeKey === 'dokumen')}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <FolderOpen className={iconClass(activeKey === 'dokumen')} />
                <span className="truncate">Dokumen SK</span>
              </span>
            </button>

            <div className="pt-2 mt-2 border-t border-[#E6EAF2] dark:border-[#1F273B]">
              <button
                type="button"
                onClick={() => {
                  onNavigate('login');
                  onCloseMobile();
                }}
                className={itemClass(activeKey === 'login')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <LogIn className={iconClass(activeKey === 'login')} />
                  <span className="truncate">Masuk Panitia</span>
                </span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* Bottom Promo Card matching Master Design Reference */}
      <div className="space-y-2.5 pt-2 shrink-0">
        <div className="relative overflow-hidden rounded-2xl p-4 text-white bg-gradient-to-br from-[#34237D] via-[#5D41D8] to-[#009A72] shadow-[0_10px_24px_rgba(93,65,216,0.22)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-display font-extrabold leading-snug">
                {siteName}
              </p>
              <p className="text-[11px] text-white/85 mt-0.5 leading-snug">
                One Platform. Multiple Games.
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
                  onDispatchDashboard('overview', { overviewTab: 'bento' });
                } else {
                  onNavigate('public');
                }
              } else {
                onNavigate('login');
              }
              onCloseMobile();
            }}
            className="mt-3 w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#00B878] to-[#2FD85A] hover:brightness-105 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {isAuthorized
                ? currentView === 'public'
                  ? 'Buka Dashboard'
                  : 'Portal Publik'
                : 'Portal Panitia'}
            </span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <p className="px-2 text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] flex items-center justify-between">
          <span className="inline-flex items-center gap-1">
            <Zap className="w-3 h-3 text-[#50F020]" />
            EP System
          </span>
          <span>Powered by Supabase</span>
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar (240px width matching Master Design) */}
      <aside
        aria-label="Sidebar Navigasi EP"
        className="hidden lg:flex flex-col w-60 shrink-0 bg-white dark:bg-[#121826] border-r border-[#E6EAF2] dark:border-[#1F273B] px-3 py-4"
      >
        <div className="sticky top-[74px] max-h-[calc(100vh-5.25rem)] overflow-y-auto pr-0.5 flex flex-col justify-between h-full">
          {navContent}
        </div>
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

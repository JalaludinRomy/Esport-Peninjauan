import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Settings,
  Sun,
  Trophy,
} from 'lucide-react';
import type { CommitteeRole, GameSlug } from '../../types/database.ts';
import type { AuthUserProfile } from '../../lib/api.ts';
import { GAME_META } from '../../lib/assets.ts';
import { parseTimestampMillis } from '../../lib/date.ts';
import { useTheme } from '../../lib/theme.tsx';
import type { NotificationItem } from '../../lib/tournamentHooks.ts';
import { GameLogo, WebBrandLogo } from '../shared/GameLogo.tsx';
import { UserAvatar } from '../shared/UserAvatar.tsx';

export type AppView = 'public' | 'login' | 'dashboard';
export type DashboardSection = 'overview' | 'pubgm' | 'ml' | 'ff' | 'settings';
export type PublicFocusSection =
  | 'beranda'
  | 'klasemen'
  | 'bracket'
  | 'tim'
  | 'mvp'
  | 'pengumuman'
  | 'jadwal'
  | 'dokumen';

export type DashboardOverviewTab = 'bento' | 'posts' | 'seasons' | 'committee';
export type GameWorkspaceSubTab = 'daftar' | 'input' | 'klasemen' | 'mvp';

export type DashboardNavIntent =
  | { kind: 'overview'; tab: DashboardOverviewTab; seq: number }
  | {
      kind: 'game';
      game: GameSlug;
      subTab: GameWorkspaceSubTab;
      openRegModal?: boolean;
      seq: number;
    }
  | { kind: 'settings'; seq: number };

interface NavbarPillProps {
  currentView: AppView;
  activeGame: GameSlug;
  dashboardSection: DashboardSection;
  isAuthorized: boolean;
  user: AuthUserProfile | null;
  notifications: NotificationItem[];
  siteName?: string;
  onSelectGame: (game: GameSlug) => void;
  onSelectDashboardSection: (section: DashboardSection) => void;
  onNavigate: (view: AppView) => void;
  onOpenProfileModal: () => void;
  onLogout: () => void;
  onToggleMobileSidebar?: () => void;
  onOpenNotificationsOverview?: () => void;
}

const GAME_TABS: { id: GameSlug; label: string }[] = [
  { id: 'pubgm', label: 'PUBG Mobile' },
  { id: 'ml', label: 'Mobile Legends' },
  { id: 'ff', label: 'Free Fire' },
];

const ROLE_LABELS: Record<CommitteeRole, string> = {
  super_admin: 'Super Admin',
  panitia_pubgm: 'Panitia PUBG',
  panitia_ml: 'Panitia ML',
  panitia_ff: 'Panitia FF',
};

const NOTIF_SEEN_KEY = 'ep_notif_last_seen_ms';

function readLastSeenMs(): number {
  try {
    const raw = window.localStorage.getItem(NOTIF_SEEN_KEY);
    const num = Number(raw ?? 0);
    return Number.isFinite(num) ? num : 0;
  } catch {
    return 0;
  }
}

function writeLastSeenMs(ms: number) {
  try {
    window.localStorage.setItem(NOTIF_SEEN_KEY, String(ms));
  } catch {
    // Ignore storage errors
  }
}

function formatRelativeTime(ts: string | null): string {
  const ms = parseTimestampMillis(ts);
  if (!ms) return 'Terbaru';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Baru saja';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}j lalu`;
  return `${Math.floor(diffSec / 86400)}h lalu`;
}

function getAllowedGamesForUser(user: AuthUserProfile | null): GameSlug[] {
  if (!user || user.role === 'super_admin') return ['pubgm', 'ml', 'ff'];
  if (user.role === 'panitia_pubgm') return ['pubgm'];
  if (user.role === 'panitia_ml') return ['ml'];
  return ['ff'];
}

export function NavbarPill({
  currentView,
  activeGame,
  dashboardSection,
  isAuthorized,
  user,
  notifications,
  siteName = 'Esport Peninjauan',
  onSelectGame,
  onSelectDashboardSection,
  onNavigate,
  onOpenProfileModal,
  onLogout,
  onToggleMobileSidebar,
}: NavbarPillProps) {
  const { isDark, toggleTheme } = useTheme();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [lastSeenMs, setLastSeenMs] = useState<number>(() => readLastSeenMs());

  const rightClusterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        rightClusterRef.current &&
        !rightClusterRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const unreadCount = useMemo(() => {
    if (notifications.length === 0) return 0;
    return notifications.filter((item) => {
      const ms = parseTimestampMillis(item.createdAt);
      return ms === 0 ? lastSeenMs === 0 : ms > lastSeenMs;
    }).length;
  }, [notifications, lastSeenMs]);

  const allowedGames = useMemo(() => getAllowedGamesForUser(user), [user]);
  const visibleGameTabs = useMemo(
    () =>
      isAuthorized
        ? GAME_TABS.filter((tab) => allowedGames.includes(tab.id))
        : GAME_TABS,
    [isAuthorized, allowedGames],
  );

  const markNotificationsRead = () => {
    const latestMs = notifications.reduce((max, item) => {
      const ms = parseTimestampMillis(item.createdAt);
      return ms > max ? ms : max;
    }, Date.now());
    setLastSeenMs(latestMs);
    writeLastSeenMs(latestMs);
  };

  const handleToggleNotif = () => {
    setProfileOpen(false);
    setNotifOpen((prev) => {
      const next = !prev;
      if (next && unreadCount > 0) {
        markNotificationsRead();
      }
      return next;
    });
  };

  const handleBrandClick = () => {
    if (isAuthorized) {
      onSelectDashboardSection('overview');
      onNavigate('dashboard');
    } else {
      onNavigate('public');
    }
  };

  const siteParts = siteName.trim().split(/\s+/);
  const brandFirst = siteParts[0] ?? 'Esport';
  const brandRest = siteParts.slice(1).join(' ');

  return (
    <header className="w-full ep-header-gradient text-white shadow-[0_6px_24px_rgba(134,82,240,0.18)] sticky top-0 z-30">
      <div className="w-full px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3">
        {/* Zone 1: Brand Lockup aligned cleanly with 240px desktop sidebar */}
        <div className="flex items-center gap-2.5 lg:w-56 min-w-0 shrink-0">
          {onToggleMobileSidebar && (
            <button
              type="button"
              onClick={onToggleMobileSidebar}
              aria-label="Buka menu navigasi"
              className="lg:hidden w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleBrandClick}
            className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-xl pr-1"
          >
            <WebBrandLogo
              size="lg"
              className="ring-2 ring-white/35 bg-white/15"
            />
            <div className="leading-tight">
              <span className="block text-sm sm:text-[15px] font-display font-extrabold tracking-tight text-white drop-shadow-xs">
                {brandFirst}
              </span>
              {brandRest && (
                <span className="block text-xs font-display font-bold text-white/90 tracking-tight">
                  {brandRest}
                </span>
              )}
            </div>
          </button>
        </div>

        {/* Zone 2: Master Design Center White Floating Pill for Game Switcher */}
        <nav
          aria-label="Navigasi Divisi Game"
          className="hidden md:flex items-center gap-1 p-1 bg-white/95 dark:bg-[#121826]/95 backdrop-blur-md rounded-full border border-white/60 dark:border-[#243242] shadow-[0_6px_22px_rgba(18,22,31,0.14)]"
        >
          {visibleGameTabs.map((tab) => {
            const isActive =
              currentView === 'dashboard' && (dashboardSection === 'pubgm' || dashboardSection === 'ml' || dashboardSection === 'ff')
                ? dashboardSection === tab.id
                : activeGame === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onSelectGame(tab.id);
                  if (isAuthorized && currentView === 'dashboard') {
                    onSelectDashboardSection(tab.id);
                    onNavigate('dashboard');
                  } else if (isAuthorized) {
                    onSelectDashboardSection(tab.id);
                    onNavigate('dashboard');
                  } else {
                    onNavigate('public');
                  }
                }}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-[0_4px_12px_rgba(134,82,240,0.35)]'
                    : 'text-[#334155] dark:text-[#CBD5E1] hover:text-[#12161F] dark:hover:text-white hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]'
                }`}
              >
                <GameLogo game={tab.id} size="xs" className="rounded-md" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Notification Bell + Theme Toggle + User Profile / Login */}
        <div
          ref={rightClusterRef}
          className="relative flex items-center gap-2 shrink-0"
        >
          {/* Notification Bell */}
          <button
            type="button"
            onClick={handleToggleNotif}
            aria-label="Notifikasi turnamen"
            aria-expanded={notifOpen}
            className="relative w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center ring-2 ring-[#20D8CF]">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {/* Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Aktifkan Light Mode' : 'Aktifkan Dark Mode'}
            title={isDark ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-[#FDE047]" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          {/* Notifications Dropdown */}
          {notifOpen && (
            <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white dark:bg-[#121826] rounded-3xl border border-[#E6EAF2] dark:border-[#1F273B] shadow-2xl z-40 overflow-hidden text-[#12161F] dark:text-[#F1F5F9]">
              <div className="px-5 py-3.5 border-b border-[#EEF2F6] dark:border-[#1F273B] flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Notifikasi Turnamen
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Pengumuman &amp; pembaruan skor resmi
                  </p>
                </div>
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={markNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8652F0] dark:text-[#A78BFA] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Tandai Dibaca
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {notifications.length === 0 ? (
                  <div className="py-8 px-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Belum ada pengumuman atau hasil pertandingan.
                  </div>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (isAuthorized) {
                          if (
                            item.game !== 'all' &&
                            allowedGames.includes(item.game)
                          ) {
                            onSelectGame(item.game);
                            onSelectDashboardSection(item.game);
                          } else {
                            onSelectDashboardSection('overview');
                          }
                          onNavigate('dashboard');
                        } else {
                          if (item.game !== 'all') {
                            onSelectGame(item.game);
                          }
                          onNavigate('public');
                        }
                        setNotifOpen(false);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] transition-colors flex items-start gap-3 cursor-pointer"
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                          item.kind === 'post'
                            ? 'bg-[#20D8CF]/15 text-[#0F9F97] dark:text-[#20D8CF]'
                            : 'bg-[#8652F0]/15 text-[#8652F0] dark:text-[#C4B5FD]'
                        }`}
                      >
                        {item.kind === 'post' ? (
                          <Megaphone className="w-3.5 h-3.5" />
                        ) : (
                          <Trophy className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-[#8652F0] dark:text-[#A78BFA] uppercase tracking-wide">
                            {item.game === 'all'
                              ? 'Semua Divisi'
                              : GAME_META[item.game].shortName}
                          </span>
                          <span className="text-[10px] font-mono-tabular text-[#94A3B8]">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] line-clamp-1">
                          {item.title}
                        </p>
                        {item.subtitle && (
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] line-clamp-1">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Authenticated Profile Menu OR Single Login CTA */}
          {isAuthorized && user ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setProfileOpen((prev) => !prev);
                }}
                aria-expanded={profileOpen}
                aria-label="Menu akun pengguna"
                className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/18 hover:bg-white/28 border border-white/30 text-white transition-colors cursor-pointer shrink-0 backdrop-blur-xs"
              >
                <UserAvatar
                  name={user.displayName}
                  avatarUrl={user.avatarUrl}
                  avatarFileId={user.avatarFileId}
                  size="sm"
                />
                <div className="hidden sm:block text-left max-w-[130px] leading-tight">
                  <p className="text-xs font-bold text-white truncate">
                    {user.displayName}
                  </p>
                  <p className="text-[10px] text-white/85 truncate">
                    {ROLE_LABELS[user.role]}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-white/85 shrink-0" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-12 w-72 bg-white dark:bg-[#121826] rounded-3xl border border-[#E6EAF2] dark:border-[#1F273B] shadow-2xl z-40 overflow-hidden text-[#12161F] dark:text-[#F1F5F9]">
                  <div className="p-4 bg-[#F4F5FA] dark:bg-[#1B2336] border-b border-[#E6EAF2] dark:border-[#1F273B] flex items-center gap-3">
                    <UserAvatar
                      name={user.displayName}
                      avatarUrl={user.avatarUrl}
                      avatarFileId={user.avatarFileId}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                        {user.displayName}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono-tabular truncate">
                        @{user.username}
                      </p>
                      <p className="text-[10px] font-semibold text-[#8652F0] dark:text-[#A78BFA] truncate">
                        {ROLE_LABELS[user.role]}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-2 border-b border-[#F1F5F9] dark:border-[#1F273B] text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    Email:{' '}
                    <span className="text-[#12161F] dark:text-[#F1F5F9] font-medium">
                      {user.email}
                    </span>
                  </div>

                  <div className="p-2 space-y-1">
                    {currentView !== 'dashboard' ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDashboardSection('overview');
                          onNavigate('dashboard');
                          setProfileOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] text-left text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-2.5 cursor-pointer"
                      >
                        <LayoutDashboard className="w-4 h-4 text-[#8652F0]" />
                        <span>Buka Dasbor</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('public');
                          setProfileOpen(false);
                        }}
                        className="w-full px-3 py-2 rounded-xl hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] text-left text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Globe className="w-4 h-4 text-[#20D8CF]" />
                        <span>Lihat Portal Publik</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenProfileModal();
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] text-left text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-2.5 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 text-[#8652F0]" />
                      <span>Profil &amp; Akun</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectDashboardSection('settings');
                        onNavigate('dashboard');
                        setProfileOpen(false);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 cursor-pointer ${
                        currentView === 'dashboard' &&
                        dashboardSection === 'settings'
                          ? 'bg-[#8652F0]/12 dark:bg-[#8652F0]/25 text-[#8652F0] dark:text-[#DDD6FE]'
                          : 'hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] text-[#12161F] dark:text-[#F1F5F9]'
                      }`}
                    >
                      <Settings className="w-4 h-4 text-[#00B878]" />
                      <span>Pengaturan</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout();
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-red-50 dark:hover:bg-red-500/15 text-left text-xs font-semibold text-red-600 dark:text-red-400 flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : currentView !== 'login' ? (
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[#12161F] hover:bg-[#F4F5FA] text-xs font-bold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#8652F0]" />
              <span>Masuk Panitia</span>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

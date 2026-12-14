import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  Cloud,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Moon,
  Settings,
  Sun,
  Trophy,
} from 'lucide-react';
import type { CommitteeRole, GameSlug } from '../../types/database.ts';
import type { AuthUserProfile } from '../../lib/api.ts';
import { GAME_META, GAME_THEME } from '../../lib/assets.ts';
import { parseTimestampMillis } from '../../lib/date.ts';
import {
  signInWithGoogleDrive,
  signOutGoogleDrive,
  useGoogleDriveAuth,
} from '../../lib/googleDrive.ts';
import { useTheme } from '../../lib/theme.tsx';
import { useToast } from '../../lib/toast.tsx';
import type { NotificationItem } from '../../lib/tournamentHooks.ts';
import { GameLogo, WebBrandLogo } from '../shared/GameLogo.tsx';
import { UserAvatar } from '../shared/UserAvatar.tsx';

export type AppView = 'public' | 'login' | 'dashboard';
export type DashboardSection = 'overview' | 'pubgm' | 'ml' | 'ff' | 'settings';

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
}

const GAME_TABS: { id: GameSlug; label: string }[] = [
  { id: 'pubgm', label: 'PUBG Mobile' },
  { id: 'ml', label: 'Mobile Legends' },
  { id: 'ff', label: 'Free Fire' },
];

const ROLE_LABELS: Record<CommitteeRole, string> = {
  super_admin: 'Super Admin',
  panitia_pubgm: 'Panitia PUBG Mobile',
  panitia_ml: 'Panitia Mobile Legends',
  panitia_ff: 'Panitia Free Fire',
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
}: NavbarPillProps) {
  const { isDark, toggleTheme } = useTheme();
  const toast = useToast();
  const driveAuth = useGoogleDriveAuth();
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

  return (
    <header className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-3 sm:gap-5">
      {/* Zone 1: Brand logo & single-line wordmark */}
      <button
        type="button"
        onClick={handleBrandClick}
        className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl"
      >
        <WebBrandLogo size="lg" />
        <span className="text-base sm:text-lg font-display font-extrabold tracking-tight text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap">
          {siteName}
        </span>
      </button>

      {/* Zone 2: Floating Pill Navigation Tabs */}
      <nav
        aria-label="Navigasi Menu Utama"
        className="hidden md:flex items-center gap-1.5 p-1.5 bg-white dark:bg-[#131C26] rounded-full border border-[#E2E7EF] dark:border-[#243242]"
      >
        {isAuthorized && (
          <button
            type="button"
            onClick={() => {
              onSelectDashboardSection('overview');
              onNavigate('dashboard');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              currentView === 'dashboard' && dashboardSection === 'overview'
                ? 'bg-[#1D4ED8] text-white shadow-sm'
                : 'bg-[#F3F5F8] dark:bg-[#1A2430] text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9] hover:bg-[#E7ECF3] dark:hover:bg-[#243242] border border-transparent'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Dashboard</span>
          </button>
        )}

        {visibleGameTabs.map((tab) => {
          const isActive = isAuthorized
            ? currentView === 'dashboard' && dashboardSection === tab.id
            : currentView === 'public' && activeGame === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onSelectGame(tab.id);
                if (isAuthorized) {
                  onSelectDashboardSection(tab.id);
                  onNavigate('dashboard');
                } else {
                  onNavigate('public');
                }
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? GAME_THEME[tab.id].activePill
                  : 'bg-[#F3F5F8] dark:bg-[#1A2430] text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9] hover:bg-[#E7ECF3] dark:hover:bg-[#243242] border border-transparent'
              }`}
            >
              <GameLogo game={tab.id} size="xs" className="rounded-md" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Theme Toggle + Notification Bell + User Profile Menu */}
      <div
        ref={rightClusterRef}
        className="relative flex items-center gap-2 shrink-0"
      >
        {/* Light / Dark Mode Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Aktifkan Light Mode' : 'Aktifkan Dark Mode'}
          title={isDark ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#131C26] hover:bg-[#F8FAFC] dark:hover:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] text-[#12161F] dark:text-[#FBBF24] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-[#475569]" />}
        </button>

        {/* Notification Bell */}
        <button
          type="button"
          onClick={handleToggleNotif}
          aria-label="Notifikasi turnamen"
          aria-expanded={notifOpen}
          className="relative w-10 h-10 rounded-full bg-white dark:bg-[#131C26] hover:bg-[#F8FAFC] dark:hover:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] text-[#12161F] dark:text-[#F1F5F9] flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EA580C] text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center ring-2 ring-[#F3F5F8] dark:ring-[#0B1117]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Notifications Dropdown */}
        {notifOpen && (
          <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white dark:bg-[#131C26] rounded-3xl border border-[#E2E7EF] dark:border-[#243242] shadow-xl z-40 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#EEF2F6] dark:border-[#243242] flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                  Notifikasi Turnamen
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Pengumuman terbaru & pembaruan match resmi
                </p>
              </div>
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={markNotificationsRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Tandai dibaca
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {notifications.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Belum ada notifikasi pengumuman atau hasil pertandingan.
                </div>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isAuthorized) {
                        if (item.game !== 'all' && allowedGames.includes(item.game)) {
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
                    className="w-full text-left px-4 py-3 hover:bg-[#F8FAFC] dark:hover:bg-[#1A2430] transition-colors flex items-start gap-3 cursor-pointer"
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        item.kind === 'post'
                          ? 'bg-[#FFEDD5] dark:bg-[#EA580C]/20 text-[#EA580C] dark:text-[#FB923C]'
                          : 'bg-[#DBEAFE] dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-[#60A5FA]'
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
                        <span className="text-[10px] font-bold text-[#1D4ED8] dark:text-[#60A5FA] uppercase tracking-wide">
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

        {/* Authenticated Profile Menu (Top-Right Only) OR Login CTA */}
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
              className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white dark:bg-[#131C26] hover:bg-[#F8FAFC] dark:hover:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] transition-colors cursor-pointer shrink-0"
            >
              <UserAvatar
                name={user.displayName}
                avatarUrl={user.avatarUrl}
                avatarFileId={user.avatarFileId}
                size="sm"
              />
              <span className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] max-w-[96px] sm:max-w-[140px] truncate">
                {user.displayName}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 top-12 w-76 bg-white dark:bg-[#131C26] rounded-3xl border border-[#E2E7EF] dark:border-[#243242] shadow-xl z-40 overflow-hidden">
                <div className="p-4 bg-[#F8FAFC] dark:bg-[#1A2430] border-b border-[#EEF2F6] dark:border-[#243242] flex items-center gap-3">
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
                    <p className="text-[10px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] truncate">
                      {ROLE_LABELS[user.role]}
                    </p>
                  </div>
                </div>

                <div className="px-4 py-2 border-b border-[#F1F5F9] dark:border-[#243242] text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                  Email: <span className="text-[#12161F] dark:text-[#F1F5F9] font-medium">{user.email}</span>
                </div>

                {/* Google Drive OAuth status inside profile menu */}
                {driveAuth.configured && (
                  <div className="px-4 py-2.5 border-b border-[#F1F5F9] dark:border-[#243242] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Cloud className={`w-4 h-4 shrink-0 ${driveAuth.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#64748B]'}`} />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                          {driveAuth.connected ? 'Google Drive Aktif' : 'Google Drive'}
                        </p>
                        <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {driveAuth.connected
                            ? driveAuth.userEmail ?? 'Terhubung'
                            : 'Belum terhubung'}
                        </p>
                      </div>
                    </div>
                    {driveAuth.connected ? (
                      <button
                        type="button"
                        onClick={() => {
                          void signOutGoogleDrive().then(() => {
                            toast.info('Google Drive diputuskan');
                          });
                        }}
                        className="px-2.5 py-1 rounded-full bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-300 text-[10px] font-bold cursor-pointer"
                      >
                        Putuskan
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          void signInWithGoogleDrive()
                            .then(() => {
                              toast.success('Google Drive terhubung');
                            })
                            .catch((err) => {
                              toast.error(
                                'Gagal menghubungkan Google Drive',
                                err instanceof Error ? err.message : undefined,
                              );
                            });
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#EFF6FF] dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-[#60A5FA] text-[10px] font-bold cursor-pointer"
                      >
                        Hubungkan
                      </button>
                    )}
                  </div>
                )}

                <div className="p-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onOpenProfileModal();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-[#EFF6FF] dark:hover:bg-[#1A2430] text-left text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-2.5 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 text-[#EA580C]" />
                    <span>Foto Profil, Reset Email & Password</span>
                  </button>

                  {user.role === 'super_admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDashboardSection('settings');
                        onNavigate('dashboard');
                        setProfileOpen(false);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 cursor-pointer ${
                        currentView === 'dashboard' && dashboardSection === 'settings'
                          ? 'bg-[#EFF6FF] dark:bg-[#1D4ED8]/25 text-[#1D4ED8] dark:text-[#93C5FD]'
                          : 'hover:bg-[#EFF6FF] dark:hover:bg-[#1A2430] text-[#12161F] dark:text-[#F1F5F9]'
                      }`}
                    >
                      <Settings className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
                      <span>Pengaturan Web, Logo & Database</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-red-50 dark:hover:bg-red-500/15 text-left text-xs font-semibold text-red-600 dark:text-red-400 flex items-center gap-2.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Keluar Akun</span>
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('login')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#12161F] dark:bg-[#1A2430] hover:bg-[#1E293B] text-white text-xs font-semibold border border-[#F2A900]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-[#F2A900]" />
            <span>Login Panitia</span>
          </button>
        )}
      </div>
    </header>
  );
}

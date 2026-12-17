import { useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Gamepad2, Loader2, ShieldCheck, Trophy, Users } from 'lucide-react';
import type { GameSlug } from './types/database.ts';
import { logoutAuthSession } from './lib/api.ts';
import { sanitizeRealMediaUrl } from './lib/initials.ts';
import { fetchCachedImageUrl } from './lib/storage.ts';
import { ThemeProvider } from './lib/theme.tsx';
import { ToastProvider, useToast } from './lib/toast.tsx';
import {
  useAuthSession,
  useNotificationsFeed,
  useSeasonsRealtime,
  useSiteSettingsRealtime,
} from './lib/tournamentHooks.ts';
import {
  NavbarPill,
  type AppView,
  type DashboardNavIntent,
  type DashboardOverviewTab,
  type DashboardSection,
  type GameWorkspaceSubTab,
  type PublicFocusSection,
} from './components/layout/NavbarPill.tsx';
import { SidebarNav } from './components/layout/SidebarNav.tsx';
import { AccountProfileModal } from './components/shared/AccountProfileModal.tsx';
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx';
import { WebBrandLogo } from './components/shared/GameLogo.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { Login } from './pages/Login.tsx';
import { PublicHome } from './pages/PublicHome.tsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 25_000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const UI_NAV_STORAGE_KEY = 'ep_ui_nav_v1';

function readStoredNavState(): {
  currentView: AppView;
  activeGame: GameSlug;
  dashboardSection: DashboardSection;
} {
  try {
    const raw = window.sessionStorage.getItem(UI_NAV_STORAGE_KEY);
    if (!raw) {
      return { currentView: 'public', activeGame: 'pubgm', dashboardSection: 'overview' };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const currentView: AppView =
      parsed.currentView === 'dashboard' || parsed.currentView === 'login'
        ? parsed.currentView
        : 'public';
    const activeGame: GameSlug =
      parsed.activeGame === 'ml' || parsed.activeGame === 'ff'
        ? parsed.activeGame
        : 'pubgm';
    const dashboardSection: DashboardSection =
      parsed.dashboardSection === 'pubgm' ||
      parsed.dashboardSection === 'ml' ||
      parsed.dashboardSection === 'ff' ||
      parsed.dashboardSection === 'settings'
        ? parsed.dashboardSection
        : 'overview';
    return { currentView, activeGame, dashboardSection };
  } catch {
    return { currentView: 'public', activeGame: 'pubgm', dashboardSection: 'overview' };
  }
}

function setFaviconHref(href: string | null) {
  const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
  for (const rel of rels) {
    const existing = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!href) {
      if (existing) existing.remove();
      continue;
    }
    if (existing) {
      existing.remove();
    }
    const link = document.createElement('link');
    link.rel = rel;
    link.href = href;
    document.head.appendChild(link);
  }
}

function EsportPeninjauanShell() {
  const initialNav = readStoredNavState();
  const [currentView, setCurrentView] = useState<AppView>(initialNav.currentView);
  const [activeGame, setActiveGame] = useState<GameSlug>(initialNav.activeGame);
  const [dashboardSection, setDashboardSection] = useState<DashboardSection>(
    initialNav.dashboardSection,
  );
  const [publicFocus, setPublicFocus] = useState<PublicFocusSection>('beranda');
  const [dashboardOverviewTab, setDashboardOverviewTab] =
    useState<DashboardOverviewTab>('bento');
  const [dashboardGameSubTab, setDashboardGameSubTab] =
    useState<GameWorkspaceSubTab>('daftar');
  const [dashboardNavIntent, setDashboardNavIntent] =
    useState<DashboardNavIntent | null>(null);
  const intentSeqRef = useRef(0);

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const toast = useToast();

  const authSession = useAuthSession();
  const { data: seasons = [], error: seasonsError } = useSeasonsRealtime();
  const { data: siteSettings } = useSiteSettingsRealtime();
  const { data: notifications = [] } = useNotificationsFeed();
  const seasonsErrShownRef = useRef<string | null>(null);

  useEffect(() => {
    if (!seasonsError) return;
    const msg =
      seasonsError instanceof Error
        ? seasonsError.message
        : 'Gagal terhubung ke basis data.';
    if (seasonsErrShownRef.current !== msg) {
      seasonsErrShownRef.current = msg;
      toast.error('Koneksi Basis Data', msg);
    }
  }, [seasonsError, toast]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        UI_NAV_STORAGE_KEY,
        JSON.stringify({ currentView, activeGame, dashboardSection }),
      );
    } catch {
      // Ignore storage errors
    }
  }, [currentView, activeGame, dashboardSection]);

  const handleOpenInputAction = () => {
    if (authSession.isAuthorized) {
      setDashboardSection('overview');
      setCurrentView('dashboard');
    } else {
      setCurrentView('login');
    }
  };

  const siteName = siteSettings?.siteName ?? 'Esport Peninjauan';

  useEffect(() => {
    document.title = `${siteName} — Klasemen & Manajemen Turnamen Real-Time`;
    const explicitFavUrl = sanitizeRealMediaUrl(siteSettings?.faviconUrl);
    const explicitFavFileId = siteSettings?.faviconFileId ?? null;
    const fallbackLogoUrl = sanitizeRealMediaUrl(siteSettings?.webLogoUrl);
    const fallbackLogoFileId = siteSettings?.webLogoFileId ?? null;

    if (explicitFavUrl) {
      setFaviconHref(explicitFavUrl);
      return;
    }
    const targetFileId = explicitFavFileId ?? (!fallbackLogoUrl ? fallbackLogoFileId : null);
    if (!targetFileId) {
      setFaviconHref(fallbackLogoUrl ?? null);
      return;
    }
    let active = true;
    fetchCachedImageUrl(targetFileId)
      .then((resolved) => {
        if (active) setFaviconHref(resolved);
      })
      .catch(() => {
        if (active) setFaviconHref(fallbackLogoUrl ?? null);
      });
    return () => {
      active = false;
    };
  }, [
    siteName,
    siteSettings?.faviconUrl,
    siteSettings?.faviconFileId,
    siteSettings?.webLogoUrl,
    siteSettings?.webLogoFileId,
  ]);

  const handleNavigate = (nextView: AppView) => {
    if (nextView === 'dashboard' && !authSession.isAuthorized) {
      setCurrentView('login');
      return;
    }
    setCurrentView(nextView);
  };

  const handleSelectPublicFocus = (
    focus: PublicFocusSection,
    targetGame?: GameSlug,
  ) => {
    if (targetGame) {
      setActiveGame(targetGame);
    }
    setPublicFocus(focus);
    setCurrentView('public');
  };

  const handleDispatchDashboard = (
    section: DashboardSection,
    opts?: {
      overviewTab?: DashboardOverviewTab;
      game?: GameSlug;
      gameSubTab?: GameWorkspaceSubTab;
      openRegModal?: boolean;
    },
  ) => {
    if (!authSession.isAuthorized) {
      setCurrentView('login');
      return;
    }
    setDashboardSection(section);
    if (section === 'pubgm' || section === 'ml' || section === 'ff') {
      setActiveGame(section);
    }
    if (opts?.game) {
      setActiveGame(opts.game);
    }
    const seq = ++intentSeqRef.current;
    if (section === 'settings') {
      setDashboardNavIntent({ kind: 'settings', seq });
    } else if (section === 'overview') {
      const tab = opts?.overviewTab ?? 'bento';
      setDashboardOverviewTab(tab);
      setDashboardNavIntent({ kind: 'overview', tab, seq });
    } else {
      const g = opts?.game ?? (section as GameSlug);
      const subTab = opts?.gameSubTab ?? 'daftar';
      setDashboardGameSubTab(subTab);
      setDashboardNavIntent({
        kind: 'game',
        game: g,
        subTab,
        openRegModal: opts?.openRegModal,
        seq,
      });
    }
    setCurrentView('dashboard');
  };

  const handleLogout = () => {
    void logoutAuthSession();
    void queryClient.invalidateQueries({ queryKey: ['auth_status'] });
    setDashboardSection('overview');
    setPublicFocus('beranda');
    setCurrentView('public');
    toast.info('Berhasil keluar', 'Sesi akun Anda telah ditutup dengan aman.');
  };

  return (
    <div className="min-h-screen bg-[#F4F5FA] dark:bg-[#0B0F1A] text-[#12161F] dark:text-[#F1F5F9] flex flex-col transition-colors">
      <NavbarPill
        currentView={currentView}
        activeGame={activeGame}
        dashboardSection={dashboardSection}
        isAuthorized={authSession.isAuthorized}
        user={authSession.user}
        notifications={notifications}
        siteName={siteName}
        onSelectGame={setActiveGame}
        onSelectDashboardSection={(sec) => {
          setDashboardSection(sec);
          if (sec === 'overview') setDashboardOverviewTab('bento');
        }}
        onNavigate={handleNavigate}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
        onToggleMobileSidebar={() => setMobileSidebarOpen((v) => !v)}
      />

      <div className="flex-1 flex min-w-0">
        {currentView !== 'login' && (
          <SidebarNav
            currentView={currentView}
            activeGame={activeGame}
            dashboardSection={dashboardSection}
            publicFocus={publicFocus}
            dashboardOverviewTab={dashboardOverviewTab}
            dashboardGameSubTab={dashboardGameSubTab}
            isAuthorized={authSession.isAuthorized}
            user={authSession.user}
            siteName={siteName}
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
            onSelectPublicFocus={handleSelectPublicFocus}
            onDispatchDashboard={handleDispatchDashboard}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
          />
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 min-w-0">
            {currentView === 'public' && (
              <PublicHome
                seasons={seasons}
                seasonsLoadError={
                  seasonsError instanceof Error ? seasonsError.message : null
                }
                activeGame={activeGame}
                publicFocus={publicFocus}
                isAuthorized={authSession.isAuthorized}
                onSelectGame={setActiveGame}
                onSelectPublicFocus={handleSelectPublicFocus}
                onOpenInputAction={handleOpenInputAction}
              />
            )}

            {currentView === 'login' && (
              <Login
                authSession={authSession}
                onGoHome={() => setCurrentView('public')}
                onGoDashboard={() => {
                  setDashboardSection('overview');
                  setCurrentView('dashboard');
                }}
              />
            )}

            {currentView === 'dashboard' &&
              (authSession.isAuthorized ? (
                <Dashboard
                  authSession={authSession}
                  seasons={seasons}
                  activeSection={dashboardSection}
                  navIntent={dashboardNavIntent}
                  onOverviewTabChange={setDashboardOverviewTab}
                  onGameSubTabChange={setDashboardGameSubTab}
                  onChangeSection={(sec) => {
                    setDashboardSection(sec);
                    if (sec === 'pubgm' || sec === 'ml' || sec === 'ff') {
                      setActiveGame(sec);
                    }
                  }}
                  onOpenProfileModal={() => setProfileModalOpen(true)}
                />
              ) : authSession.authStatusLoading ? (
                <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#8652F0]" />
                  <span>Memulihkan sesi login Anda...</span>
                </div>
              ) : (
                <Login
                  authSession={authSession}
                  onGoHome={() => setCurrentView('public')}
                  onGoDashboard={() => {
                    setDashboardSection('overview');
                    setCurrentView('dashboard');
                  }}
                />
              ))}
          </div>

          {/* Bottom Master Design Banner Footer */}
          {currentView !== 'login' && (
            <footer className="px-4 sm:px-6 pb-6 pt-2">
              <div className="w-full max-w-[1380px] mx-auto rounded-2xl ep-header-gradient text-white px-5 py-3.5 shadow-[0_10px_28px_rgba(134,82,240,0.2)] flex flex-col lg:flex-row items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <WebBrandLogo
                    size="md"
                    className="bg-white/20 ring-1 ring-white/30 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-sm text-white truncate">
                      {siteName}
                    </p>
                    <p className="text-[11px] text-white/85 truncate">
                      Platform Turnamen &amp; Klasemen Esports Terintegrasi
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-5 text-[11px] font-semibold text-white/95">
                  <span className="inline-flex items-center gap-1.5">
                    <Gamepad2 className="w-4 h-4 text-white/90" />
                    <span>Multi Game (PUBG, ML, FF)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-white/90" />
                    <span>Turnamen Berkualitas</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-white/90" />
                    <span>Komunitas Solid</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (authSession.isAuthorized) {
                      if (currentView === 'public') {
                        handleDispatchDashboard('overview', { overviewTab: 'bento' });
                      } else {
                        setCurrentView('public');
                      }
                    } else {
                      setCurrentView('login');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#00B878] to-[#3EE635] hover:brightness-105 text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>
                    {authSession.isAuthorized
                      ? currentView === 'public'
                        ? 'Kelola Dasbor'
                        : 'Portal Publik'
                      : 'Masuk Panitia'}
                  </span>
                </button>
              </div>
            </footer>
          )}
        </div>
      </div>

      <AccountProfileModal
        open={profileModalOpen}
        user={authSession.user}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <QueryClientProvider client={queryClient}>
            <EsportPeninjauanShell />
          </QueryClientProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

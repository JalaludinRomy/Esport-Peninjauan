import { useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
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
  type DashboardSection,
} from './components/layout/NavbarPill.tsx';
import { AccountProfileModal } from './components/shared/AccountProfileModal.tsx';
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx';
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
  const [profileModalOpen, setProfileModalOpen] = useState(false);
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

  return (
    <div className="min-h-screen bg-[#F3F5F8] dark:bg-[#0B1117] text-[#12161F] dark:text-[#F1F5F9] flex flex-col transition-colors">
      <div className="h-1 w-full tri-game-bar" />
      <NavbarPill
        currentView={currentView}
        activeGame={activeGame}
        dashboardSection={dashboardSection}
        isAuthorized={authSession.isAuthorized}
        user={authSession.user}
        notifications={notifications}
        siteName={siteName}
        onSelectGame={setActiveGame}
        onSelectDashboardSection={setDashboardSection}
        onNavigate={(nextView) => {
          if (nextView === 'dashboard' && !authSession.isAuthorized) {
            setCurrentView('login');
            return;
          }
          setCurrentView(nextView);
        }}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onLogout={() => {
          void logoutAuthSession();
          void queryClient.invalidateQueries({ queryKey: ['auth_status'] });
          setDashboardSection('overview');
          setCurrentView('public');
          toast.info('Berhasil keluar', 'Sesi akun Anda telah ditutup dengan aman.');
        }}
      />

      <div className="flex-1">
        {currentView === 'public' && (
          <PublicHome
            seasons={seasons}
            seasonsLoadError={
              seasonsError instanceof Error ? seasonsError.message : null
            }
            activeGame={activeGame}
            isAuthorized={authSession.isAuthorized}
            onSelectGame={setActiveGame}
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
              <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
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

      <footer className="border-t border-[#E2E7EF] dark:border-[#243242] bg-white/75 dark:bg-[#131C26]/80 transition-colors">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
          <p className="font-semibold text-[#12161F] dark:text-[#F1F5F9]">
            {siteName}{' '}
            <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">
              · Portal Resmi Klasemen & Bracket Turnamen
            </span>
          </p>
          <p>PUBG Mobile · Mobile Legends · Free Fire</p>
        </div>
      </footer>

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

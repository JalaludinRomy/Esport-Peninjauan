import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { GameSlug } from './types/database.ts';
import { clearAuthSession } from './lib/api.ts';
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

function setFaviconHref(href: string | null) {
  const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
  for (const rel of rels) {
    let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!href) {
      if (link) link.remove();
      continue;
    }
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      document.head.appendChild(link);
    }
    link.href = href;
  }
}

function EsportPeninjauanShell() {
  const [currentView, setCurrentView] = useState<AppView>('public');
  const [activeGame, setActiveGame] = useState<GameSlug>('pubgm');
  const [dashboardSection, setDashboardSection] = useState<DashboardSection>('overview');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const toast = useToast();

  const authSession = useAuthSession();
  const { data: seasons = [], error: seasonsError } = useSeasonsRealtime();
  const { data: siteSettings } = useSiteSettingsRealtime();
  const { data: notifications = [] } = useNotificationsFeed();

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
    const directUrl =
      sanitizeRealMediaUrl(siteSettings?.faviconUrl) ??
      sanitizeRealMediaUrl(siteSettings?.webLogoUrl);
    const fileId = siteSettings?.faviconFileId ?? siteSettings?.webLogoFileId;
    if (directUrl) {
      setFaviconHref(directUrl);
      return;
    }
    if (!fileId) {
      setFaviconHref(null);
      return;
    }
    let active = true;
    fetchCachedImageUrl(fileId)
      .then((resolved) => {
        if (active) setFaviconHref(resolved);
      })
      .catch(() => {
        if (active) setFaviconHref(null);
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
          clearAuthSession();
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

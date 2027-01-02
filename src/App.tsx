import { useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Gamepad2, Loader2, Trophy, Users } from 'lucide-react';
import type { GameSlug } from './types/database.ts';
import { logoutAuthSession } from './lib/api.ts';
import { LOCKED_WEB_COPYRIGHT } from './lib/copyright.ts';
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
import { RegistrationPaymentStrip } from './components/public/RegistrationPaymentStrip.tsx';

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

function safeExternalHref(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return null;
  }
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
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
        onNavigate={(nextView) => {
          if (nextView === 'public') {
            setPublicFocus('beranda');
          }
          handleNavigate(nextView);
        }}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
        onToggleMobileSidebar={
          currentView === 'dashboard' && authSession.isAuthorized
            ? () => setMobileSidebarOpen((v) => !v)
            : undefined
        }
      />

      <div className="flex-1 flex min-w-0">
        {currentView === 'dashboard' && authSession.isAuthorized && (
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
            supabaseConfigured={authSession.supabaseConfigured}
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
                isAdmin={authSession.isAuthorized && authSession.user?.role === 'super_admin'}
                onSelectGame={setActiveGame}
                onSelectPublicFocus={handleSelectPublicFocus}
                onOpenInputAction={handleOpenInputAction}
              />
            )}

            {currentView === 'login' && (
              <Login
                authSession={authSession}
                onGoHome={() => {
                  setPublicFocus('beranda');
                  setCurrentView('public');
                }}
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
                  onGoHome={() => {
                    setPublicFocus('beranda');
                    setCurrentView('public');
                  }}
                  onGoDashboard={() => {
                    setDashboardSection('overview');
                    setCurrentView('dashboard');
                  }}
                />
              ))}
          </div>

          {/* Registration Payment Methods (BRImo, DANA, GoPay) & Offline WhatsApp above Footer */}
          {currentView === 'public' && (
            <RegistrationPaymentStrip siteSettings={siteSettings} />
          )}

          {/* Bottom Master Design Banner Footer (Persis gambar referensi: Ikuti Kami + YouTube, TikTok, Facebook) */}
          {currentView !== 'login' && (
            <footer className="px-4 sm:px-6 xl:px-8 pb-6 pt-2">
              <div className="w-full max-w-[1600px] mx-auto rounded-2xl ep-header-gradient text-white px-5 py-3.5 shadow-[0_10px_28px_rgba(134,82,240,0.2)] flex flex-col xl:flex-row items-center justify-between gap-4 text-xs">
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
                      Komunitas Esports Terbaik di Peninjauan
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5 text-[11px] font-semibold text-white/95">
                  <span className="hidden xl:block h-6 w-px bg-white/25" aria-hidden="true" />
                  <span className="inline-flex items-center gap-2">
                    <Gamepad2 className="w-4 h-4 text-white/90 shrink-0" />
                    <span className="leading-tight">
                      <strong className="block font-bold">Multi Game</strong>
                      <span className="text-[10px] text-white/80">(PUBG, ML, FF)</span>
                    </span>
                  </span>
                  <span className="hidden sm:block h-6 w-px bg-white/25" aria-hidden="true" />
                  <span className="inline-flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-white/90 shrink-0" />
                    <span>Turnamen Berkualitas</span>
                  </span>
                  <span className="hidden sm:block h-6 w-px bg-white/25" aria-hidden="true" />
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-white/90 shrink-0" />
                    <span>Komunitas Solid</span>
                  </span>
                </div>

                {(() => {
                  const whatsappHref = safeExternalHref(siteSettings?.whatsappUrl);
                  const youtubeHref =
                    safeExternalHref(siteSettings?.youtubeUrl) ?? 'https://www.youtube.com';
                  const tiktokHref =
                    safeExternalHref(siteSettings?.tiktokUrl) ?? 'https://www.tiktok.com';
                  const facebookHref =
                    safeExternalHref(siteSettings?.facebookUrl) ?? 'https://www.facebook.com';

                  const whatsappIcon = (
                    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current shrink-0" aria-hidden="true">
                      <path d="M12 2a10 10 0 0 0-8.54 15.22L2 22l4.94-1.39A10 10 0 1 0 12 2Zm5.13 14.12c-.22.61-1.27 1.17-1.76 1.24-.45.07-1.02.1-1.64-.1a14.8 14.8 0 0 1-1.5-.55c-2.64-1.14-4.37-3.82-4.5-4-.13-.18-1.08-1.44-1.08-2.74s.68-1.94.92-2.21c.24-.27.53-.34.7-.34h.5c.16 0 .38-.06.6.46.22.53.75 1.83.82 1.96.07.13.11.29.02.47-.09.18-.13.29-.27.45-.13.16-.28.35-.4.47-.13.13-.27.28-.12.55.15.27.68 1.12 1.46 1.81 1 .89 1.85 1.17 2.12 1.3.27.13.42.11.58-.07.16-.18.67-.78.85-1.05.18-.27.36-.22.6-.13.24.09 1.56.74 1.83.87.27.13.44.2.5.31.07.11.07.64-.15 1.25Z" />
                    </svg>
                  );

                  return (
                    <div className="flex items-center gap-2 shrink-0">
                      {whatsappHref ? (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#00B878] to-[#50F020] hover:brightness-105 text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap"
                        >
                          {whatsappIcon}
                          <span>Ikuti Kami</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const target = document.getElementById('public-posts-section');
                            if (target) {
                              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            } else if (authSession.isAuthorized) {
                              handleDispatchDashboard('overview', { overviewTab: 'posts' });
                            }
                            if (navigator.clipboard?.writeText) {
                              void navigator.clipboard.writeText(window.location.href).catch(() => {});
                            }
                            toast.success(
                              'Ikuti Esport Peninjauan',
                              'Tautan portal turnamen disalin — atau atur tautan WhatsApp di menu Pengaturan.',
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-[#00B878] to-[#50F020] hover:brightness-105 text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap cursor-pointer"
                        >
                          {whatsappIcon}
                          <span>Ikuti Kami</span>
                        </button>
                      )}

                      {/* YouTube Logo */}
                      <a
                        href={youtubeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="YouTube Esport Peninjauan"
                        title="YouTube Esport Peninjauan"
                        className="w-8 h-8 rounded-xl bg-[#FF0000] hover:brightness-110 text-white flex items-center justify-center shadow-sm transition-transform hover:-translate-y-0.5"
                      >
                        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8ZM9.6 15.6V8.4L15.9 12l-6.3 3.6Z" />
                        </svg>
                      </a>

                      {/* TikTok Logo */}
                      <a
                        href={tiktokHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="TikTok Esport Peninjauan"
                        title="TikTok Esport Peninjauan"
                        className="w-8 h-8 rounded-xl bg-[#0F1117] hover:bg-black text-white ring-1 ring-white/20 flex items-center justify-center shadow-sm transition-transform hover:-translate-y-0.5"
                      >
                        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
                        </svg>
                      </a>

                      {/* Facebook Logo */}
                      <a
                        href={facebookHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Facebook Esport Peninjauan"
                        title="Facebook Esport Peninjauan"
                        className="w-8 h-8 rounded-xl bg-[#1877F2] hover:brightness-110 text-white flex items-center justify-center shadow-sm transition-transform hover:-translate-y-0.5"
                      >
                        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.7v3h2.6v8h3.2Z" />
                        </svg>
                      </a>
                    </div>
                  );
                })()}
              </div>

              <div
                data-locked-copyright="true"
                aria-label={LOCKED_WEB_COPYRIGHT.display}
                className="w-full max-w-[1600px] mx-auto pt-2.5 text-center select-none"
              >
                <p className="text-[11px] font-semibold tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                  {LOCKED_WEB_COPYRIGHT.display}
                </p>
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

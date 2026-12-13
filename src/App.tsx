import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { GameSlug } from './types/database.ts';
import { useAuthSession, useSeasonsRealtime } from './lib/tournamentHooks.ts';
import { NavbarPill, type AppView } from './components/layout/NavbarPill.tsx';
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { Login } from './pages/Login.tsx';
import { PublicHome } from './pages/PublicHome.tsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function EsportPeninjauanShell() {
  const [currentView, setCurrentView] = useState<AppView>('public');
  const [activeGame, setActiveGame] = useState<GameSlug>('pubgm');

  const authSession = useAuthSession();
  const { data: seasons = [] } = useSeasonsRealtime();

  const handleOpenInputAction = () => {
    if (authSession.isAuthorized) {
      setCurrentView('dashboard');
    } else {
      setCurrentView('login');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F5] text-[#1A1D1F] flex flex-col">
      <NavbarPill
        currentView={currentView}
        activeGame={activeGame}
        isAuthorized={authSession.isAuthorized}
        userEmail={authSession.user?.email ?? null}
        onSelectGame={setActiveGame}
        onNavigate={(nextView) => {
          if (nextView === 'dashboard' && !authSession.isAuthorized) {
            setCurrentView('login');
            return;
          }
          setCurrentView(nextView);
        }}
      />

      <div className="flex-1">
        {currentView === 'public' && (
          <PublicHome
            seasons={seasons}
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
            onGoDashboard={() => setCurrentView('dashboard')}
          />
        )}

        {currentView === 'dashboard' &&
          (authSession.isAuthorized ? (
            <Dashboard
              authSession={authSession}
              seasons={seasons}
              onGoHome={() => setCurrentView('public')}
            />
          ) : (
            <Login
              authSession={authSession}
              onGoHome={() => setCurrentView('public')}
              onGoDashboard={() => setCurrentView('dashboard')}
            />
          ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <EsportPeninjauanShell />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

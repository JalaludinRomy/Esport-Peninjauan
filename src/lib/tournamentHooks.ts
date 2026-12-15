import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ActivityFeedItem,
  CommitteeRole,
  CommitteeUser,
  GameSlug,
  MatchPlayerLog,
  MatchResult,
  MlBracketMatch,
  Player,
  Post,
  Season,
  SiteSettings,
  Team,
} from '../types/database.ts';
import {
  apiGet,
  getAuthUser,
  hydrateAuthUser,
  subscribeAuthStore,
  type AuthUserProfile,
} from './api.ts';
import { supabaseBrowserClient } from './supabaseClient.ts';

export interface AuthSessionState {
  authReady: boolean;
  authStatusLoading: boolean;
  user: AuthUserProfile | null;
  role: CommitteeRole | null;
  isAuthorized: boolean;
  isAdmin: boolean;
  needsAdminSetup: boolean;
  supabaseConfigured: boolean;
  ephemeralStorageWarning: boolean;
  authStatusError: string | null;
}

export function useAuthSession(): AuthSessionState {
  const [user, setUser] = useState<AuthUserProfile | null>(() => getAuthUser());
  const {
    data: statusData,
    isSuccess,
    isLoading,
    error: statusError,
  } = useQuery<{
    needsAdminSetup: boolean;
    supabaseConfigured: boolean;
    ephemeralStorageWarning?: boolean;
    user?: AuthUserProfile | null;
  }>({
    queryKey: ['auth_status'],
    queryFn: () => apiGet('/api/auth/status'),
    staleTime: 15_000,
    retry: 1,
  });

  useEffect(() => {
    return subscribeAuthStore(() => {
      setUser(getAuthUser());
    });
  }, []);

  useEffect(() => {
    if (isSuccess && statusData?.user && !getAuthUser()) {
      hydrateAuthUser(statusData.user);
    }
  }, [isSuccess, statusData?.user]);

  const activeRole = user?.role ?? null;

  return {
    authReady: isSuccess || Boolean(user),
    authStatusLoading: isLoading && !user,
    user,
    role: activeRole,
    isAuthorized: Boolean(user && activeRole !== null),
    isAdmin: activeRole === 'super_admin',
    needsAdminSetup: Boolean(statusData?.needsAdminSetup),
    supabaseConfigured: Boolean(statusData?.supabaseConfigured),
    ephemeralStorageWarning: Boolean(statusData?.ephemeralStorageWarning),
    authStatusError:
      statusError instanceof Error ? statusError.message : null,
  };
}

const POLL_INTERVAL_SLOW = supabaseBrowserClient ? 45_000 : 22_000;
const POLL_INTERVAL_SETTINGS = supabaseBrowserClient ? 60_000 : 35_000;

export function useSiteSettingsRealtime() {
  useSupabaseTableSync('site_settings', ['site_settings']);
  return useQuery<SiteSettings>({
    queryKey: ['site_settings'],
    queryFn: () => apiGet<SiteSettings>('/api/settings'),
    staleTime: 30_000,
    refetchInterval: POLL_INTERVAL_SETTINGS,
    refetchIntervalInBackground: false,
  });
}

interface SharedRealtimeEntry {
  channel: ReturnType<NonNullable<typeof supabaseBrowserClient>['channel']>;
  refCount: number;
  listeners: Set<() => void>;
}

const sharedRealtimeRegistry = new Map<string, SharedRealtimeEntry>();
let realtimeChannelSeq = 0;

export function useSupabaseTableSync(tableName: string, queryKey: unknown[]) {
  const queryClient = useQueryClient();
  const serializedKey = JSON.stringify(queryKey);

  useEffect(() => {
    const client = supabaseBrowserClient;
    if (!client) return;

    const registryKey = `${tableName}::${serializedKey}`;
    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: JSON.parse(serializedKey) as unknown[] });
    };

    let entry = sharedRealtimeRegistry.get(registryKey);
    if (!entry) {
      try {
        const uniqueTopic = `rt-${tableName}-${++realtimeChannelSeq}`;
        const listeners = new Set<() => void>([invalidate]);
        const channel = client
          .channel(uniqueTopic)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: tableName },
            () => {
              listeners.forEach((fn) => fn());
            },
          )
          .subscribe();

        entry = { channel, refCount: 1, listeners };
        sharedRealtimeRegistry.set(registryKey, entry);
      } catch {
        return;
      }
    } else {
      entry.refCount += 1;
      entry.listeners.add(invalidate);
    }

    const activeEntry = entry;
    return () => {
      activeEntry.listeners.delete(invalidate);
      activeEntry.refCount -= 1;
      if (activeEntry.refCount <= 0) {
        sharedRealtimeRegistry.delete(registryKey);
        try {
          void client.removeChannel(activeEntry.channel);
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [queryClient, tableName, serializedKey]);
}

export function useSeasonsRealtime() {
  useSupabaseTableSync('seasons', ['seasons']);
  return useQuery<Season[]>({
    queryKey: ['seasons'],
    queryFn: () => apiGet<Season[]>('/api/seasons'),
    staleTime: 25_000,
    refetchInterval: POLL_INTERVAL_SLOW,
    refetchIntervalInBackground: false,
  });
}

export function usePostsRealtime(seasonId: string | null, enabled = true) {
  useSupabaseTableSync('posts', ['posts', seasonId]);
  return useQuery<Post[]>({
    queryKey: ['posts', seasonId],
    queryFn: () =>
      apiGet<Post[]>(`/api/posts?seasonId=${encodeURIComponent(seasonId ?? '')}`),
    enabled: Boolean(seasonId) && enabled,
    staleTime: 20_000,
    refetchInterval: POLL_INTERVAL_SLOW,
    refetchIntervalInBackground: false,
  });
}

export function useTeamsRealtime(
  seasonId: string | null,
  game?: GameSlug,
  enabled = true,
) {
  useSupabaseTableSync('teams', ['teams', seasonId, game ?? 'all']);
  return useQuery<Team[]>({
    queryKey: ['teams', seasonId, game ?? 'all'],
    queryFn: () => {
      const qs = new URLSearchParams({ seasonId: seasonId ?? '' });
      if (game) qs.set('game', game);
      return apiGet<Team[]>(`/api/teams?${qs.toString()}`);
    },
    enabled: Boolean(seasonId) && enabled,
    staleTime: 20_000,
    refetchInterval: POLL_INTERVAL_SLOW,
    refetchIntervalInBackground: false,
  });
}

export function usePlayersRealtime(
  seasonId: string | null,
  game?: GameSlug,
  enabled = true,
) {
  useSupabaseTableSync('players', ['players', seasonId, game ?? 'all']);
  return useQuery<Player[]>({
    queryKey: ['players', seasonId, game ?? 'all'],
    queryFn: () => {
      const qs = new URLSearchParams({ seasonId: seasonId ?? '' });
      if (game) qs.set('game', game);
      return apiGet<Player[]>(`/api/players?${qs.toString()}`);
    },
    enabled: Boolean(seasonId) && enabled,
    staleTime: 20_000,
    refetchInterval: POLL_INTERVAL_SLOW,
    refetchIntervalInBackground: false,
  });
}

export function useMatchResultsRealtime(
  seasonId: string | null,
  game: 'pubgm' | 'ff',
  enabled = true,
) {
  useSupabaseTableSync('match_results', ['match_results', seasonId, game]);
  return useQuery<MatchResult[]>({
    queryKey: ['match_results', seasonId, game],
    queryFn: () => {
      const qs = new URLSearchParams({
        seasonId: seasonId ?? '',
        game,
      });
      return apiGet<MatchResult[]>(`/api/match-results?${qs.toString()}`);
    },
    enabled: Boolean(seasonId) && enabled,
    staleTime: 15_000,
    refetchInterval: POLL_INTERVAL_SLOW,
    refetchIntervalInBackground: false,
  });
}

export function useMatchPlayerLogsRealtime(
  seasonId: string | null,
  game: 'pubgm' | 'ff',
  enabled = true,
) {
  return useQuery<MatchPlayerLog[]>({
    queryKey: ['match_player_logs', seasonId, game],
    queryFn: () => {
      const qs = new URLSearchParams({
        seasonId: seasonId ?? '',
        game,
      });
      return apiGet<MatchPlayerLog[]>(`/api/match-player-logs?${qs.toString()}`);
    },
    enabled: Boolean(seasonId) && enabled,
    staleTime: 20_000,
    refetchInterval: POLL_INTERVAL_SLOW,
    refetchIntervalInBackground: false,
  });
}

export function useMlBracketsRealtime(seasonId: string | null, enabled = true) {
  useSupabaseTableSync('ml_brackets', ['ml_brackets', seasonId]);
  return useQuery<MlBracketMatch[]>({
    queryKey: ['ml_brackets', seasonId],
    queryFn: () =>
      apiGet<MlBracketMatch[]>(
        `/api/ml-brackets?seasonId=${encodeURIComponent(seasonId ?? '')}`,
      ),
    enabled: Boolean(seasonId) && enabled,
    staleTime: 15_000,
    refetchInterval: POLL_INTERVAL_SLOW,
    refetchIntervalInBackground: false,
  });
}

export function useActivityFeedRealtime(seasonId: string | null, enabled = true) {
  useSupabaseTableSync('activity_feed', ['activity_feed', seasonId]);
  return useQuery<ActivityFeedItem[]>({
    queryKey: ['activity_feed', seasonId],
    queryFn: () =>
      apiGet<ActivityFeedItem[]>(
        `/api/activity-feed?seasonId=${encodeURIComponent(seasonId ?? '')}`,
      ),
    enabled: Boolean(seasonId) && enabled,
    staleTime: 20_000,
    refetchInterval: POLL_INTERVAL_SLOW,
    refetchIntervalInBackground: false,
  });
}

export function useCommitteeUsersRealtime(enabled: boolean) {
  return useQuery<CommitteeUser[]>({
    queryKey: ['committee_users'],
    queryFn: () => apiGet<CommitteeUser[]>('/api/committee'),
    enabled,
    staleTime: 30_000,
  });
}

export interface NotificationItem {
  id: string;
  kind: 'post' | 'match';
  game: GameSlug | 'all';
  title: string;
  subtitle: string;
  createdAt: string | null;
}

export function useNotificationsFeed() {
  useSupabaseTableSync('posts', ['notifications_feed']);
  useSupabaseTableSync('activity_feed', ['notifications_feed']);
  return useQuery<NotificationItem[]>({
    queryKey: ['notifications_feed'],
    queryFn: () => apiGet<NotificationItem[]>('/api/notifications'),
    staleTime: 25_000,
    refetchInterval: POLL_INTERVAL_SETTINGS,
    refetchIntervalInBackground: false,
  });
}

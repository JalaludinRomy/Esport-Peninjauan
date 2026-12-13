import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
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
  Team,
} from '../types/database.ts';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';

export interface AuthSessionState {
  authReady: boolean;
  user: User | null;
  emailLower: string | null;
  emailVerified: boolean;
  role: CommitteeRole | null;
  committeeProfile: CommitteeUser | null;
  isAuthorized: boolean;
  isAdmin: boolean;
  checkingRole: boolean;
}

export function useAuthSession(): AuthSessionState {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [committeeProfile, setCommitteeProfile] = useState<CommitteeUser | null>(null);
  const [checkingRole, setCheckingRole] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCommitteeProfile(null);
        setCheckingRole(false);
      }
    });
    return unsub;
  }, []);

  const emailLower = user?.email ? user.email.trim().toLowerCase() : null;
  const emailVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !emailLower) {
      setCommitteeProfile(null);
      setCheckingRole(false);
      return;
    }

    if (!emailVerified) {
      setCommitteeProfile(null);
      setCheckingRole(false);
      return;
    }

    setCheckingRole(true);
    const ref = doc(db, 'committee_users', emailLower);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Omit<CommitteeUser, 'id'>;
          setCommitteeProfile({ id: snap.id, ...data });
        } else {
          setCommitteeProfile(null);
        }
        setCheckingRole(false);
      },
      (err) => {
        if (emailLower === BOOTSTRAP_ADMIN_EMAIL) {
          setCommitteeProfile(null);
          setCheckingRole(false);
          return;
        }
        handleFirestoreError(err, OperationType.GET, `committee_users/${emailLower}`);
      },
    );

    return unsub;
  }, [authReady, user, emailLower, emailVerified]);

  const isBootstrap = Boolean(
    emailVerified && emailLower === BOOTSTRAP_ADMIN_EMAIL,
  );
  const activeRole: CommitteeRole | null = isBootstrap
    ? 'super_admin'
    : emailVerified && committeeProfile && committeeProfile.active
      ? committeeProfile.role
      : null;

  return {
    authReady,
    user,
    emailLower,
    emailVerified,
    role: activeRole,
    committeeProfile,
    isAuthorized: Boolean(user && emailVerified && activeRole !== null),
    isAdmin: activeRole === 'super_admin',
    checkingRole,
  };
}

export function useSeasonsRealtime() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const q = query(
      collection(db, 'seasons'),
      orderBy('seasonNumber', 'desc'),
      limit(25),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Season[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Season, 'id'>),
        }));
        queryClient.setQueryData(['seasons'], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'seasons'),
    );
    return unsub;
  }, [queryClient]);

  return useQuery<Season[]>({
    queryKey: ['seasons'],
    queryFn: () => queryClient.getQueryData<Season[]>(['seasons']) ?? [],
    staleTime: Infinity,
  });
}

export function usePostsRealtime(seasonId: string | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!seasonId) return;
    const q = query(
      collection(db, 'posts'),
      where('seasonId', '==', seasonId),
      limit(30),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Post[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Post, 'id'>),
          }))
          .sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            const ta = a.createdAt?.toMillis() ?? 0;
            const tb = b.createdAt?.toMillis() ?? 0;
            return tb - ta;
          });
        queryClient.setQueryData(['posts', seasonId], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts'),
    );
    return unsub;
  }, [queryClient, seasonId]);

  return useQuery<Post[]>({
    queryKey: ['posts', seasonId],
    queryFn: () => queryClient.getQueryData<Post[]>(['posts', seasonId]) ?? [],
    enabled: Boolean(seasonId),
    staleTime: Infinity,
  });
}

export function useTeamsRealtime(seasonId: string | null, game?: GameSlug) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!seasonId) return;
    const constraints = game
      ? [
          where('seasonId', '==', seasonId),
          where('game', '==', game),
          limit(64),
        ]
      : [where('seasonId', '==', seasonId), limit(128)];

    const q = query(collection(db, 'teams'), ...constraints);
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Team[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Team, 'id'>),
        }));
        queryClient.setQueryData(['teams', seasonId, game ?? 'all'], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'teams'),
    );
    return unsub;
  }, [queryClient, seasonId, game]);

  return useQuery<Team[]>({
    queryKey: ['teams', seasonId, game ?? 'all'],
    queryFn: () =>
      queryClient.getQueryData<Team[]>(['teams', seasonId, game ?? 'all']) ?? [],
    enabled: Boolean(seasonId),
    staleTime: Infinity,
  });
}

export function usePlayersRealtime(seasonId: string | null, game?: GameSlug) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!seasonId) return;
    const constraints = game
      ? [
          where('seasonId', '==', seasonId),
          where('game', '==', game),
          limit(200),
        ]
      : [where('seasonId', '==', seasonId), limit(300)];

    const q = query(collection(db, 'players'), ...constraints);
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Player[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Player, 'id'>),
        }));
        queryClient.setQueryData(['players', seasonId, game ?? 'all'], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'players'),
    );
    return unsub;
  }, [queryClient, seasonId, game]);

  return useQuery<Player[]>({
    queryKey: ['players', seasonId, game ?? 'all'],
    queryFn: () =>
      queryClient.getQueryData<Player[]>(['players', seasonId, game ?? 'all']) ?? [],
    enabled: Boolean(seasonId),
    staleTime: Infinity,
  });
}

export function useMatchResultsRealtime(
  seasonId: string | null,
  game: 'pubgm' | 'ff',
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!seasonId) return;
    const q = query(
      collection(db, 'match_results'),
      where('seasonId', '==', seasonId),
      where('game', '==', game),
      limit(300),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: MatchResult[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MatchResult, 'id'>),
        }));
        queryClient.setQueryData(['match_results', seasonId, game], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'match_results'),
    );
    return unsub;
  }, [queryClient, seasonId, game]);

  return useQuery<MatchResult[]>({
    queryKey: ['match_results', seasonId, game],
    queryFn: () =>
      queryClient.getQueryData<MatchResult[]>(['match_results', seasonId, game]) ??
      [],
    enabled: Boolean(seasonId),
    staleTime: Infinity,
  });
}

export function useMatchPlayerLogsRealtime(
  seasonId: string | null,
  game: 'pubgm' | 'ff',
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!seasonId) return;
    const q = query(
      collection(db, 'match_player_logs'),
      where('seasonId', '==', seasonId),
      where('game', '==', game),
      limit(500),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: MatchPlayerLog[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MatchPlayerLog, 'id'>),
        }));
        queryClient.setQueryData(['match_player_logs', seasonId, game], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'match_player_logs'),
    );
    return unsub;
  }, [queryClient, seasonId, game]);

  return useQuery<MatchPlayerLog[]>({
    queryKey: ['match_player_logs', seasonId, game],
    queryFn: () =>
      queryClient.getQueryData<MatchPlayerLog[]>([
        'match_player_logs',
        seasonId,
        game,
      ]) ?? [],
    enabled: Boolean(seasonId),
    staleTime: Infinity,
  });
}

export function useMlBracketsRealtime(seasonId: string | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!seasonId) return;
    const q = query(
      collection(db, 'ml_brackets'),
      where('seasonId', '==', seasonId),
      limit(64),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: MlBracketMatch[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MlBracketMatch, 'id'>),
          }))
          .sort((a, b) =>
            a.roundOrder !== b.roundOrder
              ? a.roundOrder - b.roundOrder
              : a.slotIndex - b.slotIndex,
          );
        queryClient.setQueryData(['ml_brackets', seasonId], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'ml_brackets'),
    );
    return unsub;
  }, [queryClient, seasonId]);

  return useQuery<MlBracketMatch[]>({
    queryKey: ['ml_brackets', seasonId],
    queryFn: () =>
      queryClient.getQueryData<MlBracketMatch[]>(['ml_brackets', seasonId]) ?? [],
    enabled: Boolean(seasonId),
    staleTime: Infinity,
  });
}

export function useActivityFeedRealtime(seasonId: string | null) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!seasonId) return;
    const q = query(
      collection(db, 'activity_feed'),
      where('seasonId', '==', seasonId),
      limit(40),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ActivityFeedItem[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ActivityFeedItem, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis() ?? 0;
            const tb = b.createdAt?.toMillis() ?? 0;
            return tb - ta;
          });
        queryClient.setQueryData(['activity_feed', seasonId], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'activity_feed'),
    );
    return unsub;
  }, [queryClient, seasonId]);

  return useQuery<ActivityFeedItem[]>({
    queryKey: ['activity_feed', seasonId],
    queryFn: () =>
      queryClient.getQueryData<ActivityFeedItem[]>(['activity_feed', seasonId]) ??
      [],
    enabled: Boolean(seasonId),
    staleTime: Infinity,
  });
}

export function useCommitteeUsersRealtime(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    const q = query(collection(db, 'committee_users'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: CommitteeUser[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommitteeUser, 'id'>),
        }));
        queryClient.setQueryData(['committee_users'], list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'committee_users'),
    );
    return unsub;
  }, [queryClient, enabled]);

  return useQuery<CommitteeUser[]>({
    queryKey: ['committee_users'],
    queryFn: () =>
      queryClient.getQueryData<CommitteeUser[]>(['committee_users']) ?? [],
    enabled,
    staleTime: Infinity,
  });
}

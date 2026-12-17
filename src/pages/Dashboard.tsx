import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowUpRight,
  Award,
  BarChart3,
  Bell,
  Calendar,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cloud,
  Crosshair,
  Database,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  GitBranch,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  Pin,
  Plus,
  Settings,
  Star,
  Trash2,
  Trophy,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  CommitteeRole,
  DocumentMimeType,
  GameSlug,
  Player,
  Post,
  PostCategory,
  Season,
} from '../types/database.ts';
import { apiDelete, apiPatch, apiPost } from '../lib/api.ts';
import {
  GAME_META,
  GAME_THEME,
} from '../lib/assets.ts';
import { parseTimestampMillis } from '../lib/date.ts';
import {
  isGoogleDriveFileId,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  useGoogleDriveAuth,
} from '../lib/googleDrive.ts';
import { aggregateStandings, rankMvpPlayers } from '../lib/scoring.ts';
import { uploadTournamentDocument } from '../lib/storage.ts';
import { isSupabaseRealtimeAvailable } from '../lib/supabase.ts';
import { useToast } from '../lib/toast.tsx';
import {
  useActivityFeedRealtime,
  useCommitteeUsersRealtime,
  useMatchPlayerLogsRealtime,
  useMatchResultsRealtime,
  useMlBracketsRealtime,
  usePlayersRealtime,
  usePostsRealtime,
  useSiteSettingsRealtime,
  useTeamsRealtime,
  type AuthSessionState,
} from '../lib/tournamentHooks.ts';
import type {
  DashboardNavIntent,
  DashboardOverviewTab,
  DashboardSection,
  GameWorkspaceSubTab,
} from '../components/layout/NavbarPill.tsx';
import { AdminSettingsPanel } from '../components/admin/AdminSettingsPanel.tsx';
import { SkPanitiaManager } from '../components/admin/SkPanitiaManager.tsx';
import { FilePreviewModal } from '../components/shared/FilePreviewModal.tsx';
import { FileUploader } from '../components/shared/FileUploader.tsx';
import { GameLogo } from '../components/shared/GameLogo.tsx';
import { PlayerAvatar } from '../components/shared/PlayerAvatar.tsx';
import { TeamAvatar } from '../components/shared/TeamAvatar.tsx';
import { UserAvatar } from '../components/shared/UserAvatar.tsx';
import { BattleRoyaleScoreForm } from '../components/tournament/BattleRoyaleScoreForm.tsx';
import { LeaderboardTable } from '../components/tournament/LeaderboardTable.tsx';
import { MlBracketEditor } from '../components/tournament/MlBracketEditor.tsx';
import { MlBracketView } from '../components/tournament/MlBracketView.tsx';
import { PosterStudioModal } from '../components/tournament/PosterStudioModal.tsx';
import { TeamRegistrationModal } from '../components/tournament/TeamRegistrationModal.tsx';

interface DashboardProps {
  authSession: AuthSessionState;
  seasons: Season[];
  activeSection: DashboardSection;
  navIntent?: DashboardNavIntent | null;
  onOverviewTabChange?: (tab: DashboardOverviewTab) => void;
  onGameSubTabChange?: (tab: GameWorkspaceSubTab) => void;
  onChangeSection: (section: DashboardSection) => void;
  onOpenProfileModal?: () => void;
}

type OverviewAdminTab = DashboardOverviewTab;
type GameSubTab = GameWorkspaceSubTab;

const ROLE_LABELS: Record<CommitteeRole, string> = {
  super_admin: 'Super Admin',
  panitia_pubgm: 'Panitia PUBG',
  panitia_ml: 'Panitia ML',
  panitia_ff: 'Panitia FF',
};

const POST_CATEGORY_LABELS: Record<PostCategory, string> = {
  PENGUMUMAN: 'Pengumuman',
  JADWAL: 'Jadwal Pertandingan',
  HASIL: 'Rekap Hasil',
  ATURAN: 'Regulasi',
};

function getTimeOfDayGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 4 && hour <= 10) return 'Pagi';
  if (hour >= 11 && hour <= 14) return 'Siang';
  if (hour >= 15 && hour <= 17) return 'Sore';
  return 'Malam';
}

function formatFeedTime(ts: string | null): string {
  const ms = parseTimestampMillis(ts);
  if (!ms) return 'Terbaru';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  return new Date(ms).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
}

export function Dashboard({
  authSession,
  seasons,
  activeSection,
  navIntent,
  onOverviewTabChange,
  onGameSubTabChange,
  onChangeSection,
  onOpenProfileModal,
}: DashboardProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const driveAuth = useGoogleDriveAuth();
  const { data: siteSettings } = useSiteSettingsRealtime();
  const role = authSession.role ?? 'panitia_pubgm';
  const isAdmin = authSession.isAdmin;

  const [timeGreeting, setTimeGreeting] = useState(() =>
    getTimeOfDayGreeting(),
  );
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimeGreeting(getTimeOfDayGreeting());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const dbToastShownRef = useRef<'none' | 'connected' | 'warn' | 'err'>('none');
  useEffect(() => {
    if (authSession.authStatusError) {
      if (dbToastShownRef.current !== 'err') {
        dbToastShownRef.current = 'err';
        toast.error('Koneksi Basis Data', authSession.authStatusError);
      }
      return;
    }
    if (authSession.ephemeralStorageWarning) {
      if (dbToastShownRef.current !== 'warn') {
        dbToastShownRef.current = 'warn';
        toast.info('Mode Memori Lokal', 'Basis data berjalan dalam mode sementara.');
      }
      return;
    }
    if (authSession.supabaseConfigured && dbToastShownRef.current === 'none') {
      dbToastShownRef.current = 'connected';
      toast.success('Terhubung ke Supabase', 'Basis data turnamen aktif dan tersinkron.');
    }
  }, [
    authSession.supabaseConfigured,
    authSession.ephemeralStorageWarning,
    authSession.authStatusError,
    toast,
  ]);

  const allowedGames: GameSlug[] = useMemo(() => {
    if (isAdmin) return ['pubgm', 'ml', 'ff'];
    if (role === 'panitia_pubgm') return ['pubgm'];
    if (role === 'panitia_ml') return ['ml'];
    return ['ff'];
  }, [isAdmin, role]);

  const [overviewTab, setOverviewTab] = useState<OverviewAdminTab>('bento');
  const [gameSubTab, setGameSubTab] = useState<GameSubTab>('daftar');
  const [bentoGame, setBentoGame] = useState<GameSlug>(allowedGames[0]);
  const [mvpPageSize, setMvpPageSize] = useState<10 | 20 | 50 | 'all'>(10);
  const [mvpPage, setMvpPage] = useState(1);
  const [rightPanelTab, setRightPanelTab] = useState<'notif' | 'panitia'>('notif');

  const selectOverviewTab = (next: OverviewAdminTab) => {
    const resolved: OverviewAdminTab = isAdmin ? next : 'bento';
    setOverviewTab(resolved);
    onOverviewTabChange?.(resolved);
  };

  const selectGameSubTab = (next: GameSubTab) => {
    setGameSubTab(next);
    onGameSubTabChange?.(next);
  };

  const lastHandledIntentSeqRef = useRef<number>(0);

  const isGameSection =
    activeSection === 'pubgm' ||
    activeSection === 'ml' ||
    activeSection === 'ff';

  const selectedGame: GameSlug = useMemo(() => {
    if (isGameSection && allowedGames.includes(activeSection)) {
      return activeSection;
    }
    return allowedGames[0];
  }, [isGameSection, activeSection, allowedGames]);

  useEffect(() => {
    if (isGameSection && !allowedGames.includes(activeSection)) {
      onChangeSection(allowedGames[0]);
    }
  }, [isGameSection, activeSection, allowedGames, onChangeSection]);

  // Separate active season per game (PUBGM | ML | FF)
  const activeSeasonByGame = useMemo(() => {
    const pick = (g: GameSlug) => {
      const list = seasons.filter((s) => (s.game ?? 'pubgm') === g);
      return list.find((s) => s.status === 'ACTIVE') ?? list[0] ?? null;
    };
    return {
      pubgm: pick('pubgm'),
      ml: pick('ml'),
      ff: pick('ff'),
    } as Record<GameSlug, Season | null>;
  }, [seasons]);

  const [manageSeasonId, setManageSeasonId] = useState<string | null>(null);

  useEffect(() => {
    setManageSeasonId(null);
  }, [selectedGame, bentoGame]);

  const selectedGameSeasons = useMemo(
    () => seasons.filter((s) => (s.game ?? 'pubgm') === selectedGame),
    [seasons, selectedGame],
  );

  // Target season resolves cleanly based on active section:
  // - In game workspace: uses selectedGame's active/chosen season
  // - In admin overview/posts: uses manageSeasonId or bentoGame's active season or first active season
  const targetSeason = useMemo(() => {
    if (isGameSection) {
      if (isAdmin && manageSeasonId) {
        const match = selectedGameSeasons.find((s) => s.id === manageSeasonId);
        if (match) return match;
      }
      return activeSeasonByGame[selectedGame];
    }
    if (isAdmin && manageSeasonId) {
      const match = seasons.find((s) => s.id === manageSeasonId);
      if (match) return match;
    }
    return (
      activeSeasonByGame[bentoGame] ??
      seasons.find((s) => s.status === 'ACTIVE') ??
      seasons[0] ??
      null
    );
  }, [
    isGameSection,
    isAdmin,
    manageSeasonId,
    selectedGameSeasons,
    activeSeasonByGame,
    selectedGame,
    seasons,
    bentoGame,
  ]);

  const seasonId = targetSeason?.id ?? null;

  const isOverviewSection = activeSection === 'overview';
  const isBentoActive = isOverviewSection && (!isAdmin || overviewTab === 'bento');
  const isPostsTabActive = isOverviewSection && isAdmin && overviewTab === 'posts';
  const isCommitteeTabActive =
    isOverviewSection && isAdmin && overviewTab === 'committee';

  const pubgmSeasonId =
    isGameSection && selectedGame === 'pubgm'
      ? targetSeason?.id ?? null
      : activeSeasonByGame.pubgm?.id ?? null;
  const mlSeasonId =
    isGameSection && selectedGame === 'ml'
      ? targetSeason?.id ?? null
      : activeSeasonByGame.ml?.id ?? null;
  const ffSeasonId =
    isGameSection && selectedGame === 'ff'
      ? targetSeason?.id ?? null
      : activeSeasonByGame.ff?.id ?? null;

  // Lazy-gated realtime subscriptions for fast responsiveness
  const { data: pubgmTeams = [] } = useTeamsRealtime(
    pubgmSeasonId,
    'pubgm',
    isBentoActive || (isGameSection && selectedGame === 'pubgm'),
  );
  const { data: mlTeams = [] } = useTeamsRealtime(
    mlSeasonId,
    'ml',
    isBentoActive || (isGameSection && selectedGame === 'ml'),
  );
  const { data: ffTeams = [] } = useTeamsRealtime(
    ffSeasonId,
    'ff',
    isBentoActive || (isGameSection && selectedGame === 'ff'),
  );

  const { data: pubgmPlayers = [] } = usePlayersRealtime(
    pubgmSeasonId,
    'pubgm',
    isBentoActive || (isGameSection && selectedGame === 'pubgm'),
  );
  const { data: mlPlayers = [] } = usePlayersRealtime(
    mlSeasonId,
    'ml',
    isBentoActive || (isGameSection && selectedGame === 'ml'),
  );
  const { data: ffPlayers = [] } = usePlayersRealtime(
    ffSeasonId,
    'ff',
    isBentoActive || (isGameSection && selectedGame === 'ff'),
  );

  const { data: posts = [] } = usePostsRealtime(
    seasonId,
    isAdmin && (isPostsTabActive || isBentoActive),
  );

  const { data: pubgmResults = [] } = useMatchResultsRealtime(
    pubgmSeasonId,
    'pubgm',
    (isBentoActive && (bentoGame === 'pubgm' || allowedGames.includes('pubgm'))) ||
      (isGameSection && selectedGame === 'pubgm'),
  );
  const { data: ffResults = [] } = useMatchResultsRealtime(
    ffSeasonId,
    'ff',
    (isBentoActive && (bentoGame === 'ff' || allowedGames.includes('ff'))) ||
      (isGameSection && selectedGame === 'ff'),
  );
  const { data: pubgmLogs = [] } = useMatchPlayerLogsRealtime(
    pubgmSeasonId,
    'pubgm',
    isGameSection && selectedGame === 'pubgm' && (gameSubTab === 'input' || gameSubTab === 'mvp'),
  );
  const { data: ffLogs = [] } = useMatchPlayerLogsRealtime(
    ffSeasonId,
    'ff',
    isGameSection && selectedGame === 'ff' && (gameSubTab === 'input' || gameSubTab === 'mvp'),
  );
  const { data: mlMatches = [] } = useMlBracketsRealtime(
    mlSeasonId,
    (isBentoActive && (bentoGame === 'ml' || allowedGames.includes('ml'))) ||
      (isGameSection && selectedGame === 'ml'),
  );
  const { data: feedItems = [] } = useActivityFeedRealtime(
    seasonId,
    isBentoActive,
  );
  const { data: committeeUsers = [] } = useCommitteeUsersRealtime(
    isAdmin && (isBentoActive || isCommitteeTabActive),
  );

  const allTeams = useMemo(
    () =>
      [...pubgmTeams, ...mlTeams, ...ffTeams].filter((t) =>
        isAdmin ? true : allowedGames.includes(t.game),
      ),
    [pubgmTeams, mlTeams, ffTeams, isAdmin, allowedGames],
  );
  const allPlayers = useMemo(
    () =>
      [...pubgmPlayers, ...mlPlayers, ...ffPlayers].filter((p) =>
        isAdmin ? true : allowedGames.includes(p.game),
      ),
    [pubgmPlayers, mlPlayers, ffPlayers, isAdmin, allowedGames],
  );

  const teams = useMemo(
    () =>
      selectedGame === 'pubgm'
        ? pubgmTeams
        : selectedGame === 'ml'
          ? mlTeams
          : ffTeams,
    [selectedGame, pubgmTeams, mlTeams, ffTeams],
  );
  const players = useMemo(
    () =>
      selectedGame === 'pubgm'
        ? pubgmPlayers
        : selectedGame === 'ml'
          ? mlPlayers
          : ffPlayers,
    [selectedGame, pubgmPlayers, mlPlayers, ffPlayers],
  );

  // Bento Grid Computed Metrics
  const bentoSeason = activeSeasonByGame[bentoGame];
  const bentoStandings = useMemo(() => {
    if (bentoGame === 'ml') return [];
    const gameTeams = bentoGame === 'pubgm' ? pubgmTeams : ffTeams;
    const gameResults = bentoGame === 'pubgm' ? pubgmResults : ffResults;
    return aggregateStandings(gameTeams, gameResults);
  }, [bentoGame, pubgmTeams, ffTeams, pubgmResults, ffResults]);

  const selectedGameStandings = useMemo(() => {
    if (selectedGame === 'ml') return [];
    const gameResults = selectedGame === 'pubgm' ? pubgmResults : ffResults;
    return aggregateStandings(teams, gameResults);
  }, [selectedGame, teams, pubgmResults, ffResults]);

  const bentoTopMvps = useMemo(() => {
    const filtered = allPlayers.filter((p) =>
      isAdmin ? true : p.game === allowedGames[0],
    );
    const activeStandings =
      bentoGame === 'ml' ? [] : bentoStandings;
    return rankMvpPlayers(filtered, activeStandings).slice(0, 3);
  }, [allPlayers, isAdmin, allowedGames, bentoGame, bentoStandings]);

  const sortedGamePlayers = useMemo(
    () => rankMvpPlayers(players, selectedGameStandings),
    [players, selectedGameStandings],
  );

  useEffect(() => {
    setMvpPage(1);
  }, [selectedGame, targetSeason?.id, mvpPageSize]);

  const mvpNumericLimit =
    mvpPageSize === 'all' ? Math.max(1, sortedGamePlayers.length) : mvpPageSize;
  const totalMvpPages = Math.max(
    1,
    Math.ceil(sortedGamePlayers.length / mvpNumericLimit),
  );
  const safeMvpPage = Math.min(mvpPage, totalMvpPages);
  const mvpStartIndex = (safeMvpPage - 1) * mvpNumericLimit;
  const pagedGamePlayers = useMemo(
    () =>
      mvpPageSize === 'all'
        ? sortedGamePlayers
        : sortedGamePlayers.slice(
            mvpStartIndex,
            mvpStartIndex + mvpNumericLimit,
          ),
    [mvpPageSize, sortedGamePlayers, mvpStartIndex, mvpNumericLimit],
  );

  const docStats = useMemo(() => {
    const activeSeasonsList = (['pubgm', 'ml', 'ff'] as GameSlug[])
      .filter((g) => (isAdmin ? true : allowedGames.includes(g)))
      .map((g) => activeSeasonByGame[g])
      .filter((s): s is Season => Boolean(s));
    const teamDocVerified = allTeams.filter((t) => Boolean(t.docFileId)).length;
    const teamDocPending = Math.max(0, allTeams.length - teamDocVerified);
    const skCount = activeSeasonsList.filter((s) => Boolean(s.skFileId)).length;
    const skPending = Math.max(0, activeSeasonsList.length - skCount);
    const totalExpected = allTeams.length + activeSeasonsList.length;
    const totalDone = teamDocVerified + skCount;
    const percentage =
      totalExpected > 0 ? Math.round((totalDone / totalExpected) * 100) : 0;
    const driveSyncedCount =
      allTeams.filter((t) => isGoogleDriveFileId(t.docFileId)).length +
      activeSeasonsList.filter((s) => isGoogleDriveFileId(s.skFileId)).length;
    return {
      verified: totalDone,
      pending: teamDocPending + skPending,
      percentage,
      driveSyncedCount,
    };
  }, [allTeams, activeSeasonByGame, isAdmin, allowedGames]);

  const gameTeamCounts = useMemo(
    () => ({
      pubgm: pubgmTeams.length,
      ml: mlTeams.length,
      ff: ffTeams.length,
    }),
    [pubgmTeams, mlTeams, ffTeams],
  );

  const totalMatchesLogged =
    pubgmResults.length + ffResults.length + mlMatches.length;

  // Modals & local state
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [updatingPlayerPhotoId, setUpdatingPlayerPhotoId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!navIntent || navIntent.seq === lastHandledIntentSeqRef.current) return;
    lastHandledIntentSeqRef.current = navIntent.seq;
    if (navIntent.kind === 'overview') {
      const resolvedTab: OverviewAdminTab = isAdmin ? navIntent.tab : 'bento';
      setOverviewTab(resolvedTab);
      onOverviewTabChange?.(resolvedTab);
    } else if (navIntent.kind === 'game') {
      setGameSubTab(navIntent.subTab);
      onGameSubTabChange?.(navIntent.subTab);
      if (navIntent.openRegModal) {
        setRegModalOpen(true);
      }
    }
  }, [navIntent, isAdmin, onOverviewTabChange, onGameSubTabChange]);

  // Create Season form state (Admin) — separate per game
  const [seasonGame, setSeasonGame] = useState<GameSlug>('pubgm');
  const [seasonName, setSeasonName] = useState('PUBG Mobile — Season 1');
  const [seasonNumber, setSeasonNumber] = useState(1);
  const [prizePool, setPrizePool] = useState('Rp 15.000.000');
  const [maxTeams, setMaxTeams] = useState(16);
  const [startDate, setStartDate] = useState('2026-12-15');
  const [endDate, setEndDate] = useState('2026-12-30');
  const [skMeta, setSkMeta] = useState<{
    fileId: string;
    fileName: string;
    mimeType: DocumentMimeType;
  } | null>(null);

  useEffect(() => {
    const existingForGame = seasons.filter((s) => (s.game ?? 'pubgm') === seasonGame);
    const nextNum =
      existingForGame.reduce((max, s) => Math.max(max, s.seasonNumber), 0) + 1;
    setSeasonNumber(nextNum);
    setSeasonName(`${GAME_META[seasonGame].name} — Season ${nextNum}`);
  }, [seasonGame, seasons]);

  // Admin Posts form state
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postGame, setPostGame] = useState<GameSlug | 'all'>('all');
  const [postCategory, setPostCategory] = useState<PostCategory>('PENGUMUMAN');
  const [postPinned, setPostPinned] = useState(true);
  const [postPresetCover] = useState<string>('');
  const [postCoverMeta, setPostCoverMeta] = useState<{
    fileId: string;
    fileName: string;
    mimeType: DocumentMimeType;
  } | null>(null);
  const [savingPost, setSavingPost] = useState(false);

  const [savingSeason, setSavingSeason] = useState(false);
  const [editingSeasonId, setEditingSeasonId] = useState<string | null>(null);
  const [editSeasonName, setEditSeasonName] = useState('');
  const [editSeasonNum, setEditSeasonNum] = useState(1);
  const [editSeasonPrize, setEditSeasonPrize] = useState('');
  const [editSeasonMaxTeams, setEditSeasonMaxTeams] = useState(16);
  const [editSeasonStart, setEditSeasonStart] = useState('');
  const [editSeasonEnd, setEditSeasonEnd] = useState('');

  const startEditSeason = (s: Season) => {
    setEditingSeasonId(s.id);
    setEditSeasonName(s.name);
    setEditSeasonNum(s.seasonNumber);
    setEditSeasonPrize(s.prizePool);
    setEditSeasonMaxTeams(s.maxTeamsPerGame);
    setEditSeasonStart(s.startDate);
    setEditSeasonEnd(s.endDate);
  };

  const handleSaveEditSeason = async (target: Season) => {
    const cleanName = editSeasonName.trim();
    if (cleanName.length < 2) {
      toast.error('Nama season minimal 2 karakter.');
      return;
    }
    setSavingSeason(true);
    try {
      const resp = await apiPatch<{ ok: boolean; season?: Season }>(
        `/api/seasons/${encodeURIComponent(target.id)}`,
        {
          name: cleanName,
          seasonNumber: Math.max(1, Math.floor(editSeasonNum)),
          prizePool: editSeasonPrize.trim() || target.prizePool,
          maxTeamsPerGame: Math.max(4, Math.min(64, editSeasonMaxTeams)),
          startDate: editSeasonStart || target.startDate,
          endDate: editSeasonEnd || target.endDate,
        },
      );
      if (resp.season) {
        queryClient.setQueryData<Season[]>(['seasons'], (prev = []) =>
          prev.map((row) => (row.id === target.id ? resp.season! : row)),
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['seasons'] });
      setEditingSeasonId(null);
      toast.success(
        `Data "${cleanName}" (Season ${Math.max(1, Math.floor(editSeasonNum))}) berhasil disimpan.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui season.';
      toast.error(msg);
    } finally {
      setSavingSeason(false);
    }
  };

  const handleCreateSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSeason(true);
    try {
      const resp = await apiPost<{ id: string; game: GameSlug; season?: Season }>(
        '/api/seasons',
        {
          game: seasonGame,
          name:
            seasonName.trim() ||
            `${GAME_META[seasonGame].name} — Season ${seasonNumber}`,
          seasonNumber: Math.max(1, Math.floor(seasonNumber)),
          prizePool: prizePool.trim() || 'Rp 10.000.000',
          maxTeamsPerGame: Math.max(4, Math.min(64, maxTeams)),
          startDate,
          endDate,
          skFileId: skMeta?.fileId ?? null,
          skFileName: skMeta?.fileName ?? null,
          skMimeType: skMeta?.mimeType ?? null,
        },
      );
      if (resp.season) {
        queryClient.setQueryData<Season[]>(['seasons'], (prev = []) => {
          const archivedPrev = prev.map((s) =>
            (s.game ?? 'pubgm') === seasonGame && s.status === 'ACTIVE'
              ? { ...s, status: 'ARCHIVED' as const }
              : s,
          );
          return [resp.season!, ...archivedPrev];
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['seasons'] });
      setSkMeta(null);
      toast.success(
        `Season ${seasonNumber} (${GAME_META[seasonGame].shortName}) berhasil dibuat dan diaktifkan.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat season.';
      toast.error(msg);
    } finally {
      setSavingSeason(false);
    }
  };

  const handleActivateSeason = async (target: Season) => {
    try {
      const resp = await apiPatch<{ ok: boolean; season?: Season }>(
        `/api/seasons/${encodeURIComponent(target.id)}`,
        { status: 'ACTIVE' },
      );
      const targetGame = target.game ?? 'pubgm';
      queryClient.setQueryData<Season[]>(['seasons'], (prev = []) =>
        prev.map((s) => {
          if (s.id === target.id) return resp.season ?? { ...s, status: 'ACTIVE' };
          if ((s.game ?? 'pubgm') === targetGame && s.status === 'ACTIVE') {
            return { ...s, status: 'ARCHIVED' };
          }
          return s;
        }),
      );
      void queryClient.invalidateQueries({ queryKey: ['seasons'] });
      toast.success(
        `${target.name} kini menjadi Season aktif untuk ${GAME_META[targetGame].shortName}.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengaktifkan season.';
      toast.error(msg);
    }
  };

  const handleAttachSkToSeason = async (
    target: Season,
    meta: { fileId: string; fileName: string; mimeType: DocumentMimeType },
  ) => {
    try {
      const resp = await apiPatch<{ ok: boolean; season?: Season }>(
        `/api/seasons/${encodeURIComponent(target.id)}`,
        {
          skFileId: meta.fileId,
          skFileName: meta.fileName,
          skMimeType: meta.mimeType,
        },
      );
      queryClient.setQueryData<Season[]>(['seasons'], (prev = []) =>
        prev.map((s) =>
          s.id === target.id
            ? resp.season ?? {
                ...s,
                skFileId: meta.fileId,
                skFileName: meta.fileName,
                skMimeType: meta.mimeType,
              }
            : s,
        ),
      );
      void queryClient.invalidateQueries({ queryKey: ['seasons'] });
      toast.success(`SK Kepanitiaan berhasil ditautkan ke ${target.name}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menautkan SK.';
      toast.error(msg);
    }
  };

  const handleDeleteSeason = async (target: Season) => {
    try {
      await apiDelete(`/api/seasons/${encodeURIComponent(target.id)}`);
      queryClient.setQueryData<Season[]>(['seasons'], (prev = []) =>
        prev.filter((s) => s.id !== target.id),
      );
      void queryClient.invalidateQueries({ queryKey: ['seasons'] });
      toast.success(`Season "${target.name}" berhasil dihapus.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus season.';
      toast.error(msg);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetSeason) return;

    const cleanTitle = postTitle.trim();
    const cleanContent = postContent.trim();
    if (cleanTitle.length < 2 || cleanContent.length < 5) {
      toast.error(
        'Judul (min. 2 huruf) dan isi pengumuman (min. 5 huruf) wajib diisi.',
      );
      return;
    }

    setSavingPost(true);
    try {
      await apiPost('/api/posts', {
        seasonId: targetSeason.id,
        game: postGame,
        title: cleanTitle,
        content: cleanContent,
        category: postCategory,
        coverImageUrl: postCoverMeta ? null : postPresetCover || null,
        coverFileId: postCoverMeta?.fileId ?? null,
        pinned: postPinned,
      });
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      setPostTitle('');
      setPostContent('');
      setPostCoverMeta(null);
      toast.success(
        `Pengumuman "${cleanTitle}" berhasil diterbitkan ke Halaman Utama.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menerbitkan pengumuman.';
      toast.error(msg);
    } finally {
      setSavingPost(false);
    }
  };

  const handleTogglePostPinned = async (post: Post) => {
    try {
      await apiPatch(`/api/posts/${encodeURIComponent(post.id)}`, {
        pinned: !post.pinned,
      });
      queryClient.setQueryData<Post[]>(['posts', targetSeason?.id ?? null], (prev = []) =>
        prev.map((p) => (p.id === post.id ? { ...p, pinned: !post.pinned } : p)),
      );
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      toast.success(
        !post.pinned ? 'Pengumuman disematkan di atas.' : 'Sematan pengumuman dilepas.',
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memperbarui pengumuman.';
      toast.error(msg);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await apiDelete(`/api/posts/${encodeURIComponent(postId)}`);
      queryClient.setQueryData<Post[]>(['posts', targetSeason?.id ?? null], (prev = []) =>
        prev.filter((p) => p.id !== postId),
      );
      void queryClient.invalidateQueries({ queryKey: ['posts'] });
      toast.success('Pengumuman dihapus dari Halaman Utama.');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus pengumuman.';
      toast.error(msg);
    }
  };

  const handleUpdatePlayerPhoto = async (
    player: Player,
    file: File | undefined,
  ) => {
    if (!file) return;
    const resolvedSeasonId = targetSeason?.id || player.seasonId || `${player.game}_season_1`;
    setUpdatingPlayerPhotoId(player.id);
    try {
      const uploaded = await uploadTournamentDocument({
        file,
        category: 'player_photo',
        game: player.game,
        seasonId: resolvedSeasonId,
        imageOnly: true,
        allowPng: true,
      });
      await apiPatch(`/api/players/${encodeURIComponent(player.id)}/photo`, {
        photoFileId: uploaded.fileId,
        photoUrl: null,
      });
      queryClient.setQueryData<Player[]>(
        ['players', resolvedSeasonId, player.game],
        (prev = []) =>
          prev.map((pl) =>
            pl.id === player.id
              ? { ...pl, photoFileId: uploaded.fileId, photoUrl: null }
              : pl,
          ),
      );
      void queryClient.invalidateQueries({ queryKey: ['players'] });
      const destLabel =
        uploaded.source === 'google_drive' ? 'Google Drive' : 'Penyimpanan Web';
      toast.success(
        `Foto pemain ${player.nickname} berhasil disimpan ke ${destLabel}.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memperbarui foto pemain.';
      toast.error(msg);
    } finally {
      setUpdatingPlayerPhotoId(null);
    }
  };

  const handleDeleteTeam = async (teamId: string) => {
    try {
      await apiDelete(`/api/teams/${encodeURIComponent(teamId)}`);
      queryClient.setQueryData(
        ['teams', targetSeason?.id ?? null, selectedGame],
        (prev: { id: string }[] = []) => prev.filter((t) => t.id !== teamId),
      );
      queryClient.setQueryData<Player[]>(
        ['players', targetSeason?.id ?? null, selectedGame],
        (prev = []) => prev.filter((p) => p.teamId !== teamId),
      );
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
      void queryClient.invalidateQueries({ queryKey: ['players'] });
      toast.success('Tim berhasil dihapus dari pendaftaran.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus tim.';
      toast.error(msg);
    }
  };

  const actorRoleLabel = ROLE_LABELS[role];
  const displayName = authSession.user?.displayName ?? actorRoleLabel;
  const supabaseRtActive = isSupabaseRealtimeAvailable();
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference - (docStats.percentage / 100) * ringCircumference;

  return (
    <main className="w-full max-w-[1380px] mx-auto px-4 sm:px-6 pb-12 pt-5 space-y-6">
      {/* Mobile Navigation Strip */}
      <div className="flex md:hidden items-center gap-1.5 p-1.5 bg-white dark:bg-[#121826] rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] overflow-x-auto">
        <button
          type="button"
          onClick={() => onChangeSection('overview')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            activeSection === 'overview'
              ? 'bg-[#8652F0] text-white'
              : 'text-[#64748B] dark:text-[#94A3B8]'
          }`}
        >
          <LayoutDashboard className="w-3.5 h-3.5" />
          <span>Dasbor</span>
        </button>
        {allowedGames.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => onChangeSection(g)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === g
                ? GAME_THEME[g].activePill
                : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            <GameLogo game={g} size="xs" className="rounded" />
            <span>{GAME_META[g].shortName}</span>
          </button>
        ))}
      </div>

      {/* ===================================================================== */}
      {/* VIEW 1: SETTINGS (Opened from Top-Right Profile Menu)                 */}
      {/* ===================================================================== */}
      {activeSection === 'settings' && (
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl ep-brand-badge text-white flex items-center justify-center shrink-0 shadow-xs">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9]">
                  Pengaturan
                </h1>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Kelola Google Drive, identitas logo, dan koneksi basis data
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onChangeSection('overview')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] cursor-pointer w-fit"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#C4B5FD]" />
              Kembali
            </button>
          </div>

          {isAdmin ? (
            <AdminSettingsPanel seasonId={seasonId ?? 'global'} />
          ) : (
            <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      driveAuth.connected
                        ? 'bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#00B878] dark:text-[#34D399]'
                        : 'bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#8652F0] dark:text-[#C4B5FD]'
                    }`}
                  >
                    <Cloud className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[#8652F0] dark:text-[#C4B5FD]">
                      Penyimpanan Berkas Google Drive (PDF / JPEG / PNG)
                    </p>
                    <h2 className="text-base font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9]">
                      {driveAuth.connected
                        ? `Google Drive Aktif (${driveAuth.userEmail ?? 'Akun Terhubung'})`
                        : driveAuth.needsReconnect
                          ? `Otorisasi Ulang Google Drive (${driveAuth.userEmail ?? 'Sesi Berakhir'})`
                          : 'Hubungkan Google Drive'}
                    </h2>
                  </div>
                </div>

                {driveAuth.connected ? (
                  <button
                    type="button"
                    onClick={() =>
                      void signOutGoogleDrive().then(() =>
                        toast.info('Koneksi Google Drive diputuskan.'),
                      )
                    }
                    className="px-4 py-2 rounded-full bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-300 text-xs font-bold cursor-pointer w-fit"
                  >
                    Putuskan Drive
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={driveAuth.loading}
                    onClick={() =>
                      void signInWithGoogleDrive()
                        .then(() =>
                          toast.success('Google Drive berhasil terhubung.'),
                        )
                        .catch((e) => {
                          const msg =
                            e instanceof Error
                              ? e.message
                              : 'Gagal menghubungkan Google Drive.';
                          toast.error(msg);
                        })
                    }
                    className="px-4 py-2.5 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer disabled:opacity-60 w-fit"
                  >
                    {driveAuth.loading
                      ? 'Menghubungkan...'
                      : driveAuth.needsReconnect
                        ? 'Otorisasi Ulang Drive'
                        : 'Hubungkan Google Drive'}
                  </button>
                )}
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Jika Google Drive terhubung, unggahan berkas tim dan foto pemain tersimpan otomatis dalam folder terstruktur. Pengaturan identitas situs dan basis data dikelola oleh Super Admin.
              </p>
            </div>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: DASHBOARD OVERVIEW (Bento Charts, Tables, Stats & Admin Tabs) */}
      {/* ===================================================================== */}
      {activeSection === 'overview' && (
        <section className="space-y-6">
          {/* Greeting & Master Design Season + Quick Action Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9] tracking-tight truncate">
                {timeGreeting}, {displayName}
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8] truncate">
                {targetSeason
                  ? `${targetSeason.name} (Season ${targetSeason.seasonNumber})`
                  : 'Selamat datang di Dashboard Esport Peninjauan'}{' '}
                · {actorRoleLabel}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {seasons.length > 0 && (
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#A78BFA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label="Pilih Season Dasbor"
                    value={targetSeason?.id ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setManageSeasonId(nextId);
                      const picked = seasons.find((s) => s.id === nextId);
                      const pickedGame = (picked?.game ?? 'pubgm') as GameSlug;
                      if (allowedGames.includes(pickedGame)) {
                        setBentoGame(pickedGame);
                      }
                    }}
                    className="appearance-none pl-9 pr-9 py-2 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] hover:border-[#8652F0]/50 text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer shadow-xs"
                  >
                    {seasons
                      .filter((s) =>
                        isAdmin ? true : allowedGames.includes((s.game ?? 'pubgm') as GameSlug),
                      )
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.status === 'ACTIVE' ? 'Aktif' : 'Arsip'})
                        </option>
                      ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              )}

              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => selectOverviewTab('committee')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#121826] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#C4B5FD]" />
                    Tambah SK Panitia
                  </button>
                  <button
                    type="button"
                    onClick={() => selectOverviewTab('seasons')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#121826] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer shadow-xs"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#20D8CF]" />
                    Unggah Dokumen
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  selectGameSubTab('input');
                  onChangeSection(allowedGames.includes(bentoGame) ? bentoGame : allowedGames[0]);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 text-[#50F020]" />
                Input Skor
              </button>
            </div>
          </div>

          {/* Admin Sub-Navigation inside Dashboard */}
          {isAdmin && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => selectOverviewTab('bento')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  overviewTab === 'bento'
                    ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-xs'
                    : 'bg-white dark:bg-[#121826] text-[#64748B] dark:text-[#94A3B8] border border-[#E6EAF2] dark:border-[#1F273B] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Ringkasan
              </button>
              <button
                type="button"
                onClick={() => selectOverviewTab('posts')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  overviewTab === 'posts'
                    ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-xs'
                    : 'bg-white dark:bg-[#121826] text-[#64748B] dark:text-[#94A3B8] border border-[#E6EAF2] dark:border-[#1F273B] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Pengumuman ({posts.length})
              </button>
              <button
                type="button"
                onClick={() => selectOverviewTab('seasons')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  overviewTab === 'seasons'
                    ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-xs'
                    : 'bg-white dark:bg-[#121826] text-[#64748B] dark:text-[#94A3B8] border border-[#E6EAF2] dark:border-[#1F273B] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Season &amp; SK
              </button>
              <button
                type="button"
                onClick={() => selectOverviewTab('committee')}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  overviewTab === 'committee'
                    ? 'bg-gradient-to-r from-[#8652F0] to-[#6B42E8] text-white shadow-xs'
                    : 'bg-white dark:bg-[#121826] text-[#64748B] dark:text-[#94A3B8] border border-[#E6EAF2] dark:border-[#1F273B] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Akses Panitia ({committeeUsers.length})
              </button>
            </div>
          )}

          {/* MASTER DESIGN BENTO OVERVIEW */}
          {(!isAdmin || overviewTab === 'bento') && (
            <div className="space-y-5">
              {/* Row 1: 4 Pastel-Tinted EP KPI Cards matching Master Design */}
              {(() => {
                const activeCount = allowedGames.filter((g) => activeSeasonByGame[g]?.status === 'ACTIVE').length;
                const totalQuotaAllGames = allowedGames.reduce(
                  (acc, g) => acc + (activeSeasonByGame[g]?.maxTeamsPerGame ?? 16),
                  0,
                );
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="relative overflow-hidden ep-kpi-purple rounded-2xl p-4 sm:p-5 border border-[#8652F0]/18 dark:border-[#8652F0]/30 shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-[#8652F0] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(134,82,240,0.3)]">
                        <Trophy className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 relative z-10">
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Turnamen Aktif
                        </p>
                        <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] leading-tight mt-0.5">
                          {activeCount}
                        </p>
                        <p className="text-[10px] font-bold text-[#00B878] mt-0.5 truncate">
                          {isAdmin ? 'PUBGM · MLBB · FF' : `${GAME_META[allowedGames[0]].shortName} Aktif`}
                        </p>
                      </div>
                      <Trophy className="w-14 h-14 text-[#8652F0]/10 dark:text-[#8652F0]/15 absolute -right-2 -bottom-2 pointer-events-none" />
                    </div>

                    <div className="relative overflow-hidden ep-kpi-green rounded-2xl p-4 sm:p-5 border border-[#00B878]/18 dark:border-[#00B878]/30 shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-[#00B878] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(0,184,120,0.28)]">
                        <Users className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 relative z-10">
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Tim Terdaftar
                        </p>
                        <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] leading-tight mt-0.5">
                          {allTeams.length}
                        </p>
                        <p className="text-[10px] font-bold text-[#00B878] mt-0.5 truncate">
                          dari {totalQuotaAllGames} slot · {allPlayers.length} Pemain
                        </p>
                      </div>
                      <Users className="w-14 h-14 text-[#00B878]/10 dark:text-[#00B878]/15 absolute -right-2 -bottom-2 pointer-events-none" />
                    </div>

                    <div className="relative overflow-hidden ep-kpi-cyan rounded-2xl p-4 sm:p-5 border border-[#20D8CF]/22 dark:border-[#20D8CF]/30 shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-[#20D8CF] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(32,216,207,0.28)]">
                        <Calendar className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 relative z-10">
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Pertandingan
                        </p>
                        <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] leading-tight mt-0.5">
                          {totalMatchesLogged}
                        </p>
                        <p className="text-[10px] font-bold text-[#00B878] mt-0.5 truncate">
                          Skor &amp; Bracket tersinkron
                        </p>
                      </div>
                      <Calendar className="w-14 h-14 text-[#20D8CF]/12 dark:text-[#20D8CF]/15 absolute -right-2 -bottom-2 pointer-events-none" />
                    </div>

                    <div className="relative overflow-hidden ep-kpi-lime rounded-2xl p-4 sm:p-5 border border-[#50F020]/25 dark:border-[#50F020]/25 shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#00B878] to-[#50F020] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(80,240,32,0.25)]">
                        <Wallet className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 relative z-10">
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          Total Hadiah
                        </p>
                        <p className="text-lg sm:text-xl font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] truncate leading-tight mt-0.5">
                          {bentoSeason?.prizePool ?? targetSeason?.prizePool ?? 'Belum Diatur'}
                        </p>
                        <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                          {GAME_META[bentoGame].shortName} · Resmi
                        </p>
                      </div>
                      <Award className="w-14 h-14 text-[#50F020]/14 dark:text-[#50F020]/15 absolute -right-2 -bottom-2 pointer-events-none" />
                    </div>
                  </div>
                );
              })()}

              {/* Row 2: 12-Col Master Design Asymmetric Bento Grid (8 Cols Left + 4 Cols Right) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* LEFT 8 COLS: Featured Season Hero + Klasemen & Bracket/MVP + Profil & Verifikasi Berkas */}
                <div className="xl:col-span-8 space-y-5">
                  {/* Featured Active Season Hero Card matching Master Design */}
                  <div className="bg-white dark:bg-[#121826] rounded-3xl p-4 sm:p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                    {/* Left Artwork Card */}
                    <div className="md:col-span-5 ep-hero-gradient rounded-2xl p-5 text-white relative overflow-hidden min-h-[212px] flex flex-col justify-between">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-8 -top-8 w-36 h-36 rounded-full bg-[#8652F0]/35 blur-xl"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -left-8 -bottom-10 w-36 h-36 rounded-full bg-[#20D8CF]/25 blur-xl"
                      />

                      <div className="flex items-center justify-between gap-2 relative z-10">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-bold tracking-wide uppercase backdrop-blur-xs">
                          <GameLogo game={bentoGame} size="xs" className="rounded" />
                          <span>{GAME_META[bentoGame].shortName}</span>
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-[#50F020]/20 text-[#50F020] text-[10px] font-extrabold">
                          {bentoSeason ? `SEASON ${bentoSeason.seasonNumber}` : 'EP ARENA'}
                        </span>
                      </div>

                      <div className="flex items-center justify-center py-3 relative z-10">
                        <div className="p-3 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-xs shadow-inner">
                          <GameLogo game={bentoGame} size="xl" />
                        </div>
                      </div>

                      <div className="space-y-0.5 relative z-10 text-center">
                        <p className="text-base font-display font-extrabold leading-tight">
                          {GAME_META[bentoGame].name}
                        </p>
                        <p className="text-[11px] text-white/80 truncate">
                          {bentoSeason ? bentoSeason.name : 'Esport Peninjauan Arena'}
                        </p>
                      </div>
                    </div>

                    {/* Right Season Metadata, Quota Progress Across Games & CTA */}
                    <div className="md:col-span-7 space-y-3.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[#008A5B] dark:text-[#34D399] text-[11px] font-bold">
                          <span className="w-2 h-2 rounded-full bg-[#50F020]" />
                          {bentoSeason?.status === 'ARCHIVED' ? 'Arsip' : 'Aktif'}
                        </span>

                        <div className="flex items-center gap-1">
                          {allowedGames.map((slug) => (
                            <button
                              key={slug}
                              type="button"
                              onClick={() => setBentoGame(slug)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                                bentoGame === slug
                                  ? GAME_THEME[slug].activePill
                                  : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                              }`}
                            >
                              {GAME_META[slug].shortName}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h2 className="text-lg sm:text-xl font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9] truncate">
                          {bentoSeason
                            ? `${GAME_META[bentoGame].name} — Season ${bentoSeason.seasonNumber}`
                            : `${GAME_META[bentoGame].name} — Siap Dimulai`}
                        </h2>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                          {bentoSeason
                            ? bentoSeason.name
                            : 'Kelola tim, roster, sket bracket, dan klasemen langsung per cabang game'}
                        </p>
                      </div>

                      {/* Bar Chart Distribution across PUBGM / ML / FF */}
                      <div className="space-y-1.5 text-[11px]">
                        {allowedGames.map((slug) => {
                          const count = gameTeamCounts[slug];
                          const maxQuota = activeSeasonByGame[slug]?.maxTeamsPerGame ?? 16;
                          const pct = Math.min(100, Math.round((count / Math.max(1, maxQuota)) * 100));
                          return (
                            <div key={slug} className="space-y-1">
                              <div className="flex justify-between text-[#64748B] dark:text-[#94A3B8] font-mono-tabular text-[10px]">
                                <span className="font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                                  {GAME_META[slug].name}
                                </span>
                                <span>
                                  {count} / {maxQuota} Tim ({pct}%)
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    slug === 'pubgm'
                                      ? 'bg-gradient-to-r from-[#50F020] via-[#00B878] to-[#8652F0]'
                                      : slug === 'ml'
                                        ? 'bg-gradient-to-r from-[#20D8CF] to-[#8652F0]'
                                        : 'bg-gradient-to-r from-[#F97316] to-[#8652F0]'
                                  }`}
                                  style={{ width: `${Math.max(4, pct)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <div className="p-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336]">
                          <p className="text-[#64748B] dark:text-[#94A3B8] text-[10px]">Periode</p>
                          <p className="font-bold text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular truncate mt-0.5">
                            {bentoSeason ? bentoSeason.startDate : 'TBD'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (targetSeason?.skFileId) {
                              setPreviewFileId(targetSeason.skFileId);
                            } else if (isAdmin) {
                              selectOverviewTab('committee');
                            }
                          }}
                          className="p-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] hover:border-[#8652F0] border border-transparent text-left cursor-pointer"
                        >
                          <p className="text-[#64748B] dark:text-[#94A3B8] text-[10px]">SK Panitia</p>
                          <p className="font-bold text-[#8652F0] dark:text-[#C4B5FD] truncate mt-0.5">
                            {targetSeason?.skFileId ? 'Pratinjau SK' : 'Belum Unggah'}
                          </p>
                        </button>
                        <div className="p-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336]">
                          <p className="text-[#64748B] dark:text-[#94A3B8] text-[10px]">Hadiah</p>
                          <p className="font-bold text-[#00B878] font-mono-tabular truncate mt-0.5">
                            {bentoSeason?.prizePool ?? targetSeason?.prizePool ?? 'Resmi'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          selectGameSubTab('klasemen');
                          onChangeSection(
                            allowedGames.includes(bentoGame) ? bentoGame : allowedGames[0],
                          );
                        }}
                        className="w-full py-2.5 px-5 rounded-xl ep-btn-gradient text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                      >
                        <span>Kelola Divisi {GAME_META[bentoGame].shortName}</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Row 2B: Side-by-Side Klasemen Teratas (7 Cols) & Bracket/MVP Spotlight (5 Cols) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Klasemen Teratas (Locked-Height Preview Table) */}
                    <div className="lg:col-span-7 bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <BarChart3 className="w-4 h-4 text-[#8652F0] shrink-0" />
                          <h2 className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                            Klasemen Sementara — {GAME_META[bentoGame].shortName}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            selectGameSubTab('klasemen');
                            onChangeSection(
                              allowedGames.includes(bentoGame) ? bentoGame : allowedGames[0],
                            );
                          }}
                          className="text-xs font-bold text-[#8652F0] dark:text-[#20D8CF] hover:underline shrink-0 cursor-pointer"
                        >
                          Lengkap →
                        </button>
                      </div>

                      <div className="h-[224px] min-h-[224px] max-h-[224px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B]">
                        {bentoGame === 'ml' ? (
                          <table className="w-full min-w-[380px] table-fixed text-left border-collapse text-xs">
                            <thead className="sticky top-0 z-10 bg-[#F4F5FA] dark:bg-[#1B2336] border-b border-[#E6EAF2] dark:border-[#1F273B]">
                              <tr className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                <th className="w-24 py-2.5 pl-3 pr-2">Babak</th>
                                <th className="py-2.5 px-2">Pertandingan Bracket</th>
                                <th className="w-20 py-2.5 pl-2 pr-3 text-right">Skor</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                              {mlMatches.length === 0 ? (
                                ['Match 1', 'Match 2', 'Semi Final', 'Grand Final'].map(
                                  (stageLabel, idx) => (
                                    <tr key={`empty-ml-${idx}`} className="opacity-70">
                                      <td className="py-2.5 pl-3 pr-2 font-mono-tabular text-[11px] font-bold text-[#94A3B8] truncate">
                                        {stageLabel}
                                      </td>
                                      <td className="py-2.5 px-2 text-[#64748B] dark:text-[#94A3B8] truncate">
                                        {idx === 0
                                          ? 'Belum ada pertandingan Bracket Mobile Legends'
                                          : 'Slot Pertandingan TBD vs TBD'}
                                      </td>
                                      <td className="py-2.5 pl-2 pr-3 text-right font-mono-tabular font-bold text-[#94A3B8]">
                                        0 - 0
                                      </td>
                                    </tr>
                                  ),
                                )
                              ) : (
                                mlMatches.map((m) => (
                                  <tr key={m.id}>
                                    <td className="py-2.5 pl-3 pr-2 font-mono-tabular text-[11px] font-bold text-[#8652F0] dark:text-[#C4B5FD] truncate">
                                      {m.stage}
                                    </td>
                                    <td
                                      title={`${m.teamAName} vs ${m.teamBName}`}
                                      className="py-2.5 px-2 font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate"
                                    >
                                      {m.teamAName} vs {m.teamBName}
                                    </td>
                                    <td className="py-2.5 pl-2 pr-3 text-right font-mono-tabular font-bold text-[#12161F] dark:text-[#F1F5F9]">
                                      {m.scoreA} - {m.scoreB}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        ) : (
                          <table className="w-full min-w-[400px] table-fixed text-left border-collapse text-xs">
                            <thead className="sticky top-0 z-10 bg-[#F4F5FA] dark:bg-[#1B2336] border-b border-[#E6EAF2] dark:border-[#1F273B]">
                              <tr className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                <th className="w-12 py-2.5 pl-3 pr-1">#</th>
                                <th className="py-2.5 px-2">Tim</th>
                                <th className="w-14 py-2.5 px-1 text-right">Match</th>
                                <th className="w-14 py-2.5 px-1 text-right">Kills</th>
                                <th className="w-20 py-2.5 pl-1 pr-3 text-right">Total Poin</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                              {bentoStandings.length === 0 ? (
                                [1, 2, 3, 4, 5].map((rankNo) => (
                                  <tr key={`empty-br-${rankNo}`} className="opacity-70">
                                    <td className="py-2.5 pl-3 pr-1 font-mono-tabular font-bold text-[#94A3B8]">
                                      {rankNo}
                                    </td>
                                    <td className="py-2.5 px-2 text-[#64748B] dark:text-[#94A3B8] truncate">
                                      {rankNo === 1
                                        ? `Belum ada data klasemen ${GAME_META[bentoGame].shortName}`
                                        : `Slot Tim #${rankNo}`}
                                    </td>
                                    <td className="py-2.5 px-1 text-right font-mono-tabular text-[#94A3B8]">0</td>
                                    <td className="py-2.5 px-1 text-right font-mono-tabular text-[#94A3B8]">0</td>
                                    <td className="py-2.5 pl-1 pr-3 text-right font-mono-tabular font-bold text-[#94A3B8]">
                                      0
                                    </td>
                                  </tr>
                                ))
                              ) : (
                                bentoStandings.map((row) => (
                                  <tr key={row.teamId}>
                                    <td className="py-2.5 pl-3 pr-1 font-mono-tabular font-bold">
                                      <span
                                        className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-[10px] ${
                                          row.rank === 1
                                            ? 'bg-[#00B878] text-white'
                                            : 'text-[#64748B] dark:text-[#94A3B8]'
                                        }`}
                                      >
                                        {row.rank}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <TeamAvatar
                                          name={row.teamName}
                                          shortTag={row.shortTag}
                                          crestUrl={row.crestUrl}
                                          size="sm"
                                        />
                                        <span
                                          title={row.teamName}
                                          className="font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate"
                                        >
                                          {row.teamName}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-1 text-right font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
                                      {row.matchesPlayed}
                                    </td>
                                    <td className="py-2.5 px-1 text-right font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
                                      {row.killPoints}
                                    </td>
                                    <td className="py-2.5 pl-1 pr-3 text-right font-mono-tabular font-extrabold text-[#12161F] dark:text-[#F1F5F9]">
                                      {row.totalPoints}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </div>

                    {/* Statistik MVP Pemain (Top 3) + Quick Bracket Link */}
                    <div className="lg:col-span-5 bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Award className="w-4 h-4 text-[#8652F0] shrink-0" />
                          <h2 className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                            Top 3 MVP &amp; Bracket
                          </h2>
                        </div>
                        {allowedGames.includes('ml') && (
                          <button
                            type="button"
                            onClick={() => {
                              selectGameSubTab('klasemen');
                              onChangeSection('ml');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#8652F0] dark:text-[#20D8CF] hover:underline shrink-0 cursor-pointer"
                          >
                            <GitBranch className="w-3 h-3" />
                            <span>Bracket →</span>
                          </button>
                        )}
                      </div>

                      <div className="space-y-2 flex-1 flex flex-col justify-center">
                        {bentoTopMvps.length === 0
                          ? [1, 2, 3].map((slotNo) => (
                              <div
                                key={`empty-mvp-${slotNo}`}
                                className="p-2.5 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-dashed border-[#CBD5E1] dark:border-[#2C354A] flex items-center gap-2.5 min-w-0 opacity-75"
                              >
                                <div className="w-8 h-8 rounded-xl bg-[#E6EAF2] dark:bg-[#243242] text-[10px] font-mono-tabular font-bold text-[#64748B] dark:text-[#94A3B8] flex items-center justify-center shrink-0">
                                  #{slotNo}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                                    Slot MVP #{slotNo}
                                  </p>
                                  <p className="text-[10px] text-[#94A3B8] truncate font-mono-tabular">
                                    Menunggu data eliminasi
                                  </p>
                                </div>
                              </div>
                            ))
                          : bentoTopMvps.map((pl, idx) => (
                              <div
                                key={pl.id}
                                className="p-2.5 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] flex items-center justify-between gap-2.5 min-w-0"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`w-6 h-6 rounded-lg text-[10px] font-mono-tabular font-extrabold flex items-center justify-center shrink-0 ${
                                      idx === 0
                                        ? 'bg-[#00B878] text-white'
                                        : 'bg-[#8652F0]/15 text-[#8652F0] dark:text-[#C4B5FD]'
                                    }`}
                                  >
                                    #{idx + 1}
                                  </span>
                                  <PlayerAvatar
                                    nickname={pl.nickname}
                                    photoUrl={pl.photoUrl}
                                    photoFileId={pl.photoFileId}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <p
                                      title={pl.nickname}
                                      className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                                    >
                                      {pl.nickname}
                                    </p>
                                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                      {pl.teamName}
                                    </p>
                                  </div>
                                </div>
                                <span className="text-[11px] font-mono-tabular font-bold text-[#8652F0] dark:text-[#20D8CF] shrink-0">
                                  {pl.totalKills} Kills
                                </span>
                              </div>
                            ))}
                      </div>
                    </div>
                  </div>

                  {/* Row 2C: Profil Akun + Verifikasi Berkas Donut Ring */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Profil Akun Panitia */}
                    <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-16 h-16 rounded-2xl overflow-hidden bg-gradient-to-br from-[#8652F0]/18 via-[#20D8CF]/12 to-[#00B878]/18 border border-[#E6EAF2] dark:border-[#1F273B] shrink-0">
                          <UserAvatar
                            name={displayName}
                            avatarUrl={authSession.user?.avatarUrl}
                            avatarFileId={authSession.user?.avatarFileId}
                            shape="portrait"
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#8652F0] dark:text-[#C4B5FD] text-[10px] font-bold">
                            <Star className="w-2.5 h-2.5 fill-[#50F020] text-[#50F020]" />
                            {actorRoleLabel}
                          </span>
                          <p
                            title={displayName}
                            className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                          >
                            {displayName}
                          </p>
                          <p className="text-[11px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] truncate">
                            @{authSession.user?.username} ·{' '}
                            {driveAuth.connected ? 'Drive Aktif' : 'Drive Siap'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 shrink-0">
                        {onOpenProfileModal && (
                          <button
                            type="button"
                            onClick={onOpenProfileModal}
                            title="Profil & Kata Sandi"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#8652F0]/15 text-[11px] font-bold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#C4B5FD]" />
                            <span>Profil</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onChangeSection('settings')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#20D8CF]/15 text-[11px] font-bold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5 text-[#00B878]" />
                          <span>Drive</span>
                        </button>
                      </div>
                    </div>

                    {/* Statistik Verifikasi Berkas (PDF / JPEG / PNG) */}
                    <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="relative w-16 h-16 shrink-0">
                          <svg viewBox="0 0 84 84" className="w-16 h-16 -rotate-90">
                            <circle
                              cx="42"
                              cy="42"
                              r={ringRadius}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="8"
                              className="text-[#E6EAF2] dark:text-[#1F273B]"
                            />
                            <circle
                              cx="42"
                              cy="42"
                              r={ringRadius}
                              fill="none"
                              stroke="#00B878"
                              strokeWidth="8"
                              strokeLinecap="round"
                              strokeDasharray={ringCircumference}
                              strokeDashoffset={ringDashOffset}
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-xs font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9]">
                              {docStats.percentage}%
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1 text-xs min-w-0">
                          <div className="flex items-center gap-1.5">
                            <FileCheck2 className="w-3.5 h-3.5 text-[#00B878] shrink-0" />
                            <h2 className="text-xs font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                              Verifikasi Berkas
                            </h2>
                          </div>
                          <p className="text-[11px] text-[#12161F] dark:text-[#F1F5F9] font-semibold truncate">
                            {docStats.verified} Terverifikasi · {docStats.pending} Menunggu
                          </p>
                          <p className="text-[11px] text-[#8652F0] dark:text-[#C4B5FD] truncate">
                            {docStats.driveSyncedCount} Tersimpan di Google Drive
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <div className="flex items-center gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 text-[9px] font-bold">
                            PDF
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#8652F0]/12 dark:bg-[#8652F0]/25 text-[#8652F0] dark:text-[#C4B5FD] text-[9px] font-bold">
                            JPG
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008758] dark:text-[#34D399] text-[9px] font-bold">
                            PNG
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* RIGHT 4 COLS: Aktivitas Terbaru Vertical Timeline + Notifikasi/Panitia + Supabase Card */}
                <div className="xl:col-span-4 flex flex-col gap-5">
                  {/* Aktivitas Terbaru Timeline matching Master Design */}
                  <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                        Aktivitas Terbaru
                      </h2>
                      <span className="text-xs font-bold text-[#8652F0] dark:text-[#20D8CF] tabular-nums">
                        {feedItems.length} Entri
                      </span>
                    </div>

                    <div className="h-[275px] min-h-[275px] max-h-[275px] overflow-y-auto pr-1">
                      {feedItems.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center px-4 py-6 rounded-2xl bg-[#F4F5FA]/80 dark:bg-[#1B2336]/55 border border-dashed border-[#CBD5E1] dark:border-[#2C354A]">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#8652F0]/15 to-[#20D8CF]/20 text-[#8652F0] dark:text-[#20D8CF] flex items-center justify-center mb-3">
                            <Activity className="w-5 h-5" />
                          </div>
                          <p className="text-xs font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                            Belum Ada Aktivitas Skor
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed max-w-[230px]">
                            Riwayat input skor, verifikasi tim, dan pembaruan bracket akan muncul otomatis di sini.
                          </p>
                        </div>
                      ) : (
                        <div className="relative pl-4 space-y-4 before:content-[''] before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-[2px] before:bg-gradient-to-b before:from-[#8652F0]/35 before:via-[#20D8CF]/40 before:to-[#00B878]/35">
                          {feedItems.slice(0, 8).map((item, idx) => {
                            const nodeTones = [
                              'bg-[#8652F0] text-white',
                              'bg-[#00B878] text-white',
                              'bg-[#20D8CF] text-white',
                              'bg-[#50F020] text-[#12161F]',
                            ];
                            const nodeTone = nodeTones[idx % nodeTones.length];
                            const isTeamEvent = item.title.toLowerCase().includes('tim');
                            return (
                              <div
                                key={item.id}
                                className="relative flex items-start justify-between gap-3 pl-5"
                              >
                                <span
                                  className={`absolute -left-2 top-0.5 w-7 h-7 rounded-full flex items-center justify-center shadow-xs ring-4 ring-white dark:ring-[#121826] shrink-0 ${nodeTone}`}
                                >
                                  {isTeamEvent ? (
                                    <Users className="w-3.5 h-3.5" />
                                  ) : (
                                    <Trophy className="w-3.5 h-3.5" />
                                  )}
                                </span>

                                <div className="min-w-0 flex-1">
                                  <p
                                    title={item.title}
                                    className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] leading-snug line-clamp-1"
                                  >
                                    {item.title}
                                  </p>
                                  <p
                                    title={item.subtitle || item.actorRoleLabel}
                                    className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate"
                                  >
                                    {item.subtitle ? `${item.subtitle} · ` : ''}
                                    {item.actorRoleLabel}
                                  </p>
                                </div>

                                <span className="text-[10px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap shrink-0 pt-0.5">
                                  {formatFeedTime(item.createdAt ?? null)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Notifikasi & Panitia Bertugas Card */}
                  <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRightPanelTab('notif')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                            rightPanelTab === 'notif'
                              ? 'bg-[#8652F0] text-white'
                              : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        >
                          <Bell className="w-3.5 h-3.5" />
                          <span>Notifikasi</span>
                          {posts.length + Math.min(feedItems.length, 3) > 0 && (
                            <span className="min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-extrabold font-mono-tabular flex items-center justify-center">
                              {posts.length + Math.min(feedItems.length, 3) > 9
                                ? '9+'
                                : posts.length + Math.min(feedItems.length, 3)}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRightPanelTab('panitia')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                            rightPanelTab === 'panitia'
                              ? 'bg-[#8652F0] text-white'
                              : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8]'
                          }`}
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>Panitia</span>
                        </button>
                      </div>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            selectOverviewTab(
                              rightPanelTab === 'notif' ? 'posts' : 'committee',
                            )
                          }
                          className="text-xs font-bold text-[#8652F0] dark:text-[#20D8CF] hover:underline cursor-pointer shrink-0"
                        >
                          Kelola →
                        </button>
                      )}
                    </div>

                    {rightPanelTab === 'notif' ? (
                      <div className="space-y-2 max-h-[175px] overflow-y-auto pr-1">
                        {posts.length === 0 && feedItems.length === 0 ? (
                          <div className="py-5 px-4 rounded-2xl bg-[#F4F5FA]/80 dark:bg-[#1B2336]/60 border border-dashed border-[#CBD5E1] dark:border-[#2C354A] text-center">
                            <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                              Belum ada pengumuman atau pembaruan skor terbaru.
                            </p>
                          </div>
                        ) : (
                          <>
                            {posts.slice(0, 2).map((p) => (
                              <div
                                key={`dash-notif-post-${p.id}`}
                                className="flex items-start justify-between gap-2.5 p-2.5 rounded-2xl bg-[#F4F5FA]/85 dark:bg-[#1B2336]/80"
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <span className="w-7 h-7 rounded-full bg-[#20D8CF]/15 text-[#0F9F97] dark:text-[#20D8CF] flex items-center justify-center shrink-0 mt-0.5">
                                    <Megaphone className="w-3.5 h-3.5" />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                                      {p.title}
                                    </p>
                                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                      {p.authorName} · {p.category}
                                    </p>
                                  </div>
                                </div>
                                <span className="text-[10px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] shrink-0">
                                  {formatFeedTime(p.createdAt ?? null)}
                                </span>
                              </div>
                            ))}
                            {feedItems.slice(0, Math.max(0, 3 - posts.length)).map((item) => (
                              <div
                                key={`dash-notif-feed-${item.id}`}
                                className="flex items-start justify-between gap-2.5 p-2.5 rounded-2xl bg-[#F4F5FA]/85 dark:bg-[#1B2336]/80"
                              >
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <span className="w-7 h-7 rounded-full bg-[#8652F0]/15 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0 mt-0.5">
                                    <Trophy className="w-3.5 h-3.5" />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                                      {item.title}
                                    </p>
                                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                      {item.subtitle || item.actorRoleLabel}
                                    </p>
                                  </div>
                                </div>
                                <span className="text-[10px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] shrink-0">
                                  {formatFeedTime(item.createdAt ?? null)}
                                </span>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="max-h-[175px] overflow-y-auto pr-1 space-y-2">
                        {isAdmin && committeeUsers.length > 0 ? (
                          committeeUsers.map((cu) => (
                            <div
                              key={cu.id}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336]"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar
                                  name={cu.displayName}
                                  avatarUrl={cu.avatarUrl}
                                  avatarFileId={cu.avatarFileId}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p
                                    title={cu.displayName}
                                    className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                                  >
                                    {cu.displayName}
                                  </p>
                                  <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                    {ROLE_LABELS[cu.role]}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                  cu.active
                                    ? 'bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008A5B] dark:text-[#34D399]'
                                    : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    cu.active ? 'bg-[#50F020]' : 'bg-red-500'
                                  }`}
                                />
                                {cu.active ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </div>
                          ))
                        ) : (
                          <div className="p-3 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                name={displayName}
                                avatarUrl={authSession.user?.avatarUrl}
                                avatarFileId={authSession.user?.avatarFileId}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                                  {displayName}
                                </p>
                                <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                  {actorRoleLabel}
                                </p>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008A5B] dark:text-[#34D399] text-[10px] font-bold shrink-0">
                              Aktif
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Supabase & Google Drive Sync Card */}
                  <div className="rounded-3xl p-4 ep-hero-gradient text-white space-y-1 border border-[#8652F0]/35 shadow-[0_10px_24px_rgba(134,82,240,0.18)]">
                    <p className="text-xs font-bold flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-[#50F020] shrink-0" />
                      {supabaseRtActive
                        ? 'Basis Data: Supabase Aktif'
                        : 'Basis Data: Sinkronisasi Server'}
                    </p>
                    <p className="text-[11px] text-white/85">
                      Status: Tersinkron ·{' '}
                      {driveAuth.connected ? 'Google Drive Aktif' : 'Drive Siap Ditautkan'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ADMIN SUB-TAB: POSTINGAN & PENGUMUMAN */}
          {isAdmin && overviewTab === 'posts' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <form
                onSubmit={handleCreatePost}
                className="lg:col-span-2 bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4 h-fit"
              >
                <div>
                  <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Buat Pengumuman
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Pengumuman tampil langsung di Halaman Utama publik
                  </p>
                </div>

                {!targetSeason ? (
                  <p className="text-xs text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-500/15 p-3 rounded-2xl">
                    Aktifkan Season terlebih dahulu sebelum membuat postingan.
                  </p>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                        Target Season
                      </label>
                      <select
                        value={targetSeason.id}
                        onChange={(e) => setManageSeasonId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none"
                      >
                        {seasons.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.status})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                          Cabang Game
                        </label>
                        <select
                          value={postGame}
                          onChange={(e) =>
                            setPostGame(e.target.value as GameSlug | 'all')
                          }
                          className="w-full px-3 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                        >
                          <option value="all">Semua Divisi</option>
                          <option value="pubgm">PUBG Mobile</option>
                          <option value="ml">Mobile Legends</option>
                          <option value="ff">Free Fire</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                          Kategori
                        </label>
                        <select
                          value={postCategory}
                          onChange={(e) =>
                            setPostCategory(e.target.value as PostCategory)
                          }
                          className="w-full px-3 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                        >
                          <option value="PENGUMUMAN">Pengumuman</option>
                          <option value="JADWAL">Jadwal Match</option>
                          <option value="HASIL">Rekap Hasil</option>
                          <option value="ATURAN">Regulasi</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                        Judul Postingan
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={postTitle}
                        onChange={(e) => setPostTitle(e.target.value)}
                        placeholder="Contoh: Jadwal Technical Meeting & Check-in"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none focus:ring-2 focus:ring-[#8652F0]/40"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                        Isi Pengumuman
                      </label>
                      <textarea
                        required
                        rows={4}
                        maxLength={2500}
                        value={postContent}
                        onChange={(e) => setPostContent(e.target.value)}
                        placeholder="Tulis informasi jadwal, aturan room, atau pengumuman resmi turnamen..."
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-xs text-[#12161F] dark:text-[#F1F5F9] leading-relaxed outline-none resize-y focus:ring-2 focus:ring-[#8652F0]/40"
                      />
                    </div>

                    <FileUploader
                      label="Unggah Sampul Opsional (.jpg / .png)"
                      category="post_image"
                      game={postGame}
                      seasonId={targetSeason.id}
                      imageOnly
                      allowPng
                      currentFileId={postCoverMeta?.fileId}
                      currentFileName={postCoverMeta?.fileName}
                      currentMimeType={postCoverMeta?.mimeType}
                      onUploaded={setPostCoverMeta}
                      onPreview={(id) => setPreviewFileId(id)}
                      onClear={() => setPostCoverMeta(null)}
                    />

                    <label className="flex items-center gap-2 text-xs font-medium text-[#12161F] dark:text-[#F1F5F9] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={postPinned}
                        onChange={(e) => setPostPinned(e.target.checked)}
                        className="w-4 h-4 accent-[#8652F0] rounded"
                      />
                      <span>Sematkan di atas Halaman Utama</span>
                    </label>

                    <button
                      type="submit"
                      disabled={savingPost}
                      className="w-full py-3 rounded-full ep-btn-gradient text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shadow-sm"
                    >
                      <Megaphone className="w-4 h-4" />
                      {savingPost ? 'Mempublikasikan...' : 'Publikasikan ke Halaman Utama'}
                    </button>
                  </>
                )}
              </form>

              <div className="lg:col-span-3 bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                      Postingan Terpublikasi ({posts.length})
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Daftar informasi resmi untuk {targetSeason?.name ?? 'Season ini'}
                    </p>
                  </div>
                  <Megaphone className="w-5 h-5 text-[#8652F0] dark:text-[#C4B5FD]" />
                </div>

                <div className="space-y-3 h-[520px] min-h-[520px] max-h-[520px] overflow-y-auto pr-1">
                  {posts.length === 0 ? (
                    <div className="h-full min-h-[460px] flex items-center justify-center px-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8] bg-[#F4F5FA] dark:bg-[#1B2336]/60 rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#2C354A]">
                      Belum ada postingan pada Season ini. Buat pengumuman baru di formulir sebelah kiri.
                    </div>
                  ) : (
                    posts.map((post) => (
                      <div
                        key={post.id}
                        className="p-4 rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA]/70 dark:bg-[#1B2336]/75 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2.5 py-0.5 rounded-full bg-[#8652F0]/12 dark:bg-[#8652F0]/25 text-[#6B35D9] dark:text-[#DDD6FE] text-[10px] font-bold">
                                {POST_CATEGORY_LABELS[post.category]}
                              </span>
                              <span className="text-[11px] font-semibold text-[#8652F0] dark:text-[#C4B5FD]">
                                {post.game === 'all'
                                  ? 'Semua Divisi'
                                  : GAME_META[post.game].shortName}
                              </span>
                              {post.pinned && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/20 px-2 py-0.5 rounded-full">
                                  <Pin className="w-2.5 h-2.5" />
                                  Disematkan
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9]">
                              {post.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleTogglePostPinned(post)}
                              title={post.pinned ? 'Lepas sematan' : 'Sematkan postingan'}
                              className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                                post.pinned
                                  ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-200 dark:border-amber-500/40 text-amber-700 dark:text-amber-300'
                                  : 'bg-white dark:bg-[#121826] border-[#E6EAF2] dark:border-[#1F273B] text-[#64748B] dark:text-[#94A3B8]'
                              }`}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePost(post.id)}
                              aria-label="Hapus postingan"
                              className="p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed whitespace-pre-line">
                          {post.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ADMIN SUB-TAB: MANAJEMEN SEASON & SK */}
          {isAdmin && overviewTab === 'seasons' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <form
                onSubmit={handleCreateSeason}
                className="lg:col-span-2 bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4 h-fit"
              >
                <div>
                  <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Buat Season Baru
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Setiap cabang gim memiliki season aktif secara terpisah.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    Cabang Game Turnamen
                  </label>
                  <select
                    value={seasonGame}
                    onChange={(e) => setSeasonGame(e.target.value as GameSlug)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer"
                  >
                    <option value="pubgm">PUBG Mobile (PUBGM)</option>
                    <option value="ml">Mobile Legends (MLBB)</option>
                    <option value="ff">Free Fire (FF)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    Nama Turnamen / Season
                  </label>
                  <input
                    type="text"
                    required
                    value={seasonName}
                    onChange={(e) => setSeasonName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none focus:ring-2 focus:ring-[#8652F0]/40"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                      Nomor Season
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={seasonNumber}
                      onChange={(e) => setSeasonNumber(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                      Kuota Tim / Game
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={64}
                      value={maxTeams}
                      onChange={(e) => setMaxTeams(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    Total Hadiah
                  </label>
                  <input
                    type="text"
                    required
                    value={prizePool}
                    onChange={(e) => setPrizePool(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                      Tanggal Mulai
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-xs text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                      Tanggal Selesai
                    </label>
                    <input
                      type="date"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-xs text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none"
                    />
                  </div>
                </div>

                <FileUploader
                  label="Unggah SK Kepanitiaan (.pdf / .jpg / .png)"
                  category="sk"
                  game={seasonGame}
                  seasonId={`${seasonGame}_season_${seasonNumber}`}
                  currentFileId={skMeta?.fileId}
                  currentFileName={skMeta?.fileName}
                  currentMimeType={skMeta?.mimeType}
                  onUploaded={setSkMeta}
                  onPreview={(id) => setPreviewFileId(id)}
                  onClear={() => setSkMeta(null)}
                />

                <button
                  type="submit"
                  disabled={savingSeason}
                  className="w-full py-3 rounded-full ep-btn-gradient disabled:opacity-60 text-white text-xs font-bold cursor-pointer shadow-sm"
                >
                  {savingSeason ? 'Menyimpan Season...' : 'Simpan & Aktifkan Season'}
                </button>
              </form>

              <div className="lg:col-span-3 bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
                <div>
                  <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Daftar Season per Gim ({seasons.length})
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Masing-masing cabang gim (PUBGM, ML, FF) memiliki 1 season aktif secara mandiri.
                  </p>
                </div>

                <div className="space-y-3 h-[520px] min-h-[520px] max-h-[520px] overflow-y-auto pr-1">
                  {seasons.length === 0 ? (
                    <div className="h-full min-h-[460px] flex items-center justify-center px-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8] bg-[#F4F5FA] dark:bg-[#1B2336]/60 rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#2C354A]">
                      Belum ada Season tersimpan. Buat Season baru pada formulir di samping.
                    </div>
                  ) : (
                    seasons.map((s) => {
                      const sGame: GameSlug = s.game ?? 'pubgm';
                      const isEditingThis = editingSeasonId === s.id;
                      return (
                      <div
                        key={s.id}
                        className="p-4 rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA]/75 dark:bg-[#1B2336]/75 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <GameLogo game={sGame} size="xs" className="rounded" />
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${GAME_THEME[sGame].softBadge}`}
                              >
                                {GAME_META[sGame].shortName} · S{s.seasonNumber}
                              </span>
                              <span className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9]">
                                {s.name}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  s.status === 'ACTIVE'
                                    ? 'bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008A5B] dark:text-[#34D399]'
                                    : 'bg-[#E2E8F0] dark:bg-[#243242] text-[#475569] dark:text-[#CBD5E1]'
                                }`}
                              >
                                {s.status === 'ACTIVE' ? 'Aktif' : 'Arsip'}
                              </span>
                            </div>
                            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono-tabular mt-0.5">
                              {s.prizePool} · Kuota {s.maxTeamsPerGame} tim · {s.startDate} s/d {s.endDate}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 flex-wrap">
                            <button
                              type="button"
                              onClick={() =>
                                isEditingThis ? setEditingSeasonId(null) : startEditSeason(s)
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-[#121826] border border-[#CBD5E1] dark:border-[#2C354A] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] hover:border-[#8652F0] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#C4B5FD]" />
                              {isEditingThis ? 'Tutup' : 'Sunting'}
                            </button>
                            {s.status !== 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() => void handleActivateSeason(s)}
                                className="px-3.5 py-1.5 rounded-full bg-[#00B878] hover:bg-[#00A56B] text-white text-xs font-semibold cursor-pointer"
                              >
                                Aktifkan
                              </button>
                            )}
                            {s.skFileId && (
                              <button
                                type="button"
                                onClick={() => setPreviewFileId(s.skFileId!)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-[#121826] border border-[#CBD5E1] dark:border-[#2C354A] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5 text-[#20D8CF]" />
                                Lihat SK
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteSeason(s)}
                              className="p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer"
                              aria-label="Hapus season"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isEditingThis && (
                          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <div className="sm:col-span-6 space-y-1">
                              <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                Nama Season
                              </label>
                              <input
                                type="text"
                                value={editSeasonName}
                                onChange={(e) => setEditSeasonName(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                              />
                            </div>
                            <div className="sm:col-span-3 space-y-1">
                              <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                Nomor Season
                              </label>
                              <input
                                type="number"
                                min={1}
                                value={editSeasonNum}
                                onChange={(e) => setEditSeasonNum(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] text-xs font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] outline-none"
                              />
                            </div>
                            <div className="sm:col-span-3 space-y-1">
                              <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                Kuota Tim
                              </label>
                              <input
                                type="number"
                                min={4}
                                max={64}
                                value={editSeasonMaxTeams}
                                onChange={(e) => setEditSeasonMaxTeams(Number(e.target.value))}
                                className="w-full px-3 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] text-xs font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] outline-none"
                              />
                            </div>
                            <div className="sm:col-span-4 space-y-1">
                              <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                Hadiah
                              </label>
                              <input
                                type="text"
                                value={editSeasonPrize}
                                onChange={(e) => setEditSeasonPrize(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                              />
                            </div>
                            <div className="sm:col-span-4 space-y-1">
                              <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                Mulai
                              </label>
                              <input
                                type="date"
                                value={editSeasonStart}
                                onChange={(e) => setEditSeasonStart(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] text-xs font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] outline-none"
                              />
                            </div>
                            <div className="sm:col-span-4 space-y-1">
                              <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                Selesai
                              </label>
                              <input
                                type="date"
                                value={editSeasonEnd}
                                onChange={(e) => setEditSeasonEnd(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] text-xs font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] outline-none"
                              />
                            </div>
                            <div className="sm:col-span-12 flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingSeasonId(null)}
                                className="px-3.5 py-1.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={savingSeason}
                                onClick={() => void handleSaveEditSeason(s)}
                                className="px-4 py-1.5 rounded-full ep-btn-gradient disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                              >
                                {savingSeason ? 'Menyimpan...' : 'Simpan Perubahan'}
                              </button>
                            </div>
                          </div>
                        )}

                        {!s.skFileId && (
                          <FileUploader
                            label="Unggah SK Kepanitiaan (.pdf / .jpg / .png)"
                            category="sk"
                            game={sGame}
                            seasonId={s.id}
                            onUploaded={(meta) => void handleAttachSkToSeason(s, meta)}
                            onPreview={(id) => setPreviewFileId(id)}
                          />
                        )}
                      </div>
                    );})
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ADMIN SUB-TAB: SK & AKSES PANITIA */}
          {isAdmin && overviewTab === 'committee' && (
            <SkPanitiaManager
              seasons={seasons}
              activeSeason={targetSeason}
              committeeUsers={committeeUsers}
              onPreviewFile={(fileId) => setPreviewFileId(fileId)}
              onStatusMessage={() => {}}
              onErrorMessage={() => {}}
            />
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: DEDICATED GAME WORKSPACE (PUBGM | ML | FF)                    */}
      {/* Structured cleanly into: Daftar | Input Nilai | Klasemen | MVP        */}
      {/* ===================================================================== */}
      {isGameSection && (
        <section className="space-y-6">
          {/* Game Workspace Header + 4-Part Navigation */}
          <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <GameLogo game={selectedGame} size="xl" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl sm:text-2xl font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9] truncate">
                      {GAME_META[selectedGame].name}
                    </h1>
                    {targetSeason && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#6B35D9] dark:text-[#DDD6FE] text-[11px] font-bold">
                        Season {targetSeason.seasonNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                    {selectedGame === 'ml'
                      ? 'Eliminasi Bracket (BO3/BO5)'
                      : `Klasemen Poin (${GAME_META[selectedGame].winLabel})`}{' '}
                    · {teams.length} Tim · {players.length} Pemain
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                {isAdmin && selectedGameSeasons.length > 0 && (
                  <select
                    aria-label="Pilih Season"
                    value={targetSeason?.id ?? ''}
                    onChange={(e) => setManageSeasonId(e.target.value)}
                    className="px-3.5 py-2.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer"
                  >
                    {selectedGameSeasons.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.status === 'ACTIVE' ? 'Aktif' : 'Arsip'})
                      </option>
                    ))}
                  </select>
                )}

                {targetSeason && (
                  <button
                    type="button"
                    onClick={() => setPosterModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#243242] text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#C4B5FD]" />
                    Buat Poster
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRegModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full ep-btn-gradient text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5 text-[#50F020]" />
                  Daftarkan Tim {GAME_META[selectedGame].shortName}
                </button>
              </div>
            </div>

            {/* 4 Clean Sub-Tabs: Daftar | Input Nilai | Klasemen | MVP */}
            <div className="pt-3 border-t border-[#E6EAF2] dark:border-[#1F273B] flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => selectGameSubTab('daftar')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  gameSubTab === 'daftar'
                    ? GAME_THEME[selectedGame].activePill
                    : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Daftar ({teams.length})</span>
              </button>

              <button
                type="button"
                onClick={() => selectGameSubTab('input')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  gameSubTab === 'input'
                    ? GAME_THEME[selectedGame].activePill
                    : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Input Nilai</span>
              </button>

              <button
                type="button"
                onClick={() => selectGameSubTab('klasemen')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  gameSubTab === 'klasemen'
                    ? GAME_THEME[selectedGame].activePill
                    : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>
                  {selectedGame === 'ml' ? 'Klasemen & Bracket' : 'Klasemen'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => selectGameSubTab('mvp')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  gameSubTab === 'mvp'
                    ? GAME_THEME[selectedGame].activePill
                    : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8] hover:text-[#12161F] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>MVP ({players.length})</span>
              </button>
            </div>
          </div>

          {!targetSeason && (
            <div className="bg-amber-50 dark:bg-amber-500/10 rounded-2xl px-4 py-3 border border-amber-200 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  Season {GAME_META[selectedGame].name} siap digunakan — tabel tetap ditampilkan dalam ukuran penuh.
                </p>
                <p className="text-[11px] text-amber-700/80 dark:text-amber-200/80">
                  Season 1 akan aktif otomatis saat Anda menambahkan tim pertama{selectedGame === 'ml' ? ' atau membuat sket bracket' : ''}.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    selectOverviewTab('seasons');
                    onChangeSection('overview');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8652F0] hover:bg-[#7340DF] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Atur Season Manual
                </button>
              )}
            </div>
          )}

          {/* SUB-TAB 1: DAFTAR TIM & BERKAS */}
          {gameSubTab === 'daftar' && (
            <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Daftar Tim Terdaftar — {GAME_META[selectedGame].name} ({teams.length})
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Roster pemain, unggah foto player, dan verifikasi berkas pendaftaran (PDF / JPEG / PNG)
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRegModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#50F020]" />
                    Tambah Tim
                  </button>
                  <Users className="w-5 h-5 text-[#8652F0] dark:text-[#C4B5FD]" />
                </div>
              </div>

              {teams.length === 0 ? (
                <div className="h-[440px] min-h-[440px] max-h-[440px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B]">
                  <table className="w-full min-w-[680px] table-fixed text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-[#F4F5FA] dark:bg-[#1B2336] border-b border-[#E6EAF2] dark:border-[#1F273B]">
                      <tr className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        <th className="w-14 py-3 pl-4 pr-2">No</th>
                        <th className="w-56 py-3 px-2">Nama Tim</th>
                        <th className="w-24 py-3 px-2">Tag</th>
                        <th className="py-3 px-2">Roster Pemain &amp; Foto</th>
                        <th className="w-36 py-3 px-2">Berkas</th>
                        <th className="w-28 py-3 pl-2 pr-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#243242]">
                      {[1, 2, 3, 4, 5, 6, 7].map((slotIdx) => (
                        <tr key={`empty-team-${slotIdx}`} className="opacity-70">
                          <td className="py-3.5 pl-4 pr-2 font-mono-tabular font-bold text-[#94A3B8]">
                            #{slotIdx}
                          </td>
                          <td className="py-3.5 px-2 font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
                            {slotIdx === 1
                              ? `Belum ada tim ${GAME_META[selectedGame].shortName}`
                              : `Slot Tim #${slotIdx}`}
                          </td>
                          <td className="py-3.5 px-2 font-mono-tabular text-[#94A3B8]">
                            —
                          </td>
                          <td className="py-3.5 px-2 text-[#94A3B8] truncate">
                            {slotIdx === 1
                              ? 'Daftarkan tim untuk mengisi roster & foto pemain'
                              : 'Menunggu pendaftaran roster'}
                          </td>
                          <td className="py-3.5 px-2 text-[#94A3B8]">—</td>
                          <td className="py-3.5 pl-2 pr-4 text-right text-[#94A3B8]">
                            Kosong
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 content-start h-[440px] min-h-[440px] max-h-[440px] overflow-y-auto pr-1">
                  {teams.map((t) => {
                    const teamPlayers = players.filter((p) => p.teamId === t.id);
                    const docFormatLabel =
                      t.docMimeType === 'application/pdf'
                        ? 'PDF'
                        : t.docMimeType === 'image/png'
                          ? 'PNG'
                          : 'JPG';
                    return (
                      <div
                        key={t.id}
                        className="p-4 rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA] dark:bg-[#1B2336] flex flex-col justify-between gap-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <TeamAvatar
                              name={t.name}
                              shortTag={t.shortTag}
                              crestUrl={t.crestUrl}
                              size="md"
                            />
                            <div className="min-w-0">
                              <p
                                title={t.name}
                                className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                              >
                                {t.name}
                              </p>
                              <p className="text-[11px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] truncate">
                                {t.shortTag} · {t.status}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleDeleteTeam(t.id)}
                            aria-label="Hapus tim"
                            className="p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Player Roster with Photo & Quick Photo Update */}
                        <div className="space-y-1.5 max-h-[200px] overflow-y-auto pr-0.5">
                          {teamPlayers.length > 0 ? (
                            teamPlayers.map((pl) => (
                              <div
                                key={pl.id}
                                className="flex items-center justify-between gap-2 bg-white dark:bg-[#121826] px-2.5 py-1.5 rounded-xl border border-[#E6EAF2] dark:border-[#1F273B]"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <PlayerAvatar
                                    nickname={pl.nickname}
                                    photoUrl={pl.photoUrl}
                                    photoFileId={pl.photoFileId}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <p
                                      title={pl.nickname}
                                      className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                                    >
                                      {pl.nickname}
                                    </p>
                                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                                      {pl.roleInTeam}
                                    </p>
                                  </div>
                                </div>

                                <label
                                  title="Ganti Foto Player (.jpg / .jpeg / .png)"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#8652F0]/15 dark:hover:bg-[#8652F0]/25 text-[10px] font-semibold text-[#8652F0] dark:text-[#C4B5FD] shrink-0 cursor-pointer"
                                >
                                  <Camera className="w-3 h-3" />
                                  <span>
                                    {updatingPlayerPhotoId === pl.id
                                      ? '...'
                                      : 'Foto'}
                                  </span>
                                  <input
                                    type="file"
                                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                                    className="hidden"
                                    onChange={(e) =>
                                      void handleUpdatePlayerPhoto(
                                        pl,
                                        e.target.files?.[0],
                                      )
                                    }
                                  />
                                </label>
                              </div>
                            ))
                          ) : (
                            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                              <span className="font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                                Roster:{' '}
                              </span>
                              {t.playerNames.join(', ')}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-1.5 border-t border-[#E6EAF2] dark:border-[#1F273B]">
                          {t.docFileId ? (
                            <button
                              type="button"
                              onClick={() => setPreviewFileId(t.docFileId!)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8652F0] dark:text-[#C4B5FD] hover:underline cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Pratinjau Berkas ({docFormatLabel})
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                              Tanpa lampiran berkas
                            </span>
                          )}
                          {isGoogleDriveFileId(t.docFileId) && (
                            <span className="text-[10px] font-bold text-[#00B878] dark:text-[#50F020]">
                              Drive
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 2: INPUT NILAI (Always render table/bracket layout even if empty) */}
          {gameSubTab === 'input' && (
            <div>
              {selectedGame === 'ml' ? (
                <MlBracketEditor
                  key={`ml-editor-${targetSeason?.id ?? 'empty'}`}
                  seasonId={targetSeason?.id ?? ''}
                  matches={mlMatches}
                  teams={teams}
                  actorRoleLabel={actorRoleLabel}
                />
              ) : (
                <BattleRoyaleScoreForm
                  key={`${selectedGame}-${targetSeason?.id ?? 'empty'}`}
                  seasonId={targetSeason?.id ?? ''}
                  game={selectedGame}
                  teams={teams}
                  players={players}
                  results={selectedGame === 'pubgm' ? pubgmResults : ffResults}
                  playerLogs={selectedGame === 'pubgm' ? pubgmLogs : ffLogs}
                  actorRoleLabel={actorRoleLabel}
                />
              )}
            </div>
          )}

          {/* SUB-TAB 3: KLASEMEN / BRACKET */}
          {gameSubTab === 'klasemen' && (
            <div>
              {selectedGame === 'ml' ? (
                <MlBracketView matches={mlMatches} teams={teams} />
              ) : (
                <LeaderboardTable
                  game={selectedGame}
                  standings={selectedGameStandings}
                  players={players}
                  winLabel={GAME_META[selectedGame].winLabel}
                />
              )}
            </div>
          )}

          {/* SUB-TAB 4: MVP & PEMAIN (Urutan Kebawah + Page Size Selector) */}
          {gameSubTab === 'mvp' && (
            <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <GameLogo game={selectedGame} size="lg" />
                  <div className="min-w-0">
                    <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                      Peringkat MVP &amp; Roster — {GAME_META[selectedGame].name}
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {selectedGame === 'ml'
                        ? 'Pemain inti & MVP pertandingan Bracket Mobile Legends · Ubah foto peserta tersedia di tab Daftar'
                        : 'Kandidat MVP diurutkan menurun berdasarkan total eliminasi real-time · Ubah foto peserta tersedia di tab Daftar'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    <span>Baris / Halaman:</span>
                    <select
                      aria-label="Jumlah baris MVP per halaman"
                      value={String(mvpPageSize)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setMvpPageSize(
                          val === 'all'
                            ? 'all'
                            : (Number(val) as 10 | 20 | 50),
                        );
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0] cursor-pointer"
                    >
                      <option value="10">10 baris</option>
                      <option value="20">20 baris</option>
                      <option value="50">50 baris</option>
                      <option value="all">Semua</option>
                    </select>
                  </label>
                  <Award className="w-5 h-5 text-[#8652F0] shrink-0" />
                </div>
              </div>

              {sortedGamePlayers.length === 0 ? (
                <>
                  <div className="h-[640px] min-h-[640px] max-h-[640px] overflow-y-auto rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] divide-y divide-[#EEF2F6] dark:divide-[#1F273B]">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const rankNo = idx + 1;
                      return (
                        <div
                          key={`empty-mvp-row-${rankNo}`}
                          className={`px-4 py-3 h-[64px] flex items-center justify-between gap-3 opacity-70 ${
                            rankNo <= 3
                              ? 'bg-[#F4F5FA] dark:bg-[#1B2336]/90'
                              : 'bg-white dark:bg-[#121826]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className={`w-8 h-8 rounded-xl font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 ${
                                rankNo === 1
                                  ? GAME_THEME[selectedGame].activePill
                                  : rankNo <= 3
                                    ? 'bg-[#8652F0]/15 dark:bg-[#8652F0]/25 text-[#8652F0] dark:text-[#C4B5FD]'
                                    : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#475569] dark:text-[#CBD5E1]'
                              }`}
                            >
                              #{rankNo}
                            </span>
                            <div className="w-10 h-10 rounded-2xl bg-[#EEF2F6] dark:bg-[#1E293B] flex items-center justify-center text-[10px] font-bold text-[#94A3B8] shrink-0">
                              --
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                                {rankNo === 1
                                  ? `Belum ada data pemain ${GAME_META[selectedGame].shortName}`
                                  : `Slot Peringkat MVP #${rankNo}`}
                              </p>
                              <p className="text-xs text-[#94A3B8] truncate">
                                {rankNo === 1
                                  ? 'Daftarkan tim pada tab Daftar terlebih dahulu'
                                  : 'Menunggu pendaftaran roster'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {selectedGame !== 'ml' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] font-mono-tabular text-xs font-bold text-[#94A3B8]">
                                <Crosshair className="w-3.5 h-3.5" />0 Kills
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-[#94A3B8]">
                                Menunggu
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between pt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    <span>
                      Menampilkan{' '}
                      <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                        0
                      </strong>{' '}
                      dari{' '}
                      <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                        0
                      </strong>{' '}
                      pemain
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="h-[640px] min-h-[640px] max-h-[640px] overflow-y-auto rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] divide-y divide-[#EEF2F6] dark:divide-[#1F273B]">
                    {pagedGamePlayers.map((player) => {
                      const isMlMatchMvp =
                        selectedGame === 'ml' &&
                        mlMatches.some(
                          (m) =>
                            m.mvpPlayerName &&
                            m.mvpPlayerName.toLowerCase() ===
                              player.nickname.toLowerCase(),
                        );
                      const isHighlight = player.mvpRank <= 3 || isMlMatchMvp;
                      return (
                        <div
                          key={player.id}
                          className={`px-4 py-3 min-h-[64px] flex items-center justify-between gap-3 transition-colors ${
                            isHighlight
                              ? 'bg-[#F4F5FA] dark:bg-[#1B2336]/90'
                              : 'bg-white dark:bg-[#121826] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className={`w-8 h-8 rounded-xl font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 ${
                                player.mvpRank === 1 || isMlMatchMvp
                                  ? GAME_THEME[selectedGame].activePill
                                  : isHighlight
                                    ? 'bg-[#8652F0]/15 dark:bg-[#8652F0]/25 text-[#8652F0] dark:text-[#C4B5FD]'
                                    : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#475569] dark:text-[#CBD5E1]'
                              }`}
                            >
                              {isMlMatchMvp ? 'MVP' : `#${player.mvpRank}`}
                            </span>
                            <PlayerAvatar
                              nickname={player.nickname}
                              photoUrl={player.photoUrl}
                              photoFileId={player.photoFileId}
                              size="md"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                title={player.nickname}
                                className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                              >
                                {player.nickname}
                              </p>
                              <p
                                title={`${player.teamName} · ${player.roleInTeam}`}
                                className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate"
                              >
                                {player.teamName} · {player.roleInTeam}
                                {player.matchesPlayed > 0
                                  ? ` · ${player.matchesPlayed} Match (Avg ${player.avgKills}/m)`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            {selectedGame !== 'ml' ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF7ED] dark:bg-[#EA580C]/15 border border-[#FED7AA] dark:border-[#EA580C]/30 font-mono-tabular text-xs font-extrabold text-[#EA580C] dark:text-[#FDBA74]">
                                <Crosshair className="w-3.5 h-3.5" />
                                {player.totalKills} Kills
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                {isMlMatchMvp ? 'Match MVP' : player.roleInTeam}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {pagedGamePlayers.length < 10 &&
                      Array.from({ length: 10 - pagedGamePlayers.length }, (_, idx) => {
                        const slotNo = mvpStartIndex + pagedGamePlayers.length + idx + 1;
                        return (
                          <div
                            key={`pad-mvp-slot-${slotNo}`}
                            className="px-4 py-3 h-[64px] flex items-center justify-between gap-3 bg-white dark:bg-[#121826] opacity-55"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span className="w-8 h-8 rounded-xl font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 bg-[#F4F5FA] dark:bg-[#1B2336] text-[#94A3B8]">
                                #{slotNo}
                              </span>
                              <div className="w-10 h-10 rounded-2xl bg-[#EEF2F6] dark:bg-[#1E293B] flex items-center justify-center text-[10px] font-bold text-[#94A3B8] shrink-0">
                                --
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-[#94A3B8] truncate">
                                  Slot Peringkat MVP #{slotNo}
                                </p>
                                <p className="text-xs text-[#94A3B8] truncate">
                                  Menunggu pendaftaran pemain tambahan
                                </p>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono-tabular text-[#94A3B8] shrink-0">
                              —
                            </span>
                          </div>
                        );
                      })}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    <span>
                      Menampilkan{' '}
                      <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                        {mvpStartIndex + 1}–
                        {mvpStartIndex + pagedGamePlayers.length}
                      </strong>{' '}
                      dari{' '}
                      <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                        {sortedGamePlayers.length}
                      </strong>{' '}
                      pemain
                    </span>

                    {mvpPageSize !== 'all' && totalMvpPages > 1 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safeMvpPage <= 1}
                          onClick={() =>
                            setMvpPage((p) => Math.max(1, p - 1))
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] font-semibold text-[#12161F] dark:text-[#F1F5F9] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          Sebelumnya
                        </button>
                        <span className="px-2.5 font-mono-tabular font-bold text-[#12161F] dark:text-[#F1F5F9]">
                          {safeMvpPage} / {totalMvpPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeMvpPage >= totalMvpPages}
                          onClick={() =>
                            setMvpPage((p) =>
                              Math.min(totalMvpPages, p + 1),
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] font-semibold text-[#12161F] dark:text-[#F1F5F9] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                        >
                          Berikutnya
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}

      <TeamRegistrationModal
        key={`${selectedGame}-${targetSeason?.id ?? 'auto'}`}
        open={regModalOpen}
        seasonId={targetSeason?.id ?? ''}
        game={selectedGame}
        actorRoleLabel={actorRoleLabel}
        onClose={() => setRegModalOpen(false)}
        onPreviewDoc={(fileId) => setPreviewFileId(fileId)}
      />

      {targetSeason && (
        <PosterStudioModal
          open={posterModalOpen}
          game={selectedGame}
          season={targetSeason}
          siteSettings={siteSettings}
          standings={selectedGameStandings}
          players={players}
          mlMatches={mlMatches}
          onClose={() => setPosterModalOpen(false)}
        />
      )}

      <FilePreviewModal
        fileId={previewFileId}
        onClose={() => setPreviewFileId(null)}
      />
    </main>
  );
}

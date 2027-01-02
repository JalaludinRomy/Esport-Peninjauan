import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  Check,
  ChevronDown,
  Crosshair,
  FileText,
  Image as ImageIcon,
  Megaphone,
  Pin,
  Plus,
  Share2,
  ShieldAlert,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import type { GameSlug, PostCategory, Season } from '../types/database.ts';
import { GAME_META, GAME_THEME } from '../lib/assets.ts';
import { parseTimestampMillis } from '../lib/date.ts';
import { sanitizeRealMediaUrl } from '../lib/initials.ts';
import { aggregateStandings, rankMlMvpPlayers, rankMvpPlayers } from '../lib/scoring.ts';
import { fetchCachedImageUrl } from '../lib/storage.ts';
import { useToast } from '../lib/toast.tsx';
import {
  useActivityFeedRealtime,
  useMatchResultsRealtime,
  useMlBracketsRealtime,
  usePlayersRealtime,
  usePostsRealtime,
  useSiteSettingsRealtime,
  useTeamsRealtime,
} from '../lib/tournamentHooks.ts';
import type { PublicFocusSection } from '../components/layout/NavbarPill.tsx';
import { RightActivitySidebar } from '../components/layout/RightActivitySidebar.tsx';
import { FilePreviewModal } from '../components/shared/FilePreviewModal.tsx';
import { GameLogo } from '../components/shared/GameLogo.tsx';
import { PlayerAvatar } from '../components/shared/PlayerAvatar.tsx';
import { TeamAvatar } from '../components/shared/TeamAvatar.tsx';
import { PublicInfoTicker } from '../components/public/PublicInfoTicker.tsx';
import { PublicHeroCard, type NextMatchSummary } from '../components/public/PublicHeroCard.tsx';
import { MiniStandingsCard } from '../components/public/MiniStandingsCard.tsx';
import { MvpHighlightCard } from '../components/public/MvpHighlightCard.tsx';
import { PointsDistributionChartCard } from '../components/public/PointsDistributionChartCard.tsx';
import { PublicTeamPlayerDirectory } from '../components/public/PublicTeamPlayerDirectory.tsx';
import { LeaderboardTable } from '../components/tournament/LeaderboardTable.tsx';
import { MlBracketView } from '../components/tournament/MlBracketView.tsx';
import { MlMvpTable } from '../components/tournament/MlMvpTable.tsx';
import { PosterStudioModal } from '../components/tournament/PosterStudioModal.tsx';

interface PublicHomeProps {
  seasons: Season[];
  seasonsLoadError?: string | null;
  activeGame: GameSlug;
  publicFocus?: PublicFocusSection;
  isAuthorized: boolean;
  onSelectGame: (game: GameSlug) => void;
  onSelectPublicFocus?: (focus: PublicFocusSection, targetGame?: GameSlug) => void;
  onOpenInputAction: () => void;
}

const POST_CATEGORY_STYLE: Record<PostCategory, { label: string; badge: string }> = {
  PENGUMUMAN: {
    label: 'Pengumuman',
    badge: 'bg-[#8652F0]/12 dark:bg-[#8652F0]/25 text-[#6B35D9] dark:text-[#DDD6FE]',
  },
  JADWAL: {
    label: 'Jadwal Match',
    badge: 'bg-[#20D8CF]/15 dark:bg-[#20D8CF]/20 text-[#0B8780] dark:text-[#5EEAD4]',
  },
  HASIL: {
    label: 'Rekap Hasil',
    badge: 'bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008758] dark:text-[#6EE7B7]',
  },
  ATURAN: {
    label: 'Regulasi',
    badge: 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#12161F] dark:text-[#E2E8F0]',
  },
};

function PostCoverImage({
  title,
  coverImageUrl,
  coverFileId,
}: {
  title: string;
  coverImageUrl?: string | null;
  coverFileId?: string | null;
}) {
  const realCoverUrl = sanitizeRealMediaUrl(coverImageUrl);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(realCoverUrl);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (realCoverUrl) {
      setResolvedUrl(realCoverUrl);
      return;
    }
    if (!coverFileId) {
      setResolvedUrl(null);
      return;
    }
    let active = true;
    fetchCachedImageUrl(coverFileId)
      .then((url) => {
        if (active) setResolvedUrl(url);
      })
      .catch(() => {
        if (active) setResolvedUrl(null);
      });
    return () => {
      active = false;
    };
  }, [realCoverUrl, coverFileId]);

  if (!resolvedUrl || imgError) return null;

  return (
    <div className="rounded-2xl overflow-hidden aspect-[16/9] bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B]">
      <img
        src={resolvedUrl}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function PublicHome({
  seasons,
  seasonsLoadError,
  activeGame,
  publicFocus = 'beranda',
  isAuthorized,
  onSelectGame,
  onSelectPublicFocus,
  onOpenInputAction,
}: PublicHomeProps) {
  const toast = useToast();
  const { data: siteSettings } = useSiteSettingsRealtime();

  const gameSeasons = useMemo(
    () => seasons.filter((s) => (s.game ?? 'pubgm') === activeGame),
    [seasons, activeGame],
  );
  const activeSeason = useMemo(
    () => gameSeasons.find((s) => s.status === 'ACTIVE') ?? gameSeasons[0] ?? null,
    [gameSeasons],
  );
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
  const [selectedMatchNumber, setSelectedMatchNumber] = useState<number | null>(null);
  const [selectedMlStage, setSelectedMlStage] = useState<string | null>(null);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const currentSeason = useMemo(() => {
    if (selectedSeasonId) {
      return gameSeasons.find((s) => s.id === selectedSeasonId) ?? activeSeason;
    }
    return activeSeason;
  }, [gameSeasons, selectedSeasonId, activeSeason]);

  const seasonId = currentSeason?.id ?? null;

  const pubgmTickerSeason = useMemo(() => {
    const list = seasons.filter((s) => (s.game ?? 'pubgm') === 'pubgm');
    return list.find((s) => s.status === 'ACTIVE') ?? list[0] ?? null;
  }, [seasons]);
  const mlTickerSeason = useMemo(() => {
    const list = seasons.filter((s) => (s.game ?? 'pubgm') === 'ml');
    return list.find((s) => s.status === 'ACTIVE') ?? list[0] ?? null;
  }, [seasons]);
  const ffTickerSeason = useMemo(() => {
    const list = seasons.filter((s) => (s.game ?? 'pubgm') === 'ff');
    return list.find((s) => s.status === 'ACTIVE') ?? list[0] ?? null;
  }, [seasons]);

  const { data: teams = [] } = useTeamsRealtime(seasonId, activeGame);
  const { data: players = [] } = usePlayersRealtime(seasonId, activeGame);
  const { data: posts = [] } = usePostsRealtime(seasonId);
  const { data: pubgmResults = [] } = useMatchResultsRealtime(
    activeGame === 'pubgm' ? seasonId : null,
    'pubgm',
  );
  const { data: ffResults = [] } = useMatchResultsRealtime(
    activeGame === 'ff' ? seasonId : null,
    'ff',
  );
  const { data: mlMatches = [] } = useMlBracketsRealtime(
    activeGame === 'ml' ? seasonId : null,
  );
  const { data: feedItems = [] } = useActivityFeedRealtime(seasonId);

  const tickerEnabled = !isAuthorized;
  const { data: tickerPubgmTeams = [] } = useTeamsRealtime(
    pubgmTickerSeason?.id ?? null,
    'pubgm',
    tickerEnabled,
  );
  const { data: tickerPubgmResults = [] } = useMatchResultsRealtime(
    pubgmTickerSeason?.id ?? null,
    'pubgm',
    tickerEnabled,
  );
  const { data: tickerPubgmPlayers = [] } = usePlayersRealtime(
    pubgmTickerSeason?.id ?? null,
    'pubgm',
    tickerEnabled,
  );
  const { data: tickerFfTeams = [] } = useTeamsRealtime(
    ffTickerSeason?.id ?? null,
    'ff',
    tickerEnabled,
  );
  const { data: tickerFfResults = [] } = useMatchResultsRealtime(
    ffTickerSeason?.id ?? null,
    'ff',
    tickerEnabled,
  );
  const { data: tickerFfPlayers = [] } = usePlayersRealtime(
    ffTickerSeason?.id ?? null,
    'ff',
    tickerEnabled,
  );
  const { data: tickerMlMatches = [] } = useMlBracketsRealtime(
    mlTickerSeason?.id ?? null,
    tickerEnabled,
  );
  const { data: tickerPubgmPosts = [] } = usePostsRealtime(
    pubgmTickerSeason?.id ?? null,
    tickerEnabled,
  );
  const { data: tickerMlPosts = [] } = usePostsRealtime(
    mlTickerSeason?.id ?? null,
    tickerEnabled,
  );
  const { data: tickerFfPosts = [] } = usePostsRealtime(
    ffTickerSeason?.id ?? null,
    tickerEnabled,
  );

  const gameMeta = GAME_META[activeGame];
  const gameTheme = GAME_THEME[activeGame];
  const brResults = activeGame === 'pubgm' ? pubgmResults : ffResults;

  const standings = useMemo(() => {
    if (activeGame === 'ml') return [];
    return aggregateStandings(teams, brResults);
  }, [activeGame, teams, brResults]);

  const topMvpPlayers = useMemo(
    () => rankMvpPlayers(players, standings),
    [players, standings],
  );

  const mlMvpRows = useMemo(
    () => rankMlMvpPlayers(players, mlMatches, teams),
    [players, mlMatches, teams],
  );

  const mlLiveOrDoneWinner = useMemo(() => {
    const finalDone = mlMatches.find(
      (m) => m.stage === 'FINAL' && m.status === 'DONE' && m.winnerName,
    );
    if (finalDone) return finalDone;
    return mlMatches.find((m) => m.mvpPlayerName) ?? mlMatches[0] ?? null;
  }, [mlMatches]);

  const marqueeItems = useMemo(() => {
    if (isAuthorized) return [];
    const items: Array<{
      id: string;
      tag: string;
      tagStyle: string;
      text: string;
    }> = [];

    const pubgmStandings = aggregateStandings(tickerPubgmTeams, tickerPubgmResults);
    if (pubgmStandings[0]) {
      items.push({
        id: 'marquee-pubgm-1',
        tag: 'PUBGM #1',
        tagStyle: 'bg-[#181A1F] text-[#F2A900]',
        text: `Klasemen 1 Sementara: ${pubgmStandings[0].teamName} (${pubgmStandings[0].totalPoints} Poin · ${pubgmStandings[0].winsCount} WWCD)`,
      });
    }
    const pubgmMvp = rankMvpPlayers(tickerPubgmPlayers, pubgmStandings)[0];
    if (pubgmMvp && pubgmMvp.totalKills > 0) {
      items.push({
        id: 'marquee-pubgm-mvp',
        tag: 'MVP PUBGM',
        tagStyle: 'bg-[#FEF3C7] text-[#92400E]',
        text: `MVP Sementara: ${pubgmMvp.nickname} (${pubgmMvp.teamName}) — ${pubgmMvp.totalKills} Kills`,
      });
    }

    const ffStandings = aggregateStandings(tickerFfTeams, tickerFfResults);
    if (ffStandings[0]) {
      items.push({
        id: 'marquee-ff-1',
        tag: 'FF #1',
        tagStyle: 'bg-[#EA580C] text-white',
        text: `Klasemen 1 Sementara: ${ffStandings[0].teamName} (${ffStandings[0].totalPoints} Poin · ${ffStandings[0].winsCount} Booyah)`,
      });
    }
    const ffMvp = rankMvpPlayers(tickerFfPlayers, ffStandings)[0];
    if (ffMvp && ffMvp.totalKills > 0) {
      items.push({
        id: 'marquee-ff-mvp',
        tag: 'MVP FF',
        tagStyle: 'bg-[#FFEDD5] text-[#9A3412]',
        text: `MVP Sementara: ${ffMvp.nickname} (${ffMvp.teamName}) — ${ffMvp.totalKills} Kills`,
      });
    }

    const interestingMl = tickerMlMatches.filter(
      (m) => m.status !== 'WAITING' || Boolean(m.winnerName),
    );
    interestingMl.slice(0, 4).forEach((m) => {
      const adv = m.winnerName
        ? m.stage === 'FINAL'
          ? `Juara: ${m.winnerName}`
          : `Lolos Babak Berikutnya: ${m.winnerName}`
        : m.status === 'LIVE'
          ? 'Berlangsung'
          : 'Terjadwal';
      items.push({
        id: `marquee-ml-${m.id}`,
        tag: `MLBB ${m.stage}`,
        tagStyle: 'bg-[#1D4ED8] text-white',
        text: `${m.teamAName} (${m.scoreA}) vs (${m.scoreB}) ${m.teamBName} · ${adv}`,
      });
    });

    [pubgmTickerSeason, mlTickerSeason, ffTickerSeason].forEach((s) => {
      if (!s) return;
      const g = GAME_META[(s.game ?? 'pubgm') as GameSlug].shortName;
      items.push({
        id: `marquee-season-${s.id}`,
        tag: `${g} S${s.seasonNumber}`,
        tagStyle: 'bg-[#00B878] text-white',
        text: `${s.name} · Hadiah ${s.prizePool} · Periode ${s.startDate} s/d ${s.endDate}`,
      });
    });

    const uniquePostsMap = new Map<string, (typeof posts)[number]>();
    [...tickerPubgmPosts, ...tickerMlPosts, ...tickerFfPosts].forEach((p) => {
      uniquePostsMap.set(p.id, p);
    });
    const combinedPosts = Array.from(uniquePostsMap.values()).sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return parseTimestampMillis(b.createdAt) - parseTimestampMillis(a.createdAt);
    });
    combinedPosts.slice(0, 4).forEach((p) => {
      items.push({
        id: `marquee-post-${p.id}`,
        tag: POST_CATEGORY_STYLE[p.category].label.toUpperCase(),
        tagStyle: 'bg-[#8652F0] text-white',
        text: `${p.title} — ${p.content.replace(/\s+/g, ' ').slice(0, 90)}`,
      });
    });

    return items;
  }, [
    isAuthorized,
    tickerPubgmTeams,
    tickerPubgmResults,
    tickerPubgmPlayers,
    tickerFfTeams,
    tickerFfResults,
    tickerFfPlayers,
    tickerMlMatches,
    pubgmTickerSeason,
    mlTickerSeason,
    ffTickerSeason,
    tickerPubgmPosts,
    tickerMlPosts,
    tickerFfPosts,
  ]);

  const handleSharePage = async () => {
    const shareTitle = currentSeason
      ? `${currentSeason.name} — Esport Peninjauan`
      : 'Esport Peninjauan — Klasemen Turnamen Live';
    const shareText = currentSeason
      ? `Pantau klasemen real-time, bracket, dan MVP ${currentSeason.name} (${gameMeta.name}) di Esport Peninjauan.`
      : 'Platform klasemen turnamen Esports PUBG Mobile, Mobile Legends, dan Free Fire.';
    const shareUrl = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      toast.success('Tautan Disalin', 'Tautan halaman klasemen siap dibagikan.');
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setShareCopied(false);
      toast.error('Gagal Menyalin Tautan');
    }
  };

  const scrollToStandings = () => {
    document.getElementById('public-standings-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  const filteredFeed = useMemo(
    () =>
      feedItems.filter(
        (item) => item.game === activeGame || item.game === 'all',
      ),
    [feedItems, activeGame],
  );

  const visiblePosts = useMemo(() => {
    return [...posts].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const aMatch = a.game === activeGame || a.game === 'all';
      const bMatch = b.game === activeGame || b.game === 'all';
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
      const ta = parseTimestampMillis(a.createdAt);
      const tb = parseTimestampMillis(b.createdAt);
      return tb - ta;
    });
  }, [posts, activeGame]);

  const leaderName =
    activeGame === 'ml'
      ? mlLiveOrDoneWinner?.winnerName ?? mlLiveOrDoneWinner?.teamAName ?? 'Belum Ada'
      : standings[0]?.teamName ?? 'Belum Ada';

  const leaderPointsLabel =
    activeGame === 'ml'
      ? mlLiveOrDoneWinner?.winnerName
        ? 'Juara Bracket'
        : `${mlMatches.filter((m) => m.status === 'LIVE').length} Match Live`
      : standings[0]
        ? `${standings[0].totalPoints} Poin · ${standings[0].winsCount} ${gameMeta.winLabel}`
        : 'Menunggu Skor';

  const maxSlots = currentSeason?.maxTeamsPerGame ?? 16;
  const slotFillPct = Math.min(100, Math.round((teams.length / Math.max(1, maxSlots)) * 100));
  const matchCount = activeGame === 'ml' ? mlMatches.length : brResults.length;
  const activeSeasonsCount = seasons.filter((s) => s.status === 'ACTIVE').length;

  useEffect(() => {
    setSelectedMatchNumber(null);
    setSelectedMlStage(null);
  }, [activeGame, seasonId]);

  const availableMatchNumbers = useMemo(() => {
    if (activeGame === 'ml') return [] as number[];
    const set = new Set<number>();
    for (const r of brResults) {
      if (Number.isFinite(r.matchNumber) && r.matchNumber > 0) {
        set.add(r.matchNumber);
      }
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [activeGame, brResults]);

  const availableMlStages = useMemo(() => {
    if (activeGame !== 'ml') return [] as string[];
    const order = ['GROUP', 'QUARTERFINAL', 'SEMIFINAL', 'THIRD_PLACE', 'FINAL'];
    const present = new Set(mlMatches.map((m) => m.stage));
    return order.filter((s) => present.has(s as (typeof mlMatches)[number]['stage']));
  }, [activeGame, mlMatches]);

  const isolatedBrMatchRows = useMemo(() => {
    if (activeGame === 'ml' || selectedMatchNumber === null) return [];
    return brResults
      .filter((r) => r.matchNumber === selectedMatchNumber)
      .sort((a, b) => a.placement - b.placement);
  }, [activeGame, brResults, selectedMatchNumber]);

  const teamById = useMemo(() => {
    const map = new Map<string, (typeof teams)[number]>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const latestArchivedSeason = useMemo(() => {
    const archived = gameSeasons.filter(
      (s) => s.status === 'ARCHIVED' && s.id !== currentSeason?.id,
    );
    return archived[0] ?? null;
  }, [gameSeasons, currentSeason?.id]);

  const nextMatchSummary: NextMatchSummary = useMemo(() => {
    if (activeGame === 'ml') {
      const live = mlMatches.find((m) => m.status === 'LIVE');
      if (live) {
        return {
          label: `${live.teamAName} vs ${live.teamBName}`,
          detail: live.stage,
          scheduleLabel: live.scheduleTime || 'Sedang berlangsung',
          isLive: true,
        };
      }
      const upcoming = mlMatches.find((m) => m.status === 'WAITING');
      if (upcoming) {
        return {
          label: `${upcoming.teamAName} vs ${upcoming.teamBName}`,
          detail: upcoming.stage,
          scheduleLabel: upcoming.scheduleTime || 'Menunggu kickoff panitia',
        };
      }
      return {
        label: 'Belum ada bracket terjadwal',
        detail: 'Land of Dawn',
        scheduleLabel: 'Menunggu rilis panitia',
      };
    }

    const nextNum =
      availableMatchNumbers.length > 0
        ? availableMatchNumbers[availableMatchNumbers.length - 1] + 1
        : 1;
    const defaultMap = gameMeta.maps[(nextNum - 1) % gameMeta.maps.length] ?? gameMeta.maps[0];
    const schedulePost = visiblePosts.find(
      (p) =>
        p.category === 'JADWAL' &&
        (p.game === activeGame || p.game === 'all'),
    );
    return {
      label: `Match #${nextNum} · ${gameMeta.shortName}`,
      detail: defaultMap,
      scheduleLabel: schedulePost
        ? schedulePost.title.slice(0, 32)
        : 'Menunggu jadwal kickoff',
    };
  }, [activeGame, mlMatches, availableMatchNumbers, gameMeta, visiblePosts]);

  const seasonsWithSk = useMemo(
    () => seasons.filter((s) => Boolean(s.skFileId)),
    [seasons],
  );

  return (
    <main className="w-full max-w-[1380px] mx-auto px-4 sm:px-6 pb-8 pt-5 space-y-5">
      {/* PUBLIC-ONLY LIVE INFO TICKER (1-2 item per frame, edge gradient fade, anti-terpotong) */}
      {!isAuthorized && marqueeItems.length > 0 && (
        <PublicInfoTicker items={marqueeItems} />
      )}

      {/* Top Header Greeting + Season Dropdown Pill (Matching Master Design) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] flex-wrap">
            {publicFocus !== 'beranda' && onSelectPublicFocus && (
              <button
                type="button"
                onClick={() => onSelectPublicFocus('beranda')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#8652F0] dark:text-[#20D8CF] hover:underline cursor-pointer mr-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Beranda
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 font-bold text-[#12161F] dark:text-[#F1F5F9]">
              <GameLogo game={activeGame} size="xs" className="rounded" />
              {gameMeta.name}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {currentSeason?.status === 'ARCHIVED' ? 'Arsip Season' : 'Portal Resmi Turnamen'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-[#12161F] dark:text-[#F1F5F9] text-balance">
            {publicFocus === 'klasemen'
              ? `Klasemen Resmi — ${gameMeta.name}`
              : publicFocus === 'bracket'
                ? 'Bracket Turnamen Mobile Legends'
                : publicFocus === 'tim'
                  ? `Daftar Tim & Nama Pemain — ${gameMeta.name}`
                  : publicFocus === 'mvp'
                    ? `Statistik & MVP — ${gameMeta.name}`
                    : publicFocus === 'pengumuman'
                      ? 'Pengumuman & Informasi Resmi'
                      : publicFocus === 'jadwal'
                        ? `Jadwal & Info Turnamen — ${gameMeta.name}`
                        : publicFocus === 'dokumen'
                          ? 'Dokumen & SK Kepanitiaan Resmi'
                          : `Selamat Datang di ${siteSettings?.siteName ?? 'Esport Peninjauan'} `}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8]">
            {currentSeason
              ? `${currentSeason.name} · Pantau klasemen, bracket, dan statistik MVP secara real-time.`
              : 'Selamat datang di Portal Resmi Esport Peninjauan — pantau klasemen, bracket, dan MVP secara real-time.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Mobile Game Switcher */}
          <div className="flex md:hidden items-center gap-1 p-1 bg-white dark:bg-[#121826] rounded-full border border-[#E6EAF2] dark:border-[#1F273B]">
            {(['pubgm', 'ml', 'ff'] as GameSlug[]).map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => onSelectGame(slug)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  activeGame === slug
                    ? GAME_THEME[slug].activePill
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                <GameLogo game={slug} size="xs" className="rounded" />
                <span>{GAME_META[slug].shortName}</span>
              </button>
            ))}
          </div>

          {/* Season Dropdown Pill */}
          {gameSeasons.length > 0 && (
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#A78BFA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Pilih Season"
                value={currentSeason?.id ?? ''}
                onChange={(e) => setSelectedSeasonId(e.target.value)}
                className="appearance-none pl-9 pr-9 py-2.5 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] hover:border-[#8652F0]/50 text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer shadow-xs"
              >
                {gameSeasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · S{s.seasonNumber} ({s.status === 'ACTIVE' ? 'Aktif' : 'Arsip'})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          {isAuthorized && currentSeason && (
            <button
              type="button"
              onClick={() => setPosterModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white dark:bg-[#121826] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#8652F0]" />
              <span>Buat Poster</span>
            </button>
          )}

          {currentSeason?.skFileId && (
            <button
              type="button"
              onClick={() => setPreviewFileId(currentSeason.skFileId!)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white dark:bg-[#121826] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <FileText className="w-3.5 h-3.5 text-[#00B878]" />
              <span>SK Panitia</span>
            </button>
          )}

          {!isAuthorized && (
            <button
              type="button"
              onClick={() => void handleSharePage()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white dark:bg-[#121826] hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              {shareCopied ? (
                <Check className="w-3.5 h-3.5 text-[#00B878]" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-[#20D8CF]" />
              )}
              <span>{shareCopied ? 'Tautan Disalin' : 'Bagikan'}</span>
            </button>
          )}

          {isAuthorized && (
            <button
              type="button"
              onClick={onOpenInputAction}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full ep-btn-gradient text-white text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5 text-[#50F020]" />
              <span>Dasbor Panitia</span>
            </button>
          )}
        </div>
      </div>

      {/* Notice Banner when no Season has been activated yet for selected game */}
      {gameSeasons.length === 0 && (
        <div className="bg-white dark:bg-[#121826] rounded-2xl px-5 py-3.5 border border-[#E6EAF2] dark:border-[#1F273B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#8652F0]/12 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                {seasonsLoadError
                  ? 'Database Turnamen Sedang Disiapkan'
                  : `Belum Ada Season Aktif untuk ${gameMeta.name}`}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                {seasonsLoadError
                  ? 'Koneksi database sedang menunggu konfigurasi tabel SQL di Supabase.'
                  : `Struktur klasemen & tabel ${gameMeta.shortName} tetap ditampilkan dalam status menunggu data.`}
              </p>
            </div>
          </div>
          {isAuthorized && (
            <button
              type="button"
              onClick={onOpenInputAction}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full ep-btn-gradient text-white text-xs font-bold shrink-0 cursor-pointer w-fit"
            >
              Buka Panel Admin / Panitia
            </button>
          )}
        </div>
      )}

      {/* FOCUSED SECTION VIEWS WHEN SELECTED FROM SIDEBAR */}
      {publicFocus === 'klasemen' && (
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              {(['pubgm', 'ff'] as ('pubgm' | 'ff')[]).map((slug) => (
                <button
                  key={slug}
                  type="button"
                  onClick={() => onSelectGame(slug)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
                    activeGame === slug
                      ? GAME_THEME[slug].activePill
                      : 'bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  <GameLogo game={slug} size="xs" className="rounded" />
                  <span>{GAME_META[slug].name}</span>
                </button>
              ))}
            </div>
          </div>
          <LeaderboardTable
            game={activeGame === 'ff' ? 'ff' : 'pubgm'}
            standings={standings}
            players={players}
            winLabel={gameMeta.winLabel}
          />
        </section>
      )}

      {publicFocus === 'bracket' && (
        <section className="space-y-5">
          <MlBracketView matches={mlMatches} teams={teams} />
          <MlMvpTable matches={mlMatches} players={players} teams={teams} />
        </section>
      )}

      {publicFocus === 'tim' && (
        <PublicTeamPlayerDirectory
          game={activeGame}
          seasonName={currentSeason?.name ?? `${gameMeta.name} — Season Terbaru`}
          teams={teams}
          players={players}
        />
      )}

      {publicFocus === 'mvp' && activeGame === 'ml' && (
        <section className="space-y-5">
          <MlMvpTable matches={mlMatches} players={players} teams={teams} />
        </section>
      )}

      {publicFocus === 'mvp' && activeGame !== 'ml' && (
        <section className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <GameLogo game={activeGame} size="lg" />
              <div className="min-w-0">
                <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                  Statistik MVP &amp; Roster — {gameMeta.name}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Peringkat eliminasi dan statistik pemain real-time ({players.length} pemain)
                </p>
              </div>
            </div>
            <Award className="w-5 h-5 text-[#8652F0] shrink-0" />
          </div>

          {topMvpPlayers.length === 0 ? (
            <div className="py-12 px-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336]/60 border border-dashed border-[#CBD5E1] dark:border-[#2C354A] text-center space-y-2">
              <Award className="w-6 h-6 text-[#8652F0]/60 mx-auto" />
              <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Belum Ada Data Pemain {gameMeta.shortName}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Statistik eliminasi dan peringkat MVP akan tampil setelah tim didaftarkan dan skor pertandingan dicatat.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {topMvpPlayers.map((player, idx) => (
                <div
                  key={player.id}
                  className="p-4 rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA]/80 dark:bg-[#1B2336]/80 flex items-center gap-3.5"
                >
                  <span
                    className={`w-8 h-8 rounded-xl font-mono-tabular text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      idx === 0
                        ? 'bg-[#00B878] text-white'
                        : idx < 3
                          ? 'bg-[#8652F0]/15 text-[#8652F0] dark:text-[#C4B5FD]'
                          : 'bg-white dark:bg-[#121826] text-[#64748B]'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <PlayerAvatar
                    nickname={player.nickname}
                    photoUrl={player.photoUrl}
                    photoFileId={player.photoFileId}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                      {player.nickname}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                      {player.teamName} · {player.roleInTeam}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] font-mono-tabular text-xs font-bold text-[#00B878] shrink-0">
                    <Crosshair className="w-3 h-3" />
                    {player.totalKills}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {publicFocus === 'pengumuman' && (
        <section className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Pengumuman &amp; Informasi Turnamen Resmi ({visiblePosts.length})
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Jadwal room, regulasi pertandingan, dan kabar resmi panitia
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#8652F0]/12 text-[#8652F0] flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
          </div>

          {visiblePosts.length === 0 ? (
            <div className="min-h-[220px] flex flex-col items-center justify-center text-center text-xs text-[#64748B] dark:text-[#94A3B8] bg-[#F4F5FA] dark:bg-[#1B2336]/60 rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#2C354A] p-6 gap-2">
              <Megaphone className="w-5 h-5 text-[#8652F0]/60" />
              <p className="font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Belum Ada Pengumuman Resmi
              </p>
              <p className="text-[11px] max-w-xs">
                Informasi jadwal, regulasi match, dan rekap hasil untuk Season ini akan ditampilkan di sini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {visiblePosts.map((post) => {
                const catStyle = POST_CATEGORY_STYLE[post.category];
                return (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA]/70 dark:bg-[#1B2336]/75 p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-3 min-w-0">
                      <PostCoverImage
                        title={post.title}
                        coverImageUrl={post.coverImageUrl}
                        coverFileId={post.coverFileId}
                      />
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${catStyle.badge}`}>
                          {catStyle.label}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8652F0] dark:text-[#C4B5FD]">
                          {post.game !== 'all' && <GameLogo game={post.game} size="xs" className="rounded" />}
                          {post.game === 'all' ? 'Semua Divisi' : GAME_META[post.game].shortName}
                        </span>
                        {post.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00B878]/15 text-[#008758] dark:text-[#6EE7B7] text-[10px] font-bold">
                            <Pin className="w-2.5 h-2.5" />
                            Penting
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                        {post.title}
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed whitespace-pre-line">
                        {post.content}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#E6EAF2] dark:border-[#243242] flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      <span className="font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                        {post.authorName}
                      </span>
                      <span className="font-mono-tabular">
                        {post.createdAt
                          ? new Date(post.createdAt).toLocaleDateString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : 'Terbaru'}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {publicFocus === 'jadwal' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
            <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Jadwal Pertandingan &amp; Season Aktif
            </h2>
            {seasons.length === 0 ? (
              <div className="py-10 px-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336]/60 border border-dashed border-[#CBD5E1] dark:border-[#2C354A] text-center text-xs text-[#64748B]">
                Belum ada season turnamen terjadwal.
              </div>
            ) : (
              <div className="space-y-3">
                {seasons.map((s) => {
                  const g = (s.game ?? 'pubgm') as GameSlug;
                  return (
                    <div
                      key={s.id}
                      className="p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <GameLogo game={g} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                            {s.name}
                          </p>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-mono-tabular">
                            {s.startDate} s/d {s.endDate} · Hadiah {s.prizePool}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 w-fit ${
                          s.status === 'ACTIVE'
                            ? 'bg-[#00B878]/15 text-[#008A5B] dark:text-[#34D399]'
                            : 'bg-[#E2E8F0] dark:bg-[#243242] text-[#475569] dark:text-[#CBD5E1]'
                        }`}
                      >
                        {s.status === 'ACTIVE' ? 'Aktif' : 'Arsip'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <div className="lg:col-span-5">
            <RightActivitySidebar
              season={currentSeason}
              feedItems={filteredFeed.length > 0 ? filteredFeed : feedItems}
              posts={visiblePosts}
              totalTeams={teams.length}
              leaderName={leaderName}
              leaderPointsLabel={leaderPointsLabel}
              onPreviewSk={(fileId) => setPreviewFileId(fileId)}
              onViewAllAnnouncements={
                onSelectPublicFocus ? () => onSelectPublicFocus('pengumuman') : undefined
              }
            />
          </div>
        </section>
      )}

      {publicFocus === 'dokumen' && (
        <section className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Dokumen SK Kepanitiaan Resmi
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Surat Keputusan panitia resmi per divisi yang diterbitkan untuk publik
              </p>
            </div>
            <FileText className="w-5 h-5 text-[#00B878]" />
          </div>

          {seasonsWithSk.length === 0 ? (
            <div className="py-12 px-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336]/60 border border-dashed border-[#CBD5E1] dark:border-[#2C354A] text-center space-y-1.5">
              <FileText className="w-6 h-6 text-[#8652F0]/60 mx-auto" />
              <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Belum Ada SK Kepanitiaan Terpublikasi
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Dokumen SK akan muncul di sini setelah diunggah oleh Admin Turnamen.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {seasonsWithSk.map((s) => {
                const g = (s.game ?? 'pubgm') as GameSlug;
                return (
                  <div
                    key={s.id}
                    className="p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <GameLogo game={g} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                          {s.name}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] truncate">
                          {s.skFileName ?? 'SK Kepanitiaan Resmi'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewFileId(s.skFileId!)}
                      className="w-full py-2 px-4 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer"
                    >
                      Lihat Dokumen SK
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* DEFAULT BERANDA: MASTER DESIGN BENTO OVERVIEW + STANDINGS/BRACKET */}
      {publicFocus === 'beranda' && (
        <>
          {/* 4 High-Contrast Pastel-Tinted EP KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="relative overflow-hidden ep-kpi-purple rounded-2xl p-4 sm:p-5 border border-[#7B44EB]/30 dark:border-[#8652F0]/40 shadow-[0_6px_22px_rgba(15,23,42,0.06)] flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#7B44EB] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(123,68,235,0.34)]">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0 relative z-10">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  Turnamen Aktif
                </p>
                <p className="text-xl font-display font-extrabold font-mono-tabular text-[#0F172A] dark:text-white mt-0.5">
                  {activeSeasonsCount || (currentSeason ? 1 : 0)}
                </p>
                <p className="text-[10px] font-bold text-[#007A50] dark:text-[#4ADE80] mt-0.5 truncate">
                  {currentSeason ? `Season ${currentSeason.seasonNumber} (${currentSeason.status === 'ACTIVE' ? 'Aktif' : 'Arsip'})` : 'Siap Dimulai'}
                </p>
              </div>
              <Trophy className="w-14 h-14 text-[#7B44EB]/12 dark:text-[#8652F0]/18 absolute -right-2 -bottom-2 pointer-events-none" />
            </div>

            <div className="relative overflow-hidden ep-kpi-green rounded-2xl p-4 sm:p-5 border border-[#00A86D]/30 dark:border-[#00B878]/40 shadow-[0_6px_22px_rgba(15,23,42,0.06)] flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#00A86D] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(0,168,109,0.32)]">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0 relative z-10">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  Tim Terdaftar
                </p>
                <p className="text-xl font-display font-extrabold font-mono-tabular text-[#0F172A] dark:text-white mt-0.5">
                  {teams.length}
                </p>
                <p className="text-[10px] font-bold text-[#007A50] dark:text-[#4ADE80] mt-0.5 truncate">
                  dari {maxSlots} slot {gameMeta.shortName}
                </p>
              </div>
              <Users className="w-14 h-14 text-[#00A86D]/12 dark:text-[#00B878]/18 absolute -right-2 -bottom-2 pointer-events-none" />
            </div>

            <div className="relative overflow-hidden ep-kpi-cyan rounded-2xl p-4 sm:p-5 border border-[#0EB8B0]/35 dark:border-[#20D8CF]/40 shadow-[0_6px_22px_rgba(15,23,42,0.06)] flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#0EB8B0] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(14,184,176,0.32)]">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="min-w-0 relative z-10">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  Pertandingan
                </p>
                <p className="text-xl font-display font-extrabold font-mono-tabular text-[#0F172A] dark:text-white mt-0.5">
                  {matchCount}
                </p>
                <p className="text-[10px] font-bold text-[#0B7A75] dark:text-[#20D8CF] mt-0.5 truncate">
                  {activeGame === 'ml' ? 'Match Bracket Tercatat' : `${availableMatchNumbers.length} ${gameMeta.unitLabel} Tercatat`}
                </p>
              </div>
              <Calendar className="w-14 h-14 text-[#0EB8B0]/14 dark:text-[#20D8CF]/18 absolute -right-2 -bottom-2 pointer-events-none" />
            </div>

            <div className="relative overflow-hidden ep-kpi-lime rounded-2xl p-4 sm:p-5 border border-[#00A86D]/30 dark:border-[#50F020]/35 shadow-[0_6px_22px_rgba(15,23,42,0.06)] flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#00A86D] to-[#3CD632] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(0,184,120,0.3)]">
                <Wallet className="w-5 h-5" />
              </div>
              <div className="min-w-0 relative z-10">
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                  Total Hadiah
                </p>
                <p className="text-lg sm:text-xl font-display font-extrabold font-mono-tabular text-[#0F172A] dark:text-white truncate mt-0.5">
                  {currentSeason?.prizePool ?? 'Menunggu Season'}
                </p>
                <p className="text-[10px] font-semibold text-[#475569] dark:text-[#CBD5E1] truncate mt-0.5">
                  {gameMeta.shortName} Resmi
                </p>
              </div>
              <Award className="w-14 h-14 text-[#00A86D]/12 dark:text-[#50F020]/16 absolute -right-2 -bottom-2 pointer-events-none" />
            </div>
          </section>

          {/* Bento Row 2: Hero Card (8 cols) + Aktivitas Terbaru (4 cols) — equal height on PC */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <div className="xl:col-span-8 flex flex-col">
              <PublicHeroCard
                game={activeGame}
                season={currentSeason}
                siteSettings={siteSettings}
                teamsCount={teams.length}
                maxSlots={maxSlots}
                slotFillPct={slotFillPct}
                leaderName={leaderName}
                leaderPointsLabel={leaderPointsLabel}
                nextMatch={nextMatchSummary}
                archivedSeason={latestArchivedSeason}
                onScrollToStandings={scrollToStandings}
                onOpenArchiveSeason={(id) => setSelectedSeasonId(id)}
              />
            </div>

            <div className="xl:col-span-4 flex flex-col">
              <RightActivitySidebar
                season={currentSeason}
                feedItems={filteredFeed.length > 0 ? filteredFeed : feedItems}
                posts={visiblePosts}
                totalTeams={teams.length}
                leaderName={leaderName}
                leaderPointsLabel={leaderPointsLabel}
                onPreviewSk={(fileId) => setPreviewFileId(fileId)}
                onViewAllAnnouncements={
                  onSelectPublicFocus ? () => onSelectPublicFocus('pengumuman') : undefined
                }
              />
            </div>
          </section>

          {/* Bento Row 3: Quick Match Filter Bar (strictly separates matches when selected) */}
          <div className="ep-bento-card rounded-2xl px-4 py-2.5 flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] whitespace-nowrap shrink-0 mr-1">
              Filter Match:
            </span>
            {activeGame === 'ml' ? (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedMlStage(null)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                    selectedMlStage === null
                      ? 'bg-gradient-to-r from-[#7B44EB] to-[#00A86D] text-white border-transparent shadow-xs'
                      : 'bg-[#F3F5FC] dark:bg-[#16223A] text-[#334155] dark:text-[#CBD5E1] border-[#8652F0]/22 dark:border-[#20D8CF]/25'
                  }`}
                >
                  Semua
                </button>
                {availableMlStages.map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => setSelectedMlStage(stage)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      selectedMlStage === stage
                        ? 'bg-gradient-to-r from-[#7B44EB] to-[#00A86D] text-white border-transparent shadow-xs'
                        : 'bg-[#F3F5FC] dark:bg-[#16223A] text-[#334155] dark:text-[#CBD5E1] border-[#8652F0]/22 dark:border-[#20D8CF]/25'
                    }`}
                  >
                    {stage}
                  </button>
                ))}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedMatchNumber(null)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                    selectedMatchNumber === null
                      ? 'bg-gradient-to-r from-[#7B44EB] to-[#00A86D] text-white border-transparent shadow-xs'
                      : 'bg-[#F3F5FC] dark:bg-[#16223A] text-[#334155] dark:text-[#CBD5E1] border-[#8652F0]/22 dark:border-[#20D8CF]/25'
                  }`}
                >
                  Semua ({availableMatchNumbers.length})
                </button>
                {availableMatchNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setSelectedMatchNumber(num)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors font-mono-tabular ${
                      selectedMatchNumber === num
                        ? 'bg-gradient-to-r from-[#7B44EB] to-[#00A86D] text-white border-transparent shadow-xs'
                        : 'bg-[#F3F5FC] dark:bg-[#16223A] text-[#334155] dark:text-[#CBD5E1] border-[#8652F0]/22 dark:border-[#20D8CF]/25'
                    }`}
                  >
                    Match #{num}
                  </button>
                ))}
                {availableMatchNumbers.length === 0 && (
                  <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                    Belum ada match tercatat
                  </span>
                )}
              </>
            )}
          </div>

          {/* Bento Row 4: Klasemen Sementara (7 cols) + Grafik Poin Tim (5 cols) — equal height on PC */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <MiniStandingsCard
              game={activeGame}
              standings={standings}
              teams={teams}
              brResults={brResults}
              mlMatches={mlMatches}
              selectedMatchNumber={selectedMatchNumber}
              selectedMlStage={selectedMlStage}
              onViewFull={scrollToStandings}
              className="xl:col-span-7"
            />

            <PointsDistributionChartCard
              game={activeGame}
              standings={standings}
              teams={teams}
              brResults={brResults}
              mlMatches={mlMatches}
              selectedMatchNumber={selectedMatchNumber}
              className="xl:col-span-5"
            />
          </section>

          {/* Bento Row 5: Sorotan MVP (5 cols) + Postingan & Pengumuman Resmi (7 cols) — equal height on PC */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            <MvpHighlightCard
              game={activeGame}
              brMvps={topMvpPlayers}
              mlMvps={mlMvpRows}
              teams={teams}
              onViewAll={
                onSelectPublicFocus
                  ? () => onSelectPublicFocus('mvp', activeGame)
                  : undefined
              }
              className="xl:col-span-5"
            />

            <div
              id="public-posts-section"
              className="xl:col-span-7 scroll-mt-20 ep-bento-card rounded-3xl p-5 sm:p-6 flex flex-col gap-4 h-full min-w-0"
            >
              <div className="flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                    Postingan &amp; Pengumuman Resmi
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                    Pengumuman jadwal pertandingan, aturan room, dan info terbaru dari Admin
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {onSelectPublicFocus && (
                    <button
                      type="button"
                      onClick={() => onSelectPublicFocus('tim', activeGame)}
                      className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 text-[11px] font-bold text-[#6B35D9] dark:text-[#20D8CF] hover:bg-[#8652F0]/10 cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Tim &amp; Nama</span>
                    </button>
                  )}
                  <div className="w-9 h-9 rounded-xl bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {visiblePosts.length === 0 ? (
                <div className="flex-1 min-h-[210px] flex flex-col items-center justify-center text-center text-xs text-[#64748B] dark:text-[#94A3B8] bg-[#F4F5FA] dark:bg-[#1B2336]/60 rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#2C354A] p-5 gap-1.5">
                  <Megaphone className="w-5 h-5 text-[#8652F0]/60" />
                  <p className="font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    Belum Ada Pengumuman Resmi
                  </p>
                  <p className="text-[11px] max-w-xs">
                    Informasi jadwal, regulasi match, dan rekap hasil untuk Season ini akan ditampilkan di sini.
                  </p>
                </div>
              ) : (
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[300px] overflow-y-auto pr-1">
                  {visiblePosts.map((post) => {
                    const catStyle = POST_CATEGORY_STYLE[post.category];
                    return (
                      <article
                        key={post.id}
                        className="rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA]/70 dark:bg-[#1B2336]/75 p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2.5 min-w-0">
                          <PostCoverImage
                            title={post.title}
                            coverImageUrl={post.coverImageUrl}
                            coverFileId={post.coverFileId}
                          />

                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${catStyle.badge}`}
                            >
                              {catStyle.label}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8652F0] dark:text-[#C4B5FD]">
                              {post.game !== 'all' && (
                                <GameLogo game={post.game} size="xs" className="rounded" />
                              )}
                              {post.game === 'all'
                                ? 'Semua Divisi'
                                : GAME_META[post.game].shortName}
                            </span>
                            {post.pinned && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008758] dark:text-[#6EE7B7] text-[10px] font-bold">
                                <Pin className="w-2.5 h-2.5" />
                                Penting
                              </span>
                            )}
                          </div>

                          <h3
                            title={post.title}
                            className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9] leading-snug line-clamp-2"
                          >
                            {post.title}
                          </h3>

                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed whitespace-pre-line max-h-24 overflow-y-auto pr-1">
                            {post.content}
                          </p>
                        </div>

                        <div className="pt-2.5 border-t border-[#E6EAF2] dark:border-[#243242] flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          <span className="font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate">
                            {post.authorName}
                          </span>
                          <span className="font-mono-tabular shrink-0">
                            {post.createdAt
                              ? new Date(post.createdAt).toLocaleDateString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : 'Terbaru'}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Full-Width Live Standings or Strictly Isolated Per-Match View */}
          <section id="public-standings-section" className="scroll-mt-20 space-y-5">
            {activeGame === 'ml' ? (
              <>
                <MlBracketView
                  matches={
                    selectedMlStage
                      ? mlMatches.filter((m) => m.stage === selectedMlStage)
                      : mlMatches
                  }
                  teams={teams}
                />
                <MlMvpTable matches={mlMatches} players={players} teams={teams} />
              </>
            ) : selectedMatchNumber !== null ? (
              <div className="ep-bento-card rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-display font-bold text-[#0F172A] dark:text-white">
                      Hasil Resmi Match #{selectedMatchNumber}
                      {isolatedBrMatchRows[0]?.mapName
                        ? ` · ${isolatedBrMatchRows[0].mapName}`
                        : ''}{' '}
                      — {isolatedBrMatchRows.length} Tim
                    </h2>
                    <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                      Menampilkan hasil murni satu pertandingan tanpa mencampur match lain.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMatchNumber(null)}
                    className="px-4 py-2 rounded-xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/28 dark:border-[#20D8CF]/30 text-xs font-bold text-[#6B35D9] dark:text-[#20D8CF] hover:bg-[#8652F0]/10 cursor-pointer shrink-0 w-fit"
                  >
                    ← Kembali ke Klasemen Total
                  </button>
                </div>

                <div className="h-[380px] overflow-x-auto overflow-y-auto rounded-2xl border border-[#8652F0]/25 dark:border-[#20D8CF]/28">
                  <table className="w-full min-w-[600px] table-fixed text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/25 dark:border-[#20D8CF]/28">
                      <tr className="text-[11px] font-bold text-[#334155] dark:text-[#E2E8F0]">
                        <th className="w-20 py-3 pl-4 pr-2">Peringkat</th>
                        <th className="py-3 px-3">Tim</th>
                        <th className="w-24 py-3 px-2 text-right">Posisi</th>
                        <th className="w-24 py-3 px-2 text-right">Kills</th>
                        <th className="w-28 py-3 pl-2 pr-4 text-right">Total Poin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#8652F0]/12 dark:divide-[#20D8CF]/14">
                      {isolatedBrMatchRows.map((row, idx) => {
                        const tMeta = teamById.get(row.teamId);
                        return (
                          <tr
                            key={row.id}
                            className={`transition-colors hover:bg-[#8652F0]/8 dark:hover:bg-[#20D8CF]/10 ${
                              idx % 2 === 1
                                ? 'bg-[#8652F0]/[0.035] dark:bg-[#20D8CF]/[0.04]'
                                : 'bg-white dark:bg-transparent'
                            }`}
                          >
                            <td className="py-3 pl-4 pr-2 font-mono-tabular font-bold">
                              <span
                                className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-[11px] ${
                                  row.placement === 1
                                    ? 'bg-[#00B878] text-white'
                                    : row.placement <= 3
                                      ? 'bg-[#7B44EB]/15 dark:bg-[#8652F0]/28 text-[#6B35D9] dark:text-[#C4B5FD]'
                                      : 'bg-[#EEF1F8] dark:bg-[#1B263F] text-[#475569] dark:text-[#CBD5E1]'
                                }`}
                              >
                                #{row.placement}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <TeamAvatar
                                  name={row.teamName}
                                  shortTag={tMeta?.shortTag}
                                  crestUrl={tMeta?.crestUrl}
                                  size="sm"
                                />
                                <span className="font-bold text-[#0F172A] dark:text-white truncate">
                                  {row.teamName}
                                </span>
                                {row.isWinner && (
                                  <span className="px-2 py-0.5 rounded bg-[#00B878]/15 dark:bg-[#00B878]/25 text-[#007A50] dark:text-[#4ADE80] text-[10px] font-extrabold shrink-0">
                                    {gameMeta.winLabel}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-2 text-right font-mono-tabular text-[#475569] dark:text-[#CBD5E1]">
                              {row.placementPoints}
                            </td>
                            <td className="py-3 px-2 text-right font-mono-tabular font-bold text-[#6B35D9] dark:text-[#C4B5FD]">
                              {row.teamKills}
                            </td>
                            <td className="py-3 pl-2 pr-4 text-right font-mono-tabular font-extrabold text-sm text-[#0F172A] dark:text-white">
                              {row.totalPoints}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <LeaderboardTable
                game={activeGame}
                standings={standings}
                players={players}
                winLabel={gameMeta.winLabel}
              />
            )}
          </section>
        </>
      )}

      {isAuthorized && (
        <PosterStudioModal
          open={posterModalOpen}
          game={activeGame}
          season={currentSeason}
          siteSettings={siteSettings}
          standings={standings}
          players={players}
          teams={teams}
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

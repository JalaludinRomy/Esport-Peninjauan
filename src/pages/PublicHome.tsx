import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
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
  Radio,
  Share2,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import type { GameSlug, PostCategory, Season } from '../types/database.ts';
import { GAME_META, GAME_THEME } from '../lib/assets.ts';
import { parseTimestampMillis } from '../lib/date.ts';
import { sanitizeRealMediaUrl } from '../lib/initials.ts';
import { aggregateStandings, rankMvpPlayers } from '../lib/scoring.ts';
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
import { RightActivitySidebar } from '../components/layout/RightActivitySidebar.tsx';
import { FilePreviewModal } from '../components/shared/FilePreviewModal.tsx';
import { GameLogo } from '../components/shared/GameLogo.tsx';
import { PlayerAvatar } from '../components/shared/PlayerAvatar.tsx';
import { LeaderboardTable } from '../components/tournament/LeaderboardTable.tsx';
import { MlBracketView } from '../components/tournament/MlBracketView.tsx';
import { PosterStudioModal } from '../components/tournament/PosterStudioModal.tsx';

interface PublicHomeProps {
  seasons: Season[];
  seasonsLoadError?: string | null;
  activeGame: GameSlug;
  isAuthorized: boolean;
  onSelectGame: (game: GameSlug) => void;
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
    <div className="rounded-2xl overflow-hidden aspect-[16/9] bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#243242]">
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
  isAuthorized,
  onSelectGame,
  onOpenInputAction,
}: PublicHomeProps) {
  const toast = useToast();
  const { data: siteSettings } = useSiteSettingsRealtime();

  // Separate active seasons per game (PUBGM / ML / FF)
  const gameSeasons = useMemo(
    () => seasons.filter((s) => (s.game ?? 'pubgm') === activeGame),
    [seasons, activeGame],
  );
  const activeSeason = useMemo(
    () => gameSeasons.find((s) => s.status === 'ACTIVE') ?? gameSeasons[0] ?? null,
    [gameSeasons],
  );
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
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

  // Per-game active seasons for the public-only running marquee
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

  // Additional public marquee data subscriptions (only active when !isAuthorized)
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

  const mlLiveOrDoneWinner = useMemo(() => {
    const finalDone = mlMatches.find(
      (m) => m.stage === 'FINAL' && m.status === 'DONE' && m.winnerName,
    );
    if (finalDone) return finalDone;
    return mlMatches.find((m) => m.mvpPlayerName) ?? mlMatches[0] ?? null;
  }, [mlMatches]);

  // Build dynamic running ticker items strictly for public view (!isAuthorized)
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
        // Fallback to clipboard copy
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

  return (
    <main className="w-full max-w-[1380px] mx-auto px-4 sm:px-6 pb-10 pt-5 space-y-6">
      {/* PUBLIC-ONLY LIVE RUNNING TICKER (NEVER SHOWN IN ADMIN/PANITIA SESSION) */}
      {!isAuthorized && marqueeItems.length > 0 && (
        <div
          aria-label="Informasi Live Turnamen"
          className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_4px_16px_rgba(18,22,31,0.04)] flex items-center"
        >
          <div className="z-10 px-3.5 py-2.5 bg-[#16142C] text-[#20D8CF] text-[11px] font-display font-extrabold tracking-wide uppercase inline-flex items-center gap-2 shrink-0">
            <Radio className="w-3.5 h-3.5 text-[#50F020]" />
            <span>Info Terkini</span>
          </div>
          <div className="flex-1 overflow-hidden py-2">
            <div className="animate-ep-marquee flex w-max items-center gap-6 px-4">
              {[...marqueeItems, ...marqueeItems].map((item, idx) => (
                <div
                  key={`${item.id}-${idx}`}
                  className="inline-flex items-center gap-2 shrink-0"
                >
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide ${item.tagStyle}`}
                  >
                    {item.tag}
                  </span>
                  <span className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    {item.text}
                  </span>
                  <span className="text-[#CBD5E1] dark:text-[#2C354A] pl-2" aria-hidden="true">
                    •
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Hero Greeting & Top Action Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[#008A5B] dark:text-[#20D8CF] text-[11px] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-[#50F020]" />
              {currentSeason?.status === 'ARCHIVED' ? 'Arsip Season' : 'Season Aktif'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#12161F] dark:text-[#F1F5F9]">
              <GameLogo game={activeGame} size="xs" className="rounded" />
              {gameMeta.name}
            </span>
            {currentSeason && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {currentSeason.startDate} s/d {currentSeason.endDate}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-[#12161F] dark:text-[#F1F5F9] text-balance">
            {currentSeason ? currentSeason.name : `Esport Peninjauan — ${gameMeta.name}`}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] dark:text-[#94A3B8]">
            Klasemen resmi, jadwal pertandingan, rekap MVP, dan pengumuman turnamen real-time.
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

          {/* Per-Game Archive Season Dropdown */}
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

          {currentSeason && (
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
              <span>{shareCopied ? 'Tautan Disalin' : 'Bagikan Tautan'}</span>
            </button>
          )}

          {isAuthorized && (
            <button
              type="button"
              onClick={onOpenInputAction}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full ep-btn-gradient text-white text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5 text-[#50F020]" />
              <span>Input Data</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Notice Banner when no Season has been activated yet for selected game */}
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

      {/* 4 Bento KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Total Hadiah
            </p>
            <p className="text-base font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] truncate mt-0.5">
              {currentSeason?.prizePool ?? 'Menunggu Season'}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#00B878]/12 dark:bg-[#00B878]/22 text-[#00B878] dark:text-[#34D399] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Tim {gameMeta.shortName}
            </p>
            <p className="text-base font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] truncate mt-0.5">
              {teams.length} / {maxSlots} Slot
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#20D8CF]/15 dark:bg-[#20D8CF]/20 text-[#0B948E] dark:text-[#20D8CF] flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Periode Turnamen
            </p>
            <p className="text-sm font-display font-bold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] truncate mt-0.5">
              {currentSeason
                ? `${currentSeason.startDate} — ${currentSeason.endDate}`
                : 'Belum dijadwalkan'}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex items-center gap-3.5">
          <GameLogo game={activeGame} size="lg" className="rounded-2xl shrink-0" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Format {gameMeta.shortName}
            </p>
            <p className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate mt-0.5">
              {activeGame === 'ml'
                ? 'Eliminasi Bracket (BO3/BO5)'
                : `Klasemen Poin (${gameMeta.winLabel})`}
            </p>
          </div>
        </div>
      </section>

      {/* Main Content Grid + Right Activity Sidebar */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* Featured Active Tournament Card matching EP Season Mockup */}
          <div className="bg-white dark:bg-[#121826] rounded-3xl p-4 sm:p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-5 ep-hero-gradient rounded-2xl p-5 text-white relative overflow-hidden min-h-[168px] flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-bold tracking-wide uppercase backdrop-blur-xs">
                  <GameLogo game={activeGame} size="xs" className="rounded" />
                  <span>{gameMeta.shortName}</span>
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#50F020]/20 text-[#50F020] text-[10px] font-extrabold">
                  {currentSeason ? `Season ${currentSeason.seasonNumber}` : 'EP Arena'}
                </span>
              </div>
              <div className="space-y-1 pt-4">
                <p className="text-lg font-display font-extrabold leading-tight">
                  {gameMeta.name}
                </p>
                <p className="text-xs text-white/80 line-clamp-2">
                  {currentSeason
                    ? `${currentSeason.name} · Kompetisi resmi divisi ${gameMeta.name} Esport Peninjauan.`
                    : `Kompetisi resmi divisi ${gameMeta.name} — Esport Peninjauan.`}
                </p>
              </div>
            </div>

            <div className="md:col-span-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[#008A5B] dark:text-[#34D399] text-[11px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#50F020]" />
                  {currentSeason?.status === 'ARCHIVED' ? 'Arsip Turnamen' : 'Aktif'}
                </span>
                <span className="text-xs font-mono-tabular font-bold text-[#8652F0] dark:text-[#C4B5FD]">
                  {slotFillPct}% Slot Terisi
                </span>
              </div>

              <div>
                <h2 className="text-lg sm:text-xl font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9] truncate">
                  {currentSeason ? currentSeason.name : `${gameMeta.name} — Season Terbaru`}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                  Pemimpin saat ini:{' '}
                  <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                    {leaderName}
                  </strong>{' '}
                  <span className="font-mono-tabular text-[#00B878] font-semibold">
                    ({leaderPointsLabel})
                  </span>
                </p>
              </div>

              {/* EP Progress Bar */}
              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00B878] via-[#20D8CF] to-[#8652F0] transition-all duration-500"
                    style={{ width: `${Math.max(8, slotFillPct)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  <span>{teams.length} Tim Terdaftar</span>
                  <span className="font-mono-tabular">Maks. {maxSlots} Tim</span>
                </div>
              </div>

              <button
                type="button"
                onClick={scrollToStandings}
                className="w-full py-2.5 px-5 rounded-full ep-btn-gradient text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                <span>
                  {activeGame === 'ml'
                    ? 'Lihat Bracket & Hasil Pertandingan'
                    : 'Lihat Klasemen & Statistik Lengkap'}
                </span>
                <ArrowDownRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Sorotan MVP & Foto Player Grid (Always shown at constant height) */}
          <div
            className={`bg-white dark:bg-[#121826] rounded-3xl p-6 border ${gameTheme.borderAccent} shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <GameLogo game={activeGame} size="lg" />
                <div className="min-w-0">
                  <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                    Kandidat MVP &amp; Foto Roster — {gameMeta.name}
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                    {activeGame === 'ml'
                      ? 'Pemain kunci dan MVP pertandingan pada Bracket Mobile Legends'
                      : 'Top pemain berdasarkan akumulasi eliminasi real-time Season ini'}
                  </p>
                </div>
              </div>
              <Award className="w-5 h-5 text-[#8652F0] shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-h-[196px]">
              {topMvpPlayers.length === 0
                ? Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      key={`empty-home-mvp-${idx}`}
                      className="p-4 rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA]/70 dark:bg-[#1B2336]/70 flex items-center gap-3.5 text-[#94A3B8] dark:text-[#64748B]"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#243242] shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-tabular bg-[#E2E8F0] dark:bg-[#243242]">
                            #{idx + 1}
                          </span>
                          <p className="text-sm font-semibold truncate">
                            {idx === 0 ? 'Menunggu data pemain' : 'Slot Kosong'}
                          </p>
                        </div>
                        <p className="text-xs truncate">Tim belum terdaftar</p>
                        <div className="flex items-center justify-between text-[11px] font-medium pt-0.5">
                          <span>Roster</span>
                          {activeGame !== 'ml' && (
                            <span className="inline-flex items-center gap-1 font-mono-tabular font-bold">
                              <Crosshair className="w-3 h-3" />0 Kills
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                : topMvpPlayers.slice(0, 4).map((player, idx) => {
                    const isMlMatchMvp =
                      activeGame === 'ml' &&
                      mlLiveOrDoneWinner?.mvpPlayerName &&
                      player.nickname.toLowerCase() ===
                        mlLiveOrDoneWinner.mvpPlayerName.toLowerCase();
                    const isHighlight = idx === 0 || isMlMatchMvp;
                    return (
                      <div
                        key={player.id}
                        className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
                          isHighlight
                            ? `${gameTheme.borderAccent} bg-[#F4F5FA]/75 dark:bg-[#1B2336]`
                            : 'bg-[#F4F5FA]/60 dark:bg-[#1B2336]/75 border-[#E6EAF2] dark:border-[#1F273B]'
                        }`}
                      >
                        <PlayerAvatar
                          nickname={player.nickname}
                          photoUrl={player.photoUrl}
                          photoFileId={player.photoFileId}
                          size="lg"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-tabular shrink-0 ${
                                isHighlight
                                  ? gameTheme.activePill
                                  : 'bg-[#E2E8F0] dark:bg-[#243242] text-[#475569] dark:text-[#CBD5E1]'
                              }`}
                            >
                              {isMlMatchMvp ? 'MVP' : `#${idx + 1}`}
                            </span>
                            <p
                              title={player.nickname}
                              className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                            >
                              {player.nickname}
                            </p>
                          </div>
                          <p
                            title={player.teamName}
                            className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate"
                          >
                            {player.teamName}
                          </p>
                          <div className="flex items-center justify-between text-[11px] font-medium pt-0.5">
                            <span className="text-[#8652F0] dark:text-[#C4B5FD] truncate">
                              {player.roleInTeam}
                            </span>
                            {activeGame !== 'ml' && (
                              <span className="inline-flex items-center gap-1 font-mono-tabular font-bold text-[#00B878] shrink-0">
                                <Crosshair className="w-3 h-3" />
                                {player.totalKills} Kills
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
            </div>
          </div>

          {/* Postingan & Informasi Resmi Admin */}
          <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                  Postingan &amp; Informasi Turnamen Resmi
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Pengumuman jadwal pertandingan, aturan room, dan berita terbaru dari Admin
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#8652F0]/12 dark:bg-[#8652F0]/22 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                <Megaphone className="w-4 h-4" />
              </div>
            </div>

            {visiblePosts.length === 0 ? (
              <div className="min-h-[180px] flex flex-col items-center justify-center text-center text-xs text-[#64748B] dark:text-[#94A3B8] bg-[#F4F5FA] dark:bg-[#1B2336]/60 rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#2C354A] p-6 gap-2">
                <Megaphone className="w-5 h-5 text-[#8652F0]/60" />
                <p className="font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                  Belum Ada Pengumuman Resmi
                </p>
                <p className="text-[11px] max-w-xs">
                  Informasi jadwal, regulasi match, dan rekap hasil untuk Season ini akan ditampilkan di sini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[680px] overflow-y-auto pr-1">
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

                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed whitespace-pre-line max-h-32 overflow-y-auto pr-1">
                          {post.content}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#E6EAF2] dark:border-[#243242] flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#94A3B8]">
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
        </div>

        {/* Right Activity Sidebar */}
        <div className="xl:col-span-4">
          <RightActivitySidebar
            season={currentSeason}
            feedItems={filteredFeed.length > 0 ? filteredFeed : feedItems}
            totalTeams={teams.length}
            leaderName={leaderName}
            leaderPointsLabel={leaderPointsLabel}
            onPreviewSk={(fileId) => setPreviewFileId(fileId)}
          />
        </div>
      </section>

      {/* Full-Width Live Standings or Interactive Bracket (Always rendered) */}
      <section id="public-standings-section" className="scroll-mt-6">
        {activeGame === 'ml' ? (
          <MlBracketView matches={mlMatches} teams={teams} />
        ) : (
          <LeaderboardTable
            game={activeGame}
            standings={standings}
            players={players}
            winLabel={gameMeta.winLabel}
          />
        )}
      </section>

      <PosterStudioModal
        open={posterModalOpen}
        game={activeGame}
        season={currentSeason}
        siteSettings={siteSettings}
        standings={standings}
        players={players}
        mlMatches={mlMatches}
        onClose={() => setPosterModalOpen(false)}
      />

      <FilePreviewModal
        fileId={previewFileId}
        onClose={() => setPreviewFileId(null)}
      />
    </main>
  );
}

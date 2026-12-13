import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  ChevronDown,
  Crosshair,
  FileText,
  Megaphone,
  Pin,
  Plus,
  Share2,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import type { GameSlug, PostCategory, Season } from '../types/database.ts';
import { GAME_HERO_IMAGES, GAME_META } from '../lib/assets.ts';
import { parseTimestampMillis } from '../lib/date.ts';
import { aggregateStandings } from '../lib/scoring.ts';
import { fetchCachedImageUrl } from '../lib/storage.ts';
import {
  useActivityFeedRealtime,
  useMatchResultsRealtime,
  useMlBracketsRealtime,
  usePlayersRealtime,
  usePostsRealtime,
  useTeamsRealtime,
} from '../lib/tournamentHooks.ts';
import { DotMatrixChart, type DotMatrixPoint } from '../components/charts/DotMatrixChart.tsx';
import { MiniTrendSparkline } from '../components/charts/MiniTrendSparkline.tsx';
import { SemiCircleGauge } from '../components/charts/SemiCircleGauge.tsx';
import { VerticalBarStat } from '../components/charts/VerticalBarStat.tsx';
import { RightActivitySidebar } from '../components/layout/RightActivitySidebar.tsx';
import { FilePreviewModal } from '../components/shared/FilePreviewModal.tsx';
import { PlayerAvatar } from '../components/shared/PlayerAvatar.tsx';
import { LeaderboardTable } from '../components/tournament/LeaderboardTable.tsx';
import { MlBracketView } from '../components/tournament/MlBracketView.tsx';

interface PublicHomeProps {
  seasons: Season[];
  activeGame: GameSlug;
  isAuthorized: boolean;
  onSelectGame: (game: GameSlug) => void;
  onOpenInputAction: () => void;
}

const POST_CATEGORY_STYLE: Record<PostCategory, { label: string; badge: string }> = {
  PENGUMUMAN: { label: 'Pengumuman', badge: 'bg-[#EAF6ED] text-[#2D7A42]' },
  JADWAL: { label: 'Jadwal Match', badge: 'bg-[#E9F1F5] text-[#385E72]' },
  HASIL: { label: 'Rekap Hasil', badge: 'bg-amber-50 text-amber-800' },
  ATURAN: { label: 'Regulasi', badge: 'bg-[#F4F6F5] text-[#1A1D1F]' },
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
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(coverImageUrl ?? null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (coverImageUrl) {
      setResolvedUrl(coverImageUrl);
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
  }, [coverImageUrl, coverFileId]);

  if (!resolvedUrl || imgError) return null;

  return (
    <div className="rounded-2xl overflow-hidden aspect-[16/9] bg-[#F4F6F5] border border-[#E6EBE8]">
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
  activeGame,
  isAuthorized,
  onSelectGame,
  onOpenInputAction,
}: PublicHomeProps) {
  const activeSeason = useMemo(
    () => seasons.find((s) => s.status === 'ACTIVE') ?? seasons[0] ?? null,
    [seasons],
  );
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const currentSeason = useMemo(() => {
    if (selectedSeasonId) {
      return seasons.find((s) => s.id === selectedSeasonId) ?? activeSeason;
    }
    return activeSeason;
  }, [seasons, selectedSeasonId, activeSeason]);

  const seasonId = currentSeason?.id ?? null;

  const { data: teams = [] } = useTeamsRealtime(seasonId, activeGame);
  const { data: allSeasonTeams = [] } = useTeamsRealtime(seasonId);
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

  const gameMeta = GAME_META[activeGame];
  const brResults = activeGame === 'pubgm' ? pubgmResults : ffResults;

  const standings = useMemo(() => {
    if (activeGame === 'ml') return [];
    return aggregateStandings(teams, brResults);
  }, [activeGame, teams, brResults]);

  const topMvpPlayers = useMemo(
    () => [...players].sort((a, b) => b.totalKills - a.totalKills),
    [players],
  );

  const topMvpPlayer = topMvpPlayers[0] ?? null;

  const mlLiveOrDoneWinner = useMemo(() => {
    const finalDone = mlMatches.find(
      (m) => m.stage === 'FINAL' && m.status === 'DONE' && m.winnerName,
    );
    if (finalDone) return finalDone;
    return mlMatches.find((m) => m.mvpPlayerName) ?? mlMatches[0] ?? null;
  }, [mlMatches]);

  const mlMvpPlayerRecord = useMemo(() => {
    if (activeGame !== 'ml') return null;
    const mvpName = mlLiveOrDoneWinner?.mvpPlayerName?.trim().toLowerCase();
    if (mvpName) {
      const matched = players.find(
        (p) => p.nickname.trim().toLowerCase() === mvpName,
      );
      if (matched) return matched;
    }
    return players[0] ?? null;
  }, [activeGame, mlLiveOrDoneWinner, players]);

  const featuredMvp = activeGame === 'ml' ? mlMvpPlayerRecord : topMvpPlayer;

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
        // Fallback to clipboard copy if user cancels or share fails
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setShareCopied(false);
    }
  };

  // Compute DotMatrixChart data
  const dotMatrixData: DotMatrixPoint[] = useMemo(() => {
    if (activeGame === 'ml') {
      const grouped = new Map<number, { done: number; total: number }>();
      for (const m of mlMatches) {
        const entry = grouped.get(m.roundOrder) ?? { done: 0, total: 0 };
        entry.total += 1;
        if (m.status === 'DONE') entry.done += 1;
        grouped.set(m.roundOrder, entry);
      }
      const rows = Array.from(grouped.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([round, v]) => ({
          label: `Babak ${round}`,
          primaryValue: v.done * 4,
          secondaryValue: v.total * 4,
        }));
      return rows.length > 0
        ? rows
        : [
            { label: 'Babak 1', primaryValue: 0, secondaryValue: 0 },
            { label: 'Babak 2', primaryValue: 0, secondaryValue: 0 },
            { label: 'Final', primaryValue: 0, secondaryValue: 0 },
          ];
    }

    const matchMap = new Map<number, { kills: number; placement: number }>();
    for (const r of brResults) {
      const curr = matchMap.get(r.matchNumber) ?? { kills: 0, placement: 0 };
      curr.kills += r.teamKills;
      curr.placement += r.placementPoints;
      matchMap.set(r.matchNumber, curr);
    }

    const sorted = Array.from(matchMap.entries())
      .sort((a, b) => a[0] - b[0])
      .slice(-6)
      .map(([num, val]) => ({
        label: `${gameMeta.unitLabel} ${num}`,
        primaryValue: val.kills,
        secondaryValue: val.placement,
      }));

    return sorted.length > 0
      ? sorted
      : [
          { label: `${gameMeta.unitLabel} 1`, primaryValue: 0, secondaryValue: 0 },
          { label: `${gameMeta.unitLabel} 2`, primaryValue: 0, secondaryValue: 0 },
          { label: `${gameMeta.unitLabel} 3`, primaryValue: 0, secondaryValue: 0 },
        ];
  }, [activeGame, mlMatches, brResults, gameMeta.unitLabel]);

  // Ratio Card math
  const ratioStats = useMemo(() => {
    if (activeGame === 'ml') {
      const done = mlMatches.filter((m) => m.status === 'DONE').length;
      const total = Math.max(1, mlMatches.length);
      const donePct = mlMatches.length === 0 ? 0 : Math.round((done / total) * 100);
      return {
        topPct: donePct,
        topLabel: 'Match Selesai',
        bottomPct: mlMatches.length === 0 ? 0 : 100 - donePct,
        bottomLabel: 'Berlangsung / Antri',
      };
    }

    const totalPlace = brResults.reduce((s, r) => s + r.placementPoints, 0);
    const totalKill = brResults.reduce((s, r) => s + r.teamKills, 0);
    const sum = totalPlace + totalKill;
    if (sum === 0) {
      return {
        topPct: 0,
        topLabel: 'Kill Points',
        bottomPct: 0,
        bottomLabel: 'Placement Points',
      };
    }
    const killPct = Math.round((totalKill / sum) * 100);
    return {
      topPct: killPct,
      topLabel: 'Kill Points',
      bottomPct: 100 - killPct,
      bottomLabel: 'Placement Points',
    };
  }, [activeGame, mlMatches, brResults]);

  // Vertical bar items (top 5 teams)
  const verticalBarItems = useMemo(() => {
    if (activeGame === 'ml') {
      const scoreByTeam = new Map<string, { label: string; value: number }>();
      for (const m of mlMatches) {
        if (m.teamAName && !m.teamAName.startsWith('TBD') && !m.teamAName.startsWith('Pemenang')) {
          const prev = scoreByTeam.get(m.teamAName) ?? {
            label: m.teamAName.slice(0, 6),
            value: 0,
          };
          prev.value += m.scoreA;
          scoreByTeam.set(m.teamAName, prev);
        }
        if (m.teamBName && !m.teamBName.startsWith('TBD') && !m.teamBName.startsWith('Pemenang')) {
          const prev = scoreByTeam.get(m.teamBName) ?? {
            label: m.teamBName.slice(0, 6),
            value: 0,
          };
          prev.value += m.scoreB;
          scoreByTeam.set(m.teamBName, prev);
        }
      }
      return Array.from(scoreByTeam.values())
        .sort((a, b) => b.value - a.value)
        .slice(0, 5);
    }

    return standings.slice(0, 5).map((s) => ({
      label: s.shortTag,
      value: s.totalPoints,
      hint: `${s.teamName}: ${s.totalPoints} Poin`,
    }));
  }, [activeGame, mlMatches, standings]);

  const headlineTotalValue = useMemo(() => {
    if (activeGame === 'ml') {
      return `${mlMatches.length} Series`;
    }
    const totalPts = brResults.reduce((sum, r) => sum + r.totalPoints, 0);
    return `${totalPts} Pts`;
  }, [activeGame, mlMatches, brResults]);

  const sparklinePoints = useMemo(() => {
    if (activeGame === 'ml') {
      return mlMatches.map((m) => Math.max(1, m.scoreA + m.scoreB));
    }
    const byMatch = new Map<number, number>();
    for (const r of brResults) {
      byMatch.set(r.matchNumber, (byMatch.get(r.matchNumber) ?? 0) + r.totalPoints);
    }
    return Array.from(byMatch.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => val);
  }, [activeGame, mlMatches, brResults]);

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

  return (
    <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pb-14 pt-3 space-y-6">
      {/* Sub-header Title & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#6F767E]">
            <span>
              {currentSeason?.status === 'ARCHIVED'
                ? 'Arsip Season'
                : 'Season Aktif'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{gameMeta.name}</span>
            {currentSeason && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {currentSeason.startDate} s/d {currentSeason.endDate}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight text-[#1A1D1F] text-balance">
            {currentSeason ? currentSeason.name : 'Esport Peninjauan'}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Mobile Game Switcher */}
          <div className="flex md:hidden items-center gap-1 p-1 bg-white rounded-full border border-[#E6EBE8]">
            {(['pubgm', 'ml', 'ff'] as GameSlug[]).map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => onSelectGame(slug)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${
                  activeGame === slug
                    ? 'bg-[#74C686] text-white'
                    : 'text-[#6F767E]'
                }`}
              >
                {GAME_META[slug].shortName}
              </button>
            ))}
          </div>

          {/* Archive Season Dropdown */}
          {seasons.length > 0 && (
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#6F767E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Pilih Season"
                value={currentSeason?.id ?? ''}
                onChange={(e) => setSelectedSeasonId(e.target.value)}
                className="appearance-none pl-9 pr-9 py-2.5 rounded-full bg-white border border-[#E6EBE8] hover:border-[#CFD8D3] text-xs font-semibold text-[#1A1D1F] outline-none cursor-pointer"
              >
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    Season {s.seasonNumber} ({s.status === 'ACTIVE' ? 'Aktif' : 'Arsip'})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#6F767E] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          {currentSeason?.skFileId && (
            <button
              type="button"
              onClick={() => setPreviewFileId(currentSeason.skFileId!)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#F8FAF9] border border-[#E6EBE8] text-xs font-semibold text-[#1A1D1F] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#385E72]" />
              <span>SK Panitia</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSharePage()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#F8FAF9] border border-[#E6EBE8] text-xs font-semibold text-[#1A1D1F] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {shareCopied ? (
              <Check className="w-3.5 h-3.5 text-[#2D7A42]" />
            ) : (
              <Share2 className="w-3.5 h-3.5 text-[#385E72]" />
            )}
            <span>{shareCopied ? 'Link Tersalin' : 'Bagikan Link'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenInputAction}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAuthorized ? 'Input Data' : 'Portal Panitia'}</span>
          </button>
        </div>
      </div>

      {/* Empty State if no seasons created yet */}
      {seasons.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 border border-[#E6EBE8] text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF6ED] text-[#2D7A42] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="text-lg font-display font-bold text-[#1A1D1F]">
              Belum Ada Season Turnamen Aktif
            </h2>
            <p className="text-xs text-[#6F767E] leading-relaxed">
              Admin belum mengaktifkan Season turnamen di platform ini. Silakan login sebagai Admin atau Panitia untuk membuat Season baru dan mempublikasikan jadwal serta klasemen.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenInputAction}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#385E72] hover:bg-[#2F5062] text-white text-xs font-bold cursor-pointer"
          >
            Login Admin / Panitia
          </button>
        </div>
      ) : (
        <>
          {/* Informasi Turnamen Summary Strip */}
          {currentSeason && (
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-3xl p-5 border border-[#E6EBE8] flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-[#EAF6ED] text-[#2D7A42] flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#6F767E]">
                    Total Prize Pool
                  </p>
                  <p className="text-sm font-display font-bold font-mono-tabular text-[#1A1D1F] truncate">
                    {currentSeason.prizePool}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#E6EBE8] flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-[#E9F1F5] text-[#385E72] flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#6F767E]">
                    Periode Turnamen
                  </p>
                  <p className="text-sm font-display font-bold font-mono-tabular text-[#1A1D1F] truncate">
                    {currentSeason.startDate} — {currentSeason.endDate}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#E6EBE8] flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-[#EAF6ED] text-[#2D7A42] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#6F767E]">
                    Tim {gameMeta.shortName}
                  </p>
                  <p className="text-sm font-display font-bold font-mono-tabular text-[#1A1D1F] truncate">
                    {teams.length} / {currentSeason.maxTeamsPerGame} Slot Terisi
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#E6EBE8] flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-[#E9F1F5] text-[#385E72] flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#6F767E]">
                    Format {gameMeta.shortName}
                  </p>
                  <p className="text-sm font-display font-bold text-[#1A1D1F] truncate">
                    {activeGame === 'ml'
                      ? 'Eliminasi Bracket (BO3/BO5)'
                      : `Klasemen Poin (${gameMeta.winLabel})`}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Main 3-Column Bento Grid */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {/* Left Highlight Column */}
            <div className="xl:col-span-3 flex flex-col gap-5">
              {/* Vertical Portrait Card with MVP Player Photo */}
              <div className="relative rounded-3xl overflow-hidden bg-[#2C4757] aspect-[3/4] xl:aspect-auto xl:flex-1 min-h-[300px] border border-[#E6EBE8]">
                {!heroImgError ? (
                  <img
                    key={activeGame}
                    src={GAME_HERO_IMAGES[activeGame]}
                    alt={`Sorotan MVP ${gameMeta.name}`}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#385E72] to-[#1D323D]" />
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

                <div className="absolute bottom-4 left-4 right-4">
                  <div className="rounded-2xl bg-black/60 backdrop-blur-md border border-white/15 p-3.5 text-white flex items-center gap-3">
                    {featuredMvp && (
                      <PlayerAvatar
                        nickname={featuredMvp.nickname}
                        photoUrl={featuredMvp.photoUrl}
                        photoFileId={featuredMvp.photoFileId}
                        size="lg"
                      />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-semibold text-[#82D193]">
                        Sorotan MVP · {gameMeta.shortName}
                      </p>
                      <p className="text-base font-display font-bold truncate">
                        {activeGame === 'ml'
                          ? mlLiveOrDoneWinner?.mvpPlayerName ??
                            featuredMvp?.nickname ??
                            'Menunggu MVP'
                          : topMvpPlayer?.nickname ?? 'Menunggu MVP'}
                      </p>
                      <p className="text-xs text-white/80 font-mono-tabular truncate">
                        {activeGame === 'ml'
                          ? mlLiveOrDoneWinner?.winnerName ??
                            featuredMvp?.teamName ??
                            'Bracket MLBB'
                          : topMvpPlayer
                            ? `${topMvpPlayer.teamName} · ${topMvpPlayer.totalKills} Kills`
                            : 'Belum ada eliminasi'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mini Trend Card */}
              <MiniTrendSparkline
                title={`Aktivitas ${gameMeta.unitLabel}`}
                value={
                  activeGame === 'ml'
                    ? `${mlMatches.filter((m) => m.status === 'DONE').length}/${mlMatches.length}`
                    : `${brResults.length} Entri`
                }
                deltaLabel={
                  currentSeason?.status === 'ACTIVE' ? 'Live Sync' : 'Arsip'
                }
                points={sparklinePoints}
              />
            </div>

            {/* Center Bento Analytics Column */}
            <div className="xl:col-span-6 flex flex-col gap-5">
              {/* Top Row: Dot Matrix + 2-Tier Slate Blue Ratio Card */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="sm:col-span-2 bg-white rounded-3xl p-6 border border-[#E6EBE8] flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#6F767E]">
                        {activeGame === 'ml'
                          ? 'Total Pertandingan Bracket'
                          : 'Akumulasi Poin Turnamen'}
                      </p>
                      <div className="flex items-baseline gap-2.5 mt-1">
                        <span className="text-3xl font-display font-extrabold font-mono-tabular text-[#1A1D1F]">
                          {headlineTotalValue}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EAF6ED] text-[#2D7A42] text-xs font-semibold">
                          Real-time
                        </span>
                      </div>
                    </div>
                  </div>

                  <DotMatrixChart
                    data={dotMatrixData}
                    primaryLabel={
                      activeGame === 'ml' ? 'Selesai' : 'Kill Pts'
                    }
                    secondaryLabel={
                      activeGame === 'ml' ? 'Total' : 'Place Pts'
                    }
                  />
                </div>

                {/* 2-Tier Slate Blue Ratio Card */}
                <div className="rounded-3xl overflow-hidden flex flex-col border border-[#335568]">
                  <div className="flex-1 bg-[#426B82] text-white p-5 flex flex-col justify-between">
                    <span className="text-xs font-medium text-white/80">
                      {ratioStats.topLabel}
                    </span>
                    <span className="text-4xl font-display font-extrabold font-mono-tabular mt-2">
                      {ratioStats.topPct}%
                    </span>
                  </div>
                  <div className="bg-[#335669] text-white p-5 flex flex-col justify-between border-t border-white/10">
                    <span className="text-xs font-medium text-white/75">
                      {ratioStats.bottomLabel}
                    </span>
                    <span className="text-2xl font-display font-bold font-mono-tabular text-[#82D193] mt-1">
                      {ratioStats.bottomPct}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Analytics Row: SemiCircleGauge + VerticalBarStat */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 flex-1">
                <div className="bg-white rounded-3xl p-6 border border-[#E6EBE8]">
                  <SemiCircleGauge
                    current={teams.length}
                    max={currentSeason?.maxTeamsPerGame ?? 16}
                    title={`Kuota Slot Tim ${gameMeta.shortName}`}
                    subtitle="Tim terdaftar & terverifikasi"
                  />
                </div>

                <div className="bg-white rounded-3xl p-6 border border-[#E6EBE8]">
                  <VerticalBarStat
                    title="Top 5 Performa Tim"
                    subtitle={
                      activeGame === 'ml'
                        ? 'Akumulasi kemenangan game'
                        : 'Perbandingan total poin'
                    }
                    items={verticalBarItems}
                    unit={activeGame === 'ml' ? 'Win' : 'Pts'}
                  />
                </div>
              </div>
            </div>

            {/* Right Sidebar Column */}
            <div className="xl:col-span-3">
              <RightActivitySidebar
                season={currentSeason}
                feedItems={filteredFeed.length > 0 ? filteredFeed : feedItems}
                totalTeams={allSeasonTeams.length}
                leaderName={leaderName}
                leaderPointsLabel={leaderPointsLabel}
                onPreviewSk={(fileId) => setPreviewFileId(fileId)}
              />
            </div>
          </section>

          {/* Sorotan MVP & Foto Player Grid */}
          {topMvpPlayers.length > 0 && (
            <section className="bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                    Kandidat MVP & Foto Roster — {gameMeta.name}
                  </h2>
                  <p className="text-xs text-[#6F767E]">
                    {activeGame === 'ml'
                      ? 'Pemain kunci dan MVP pertandingan pada Bracket Mobile Legends'
                      : 'Top pemain berdasarkan akumulasi eliminasi real-time Season ini'}
                  </p>
                </div>
                <Award className="w-5 h-5 text-[#74C686]" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {topMvpPlayers.slice(0, 4).map((player, idx) => {
                  const isMlMatchMvp =
                    activeGame === 'ml' &&
                    mlLiveOrDoneWinner?.mvpPlayerName &&
                    player.nickname.toLowerCase() ===
                      mlLiveOrDoneWinner.mvpPlayerName.toLowerCase();
                  return (
                    <div
                      key={player.id}
                      className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
                        idx === 0 || isMlMatchMvp
                          ? 'bg-[#F4FAF5] border-[#CBE7D2]'
                          : 'bg-[#F9FBFA] border-[#E8ECEA]'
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
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-tabular ${
                              idx === 0 || isMlMatchMvp
                                ? 'bg-[#74C686] text-white'
                                : 'bg-[#E9ECEA] text-[#6F767E]'
                            }`}
                          >
                            {isMlMatchMvp ? 'MVP' : `#${idx + 1}`}
                          </span>
                          <p className="text-sm font-bold text-[#1A1D1F] truncate">
                            {player.nickname}
                          </p>
                        </div>
                        <p className="text-xs text-[#6F767E] truncate">
                          {player.teamName}
                        </p>
                        <div className="flex items-center justify-between text-[11px] font-medium pt-0.5">
                          <span className="text-[#385E72]">{player.roleInTeam}</span>
                          {activeGame !== 'ml' && (
                            <span className="inline-flex items-center gap-1 font-mono-tabular font-bold text-[#2D7A42]">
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
            </section>
          )}

          {/* Below-Analytics Full-Width Live Standings or Interactive Bracket */}
          <section>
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

          {/* Postingan & Informasi Resmi Admin */}
          <section className="bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                  Postingan & Informasi Turnamen Resmi
                </h2>
                <p className="text-xs text-[#6F767E]">
                  Pengumuman jadwal pertandingan, aturan room, dan berita terbaru dari Admin
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-[#EAF6ED] text-[#2D7A42] flex items-center justify-center shrink-0">
                <Megaphone className="w-4 h-4" />
              </div>
            </div>

            {visiblePosts.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6F767E] bg-[#F8FAF9] rounded-2xl">
                Belum ada postingan pengumuman untuk Season ini.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {visiblePosts.map((post) => {
                  const catStyle = POST_CATEGORY_STYLE[post.category];
                  return (
                    <article
                      key={post.id}
                      className="rounded-2xl border border-[#E5EAE7] bg-[#F9FBFA] p-4 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-3">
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
                          <span className="text-[11px] font-semibold text-[#385E72]">
                            {post.game === 'all'
                              ? 'Semua Divisi'
                              : GAME_META[post.game].shortName}
                          </span>
                          {post.pinned && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">
                              <Pin className="w-2.5 h-2.5" />
                              Penting
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-display font-bold text-[#1A1D1F] leading-snug">
                          {post.title}
                        </h3>

                        <p className="text-xs text-[#6F767E] leading-relaxed whitespace-pre-line">
                          {post.content}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#EAEFED] flex items-center justify-between text-[11px] text-[#6F767E]">
                        <span className="font-semibold text-[#1A1D1F]">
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
        </>
      )}

      <FilePreviewModal
        fileId={previewFileId}
        onClose={() => setPreviewFileId(null)}
      />
    </main>
  );
}

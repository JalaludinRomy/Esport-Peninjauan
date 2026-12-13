import { useMemo, useState } from 'react';
import { Calendar, ChevronDown, FileText, Plus, ShieldAlert } from 'lucide-react';
import type { GameSlug, Season } from '../types/database.ts';
import { GAME_HERO_IMAGES, GAME_META } from '../lib/assets.ts';
import { aggregateStandings } from '../lib/scoring.ts';
import {
  useActivityFeedRealtime,
  useMatchResultsRealtime,
  useMlBracketsRealtime,
  usePlayersRealtime,
  useTeamsRealtime,
} from '../lib/tournamentHooks.ts';
import { DotMatrixChart, type DotMatrixPoint } from '../components/charts/DotMatrixChart.tsx';
import { MiniTrendSparkline } from '../components/charts/MiniTrendSparkline.tsx';
import { SemiCircleGauge } from '../components/charts/SemiCircleGauge.tsx';
import { VerticalBarStat } from '../components/charts/VerticalBarStat.tsx';
import { RightActivitySidebar } from '../components/layout/RightActivitySidebar.tsx';
import { FilePreviewModal } from '../components/shared/FilePreviewModal.tsx';
import { LeaderboardTable } from '../components/tournament/LeaderboardTable.tsx';
import { MlBracketView } from '../components/tournament/MlBracketView.tsx';

interface PublicHomeProps {
  seasons: Season[];
  activeGame: GameSlug;
  isAuthorized: boolean;
  onSelectGame: (game: GameSlug) => void;
  onOpenInputAction: () => void;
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

  const topMvpPlayer = useMemo(() => {
    const sorted = [...players].sort((a, b) => b.totalKills - a.totalKills);
    return sorted[0] ?? null;
  }, [players]);

  const mlLiveOrDoneWinner = useMemo(() => {
    const finalDone = mlMatches.find(
      (m) => m.stage === 'FINAL' && m.status === 'DONE' && m.winnerName,
    );
    if (finalDone) return finalDone;
    return mlMatches.find((m) => m.mvpPlayerName) ?? mlMatches[0] ?? null;
  }, [mlMatches]);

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
          {/* Main 3-Column Bento Grid */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {/* Left Highlight Column */}
            <div className="xl:col-span-3 flex flex-col gap-5">
              {/* Vertical Portrait Card */}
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
                  <div className="rounded-2xl bg-black/55 backdrop-blur-md border border-white/15 p-3.5 text-white space-y-1">
                    <p className="text-[11px] font-semibold text-[#82D193]">
                      Sorotan MVP · {gameMeta.shortName}
                    </p>
                    <p className="text-base font-display font-bold truncate">
                      {activeGame === 'ml'
                        ? mlLiveOrDoneWinner?.mvpPlayerName ?? 'Menunggu MVP'
                        : topMvpPlayer?.nickname ?? 'Menunggu MVP'}
                    </p>
                    <p className="text-xs text-white/80 font-mono-tabular truncate">
                      {activeGame === 'ml'
                        ? mlLiveOrDoneWinner?.winnerName ??
                          mlLiveOrDoneWinner?.matchLabel ??
                          'Bracket MLBB'
                        : topMvpPlayer
                          ? `${topMvpPlayer.teamName} · ${topMvpPlayer.totalKills} Kills`
                          : 'Belum ada eliminasi'}
                    </p>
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
        </>
      )}

      <FilePreviewModal
        fileId={previewFileId}
        onClose={() => setPreviewFileId(null)}
      />
    </main>
  );
}

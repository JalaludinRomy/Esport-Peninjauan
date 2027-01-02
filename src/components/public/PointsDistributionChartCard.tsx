import { useMemo } from 'react';
import { BarChart2, Flame, Trophy } from 'lucide-react';
import type {
  GameSlug,
  MatchResult,
  MlBracketMatch,
  Team,
  TeamStandingRow,
} from '../../types/database.ts';
import { GAME_META } from '../../lib/assets.ts';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';

interface PointsDistributionChartCardProps {
  game: GameSlug;
  standings: TeamStandingRow[];
  teams: Team[];
  brResults: MatchResult[];
  mlMatches: MlBracketMatch[];
  selectedMatchNumber: number | null;
  className?: string;
}

export function PointsDistributionChartCard({
  game,
  standings,
  teams,
  brResults,
  mlMatches,
  selectedMatchNumber,
  className = '',
}: PointsDistributionChartCardProps) {
  const gameMeta = GAME_META[game];

  const teamById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const bars = useMemo(() => {
    if (game === 'ml') {
      const winMap = new Map<
        string,
        { teamId: string; teamName: string; shortTag: string; crestUrl: string; wins: number; games: number }
      >();
      for (const t of teams) {
        winMap.set(t.id, {
          teamId: t.id,
          teamName: t.name,
          shortTag: t.shortTag,
          crestUrl: t.crestUrl,
          wins: 0,
          games: 0,
        });
      }
      for (const m of mlMatches) {
        if (m.teamAId && winMap.has(m.teamAId)) {
          const entry = winMap.get(m.teamAId)!;
          entry.games += m.scoreA + m.scoreB;
          entry.wins += m.scoreA;
        }
        if (m.teamBId && winMap.has(m.teamBId)) {
          const entry = winMap.get(m.teamBId)!;
          entry.games += m.scoreA + m.scoreB;
          entry.wins += m.scoreB;
        }
      }
      return Array.from(winMap.values())
        .sort((a, b) => b.wins - a.wins || a.teamName.localeCompare(b.teamName))
        .slice(0, 5)
        .map((item) => ({
          id: item.teamId,
          name: item.teamName,
          shortTag: item.shortTag,
          crestUrl: item.crestUrl,
          primary: item.wins,
          secondary: Math.max(0, item.games - item.wins),
          total: item.wins,
          metaLabel: `${item.wins}W · ${Math.max(0, item.games - item.wins)}L`,
        }));
    }

    if (selectedMatchNumber !== null) {
      return brResults
        .filter((r) => r.matchNumber === selectedMatchNumber)
        .sort((a, b) => b.totalPoints - a.totalPoints || a.placement - b.placement)
        .slice(0, 5)
        .map((r) => {
          const tMeta = teamById.get(r.teamId);
          return {
            id: r.id,
            name: r.teamName,
            shortTag: tMeta?.shortTag ?? r.teamName.slice(0, 4).toUpperCase(),
            crestUrl: tMeta?.crestUrl,
            primary: r.placementPoints,
            secondary: r.teamKills,
            total: r.totalPoints,
            metaLabel: `${r.placementPoints}P · ${r.teamKills}K`,
          };
        });
    }

    return standings.slice(0, 5).map((row) => ({
      id: row.teamId,
      name: row.teamName,
      shortTag: row.shortTag,
      crestUrl: row.crestUrl,
      primary: row.placementPoints,
      secondary: row.killPoints,
      total: row.totalPoints,
      metaLabel: `${row.placementPoints}P · ${row.killPoints}K`,
    }));
  }, [game, standings, teams, brResults, mlMatches, selectedMatchNumber, teamById]);

  const maxValue = useMemo(() => {
    if (game === 'ml') {
      return Math.max(1, ...bars.map((b) => b.primary + b.secondary));
    }
    return Math.max(1, ...bars.map((b) => b.total));
  }, [game, bars]);

  const hasData = bars.length > 0 && bars.some((b) => b.primary > 0 || b.secondary > 0);

  const summaryStats = useMemo(() => {
    const primarySum = bars.reduce((acc, b) => acc + b.primary, 0);
    const secondarySum = bars.reduce((acc, b) => acc + b.secondary, 0);
    if (game === 'ml') {
      const totalGames = primarySum + secondarySum;
      const winPct = totalGames > 0 ? Math.round((primarySum / totalGames) * 100) : 0;
      return [
        { label: 'Total Menang', value: String(primarySum), accent: 'text-[#6B35D9] dark:text-[#C4B5FD]' },
        { label: 'Total Kalah', value: String(secondarySum), accent: 'text-[#475569] dark:text-[#CBD5E1]' },
        { label: 'Rasio Menang', value: `${winPct}%`, accent: 'text-[#007A50] dark:text-[#4ADE80]' },
      ];
    }
    const totalPts = bars.reduce((acc, b) => acc + b.total, 0);
    const avgPts = bars.length > 0 ? (totalPts / bars.length).toFixed(1) : '0.0';
    return [
      { label: 'Placement', value: String(primarySum), accent: 'text-[#6B35D9] dark:text-[#C4B5FD]' },
      { label: 'Eliminasi', value: String(secondarySum), accent: 'text-[#007A50] dark:text-[#4ADE80]' },
      { label: 'Rata-rata Poin', value: avgPts, accent: 'text-[#0B7A75] dark:text-[#20D8CF]' },
    ];
  }, [bars, game]);

  return (
    <div
      className={`ep-bento-card rounded-3xl p-5 flex flex-col justify-between gap-4 min-w-0 h-full ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-[#0EB8B0] dark:text-[#20D8CF] shrink-0" />
            <h3 className="text-sm font-display font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {game === 'ml'
                ? 'Grafik Menang / Kalah'
                : selectedMatchNumber !== null
                  ? `Grafik Poin Match #${selectedMatchNumber}`
                  : `Grafik Poin — Top 5 ${gameMeta.shortName}`}
            </h3>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate">
            {game === 'ml'
              ? 'Perbandingan total game menang & kalah di bracket'
              : 'Komposisi poin Placement vs Eliminasi'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[10px] font-bold shrink-0">
          <span className="inline-flex items-center gap-1 text-[#6B35D9] dark:text-[#C4B5FD]">
            <span className="w-2 h-2 rounded-sm bg-gradient-to-r from-[#7B44EB] to-[#0EB8B0]" />
            {game === 'ml' ? 'Menang' : 'Placement'}
          </span>
          <span className="inline-flex items-center gap-1 text-[#007A50] dark:text-[#4ADE80]">
            <span className="w-2 h-2 rounded-sm bg-[#00C853]" />
            {game === 'ml' ? 'Kalah' : 'Eliminasi'}
          </span>
        </div>
      </div>

      {/* Balanced Chart Body */}
      <div className="flex-1 flex flex-col justify-start gap-3.5 py-1">
        {!hasData ? (
          <div className="flex-1 min-h-[210px] rounded-2xl bg-[#F3F5FC] dark:bg-[#16223A] border border-dashed border-[#8652F0]/28 dark:border-[#20D8CF]/28 flex flex-col items-center justify-center text-center px-4 gap-2">
            {game === 'ml' ? (
              <Trophy className="w-6 h-6 text-[#7B44EB]/60 dark:text-[#20D8CF]/70" />
            ) : (
              <Flame className="w-6 h-6 text-[#0EB8B0]/70 dark:text-[#20D8CF]/70" />
            )}
            <p className="text-xs font-display font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              Menunggu Statistik Grafik
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] max-w-[220px]">
              Grafik perbandingan poin tim akan tergambar otomatis setelah skor pertandingan dimasukkan.
            </p>
          </div>
        ) : (
          bars.map((item, idx) => {
            const pPct = Math.round((item.primary / maxValue) * 100);
            const sPct = Math.round((item.secondary / maxValue) * 100);
            return (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-md font-mono-tabular text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-[#00C853] text-white'
                          : 'bg-[#EEF2F9] dark:bg-[#1B263F] text-[#334155] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <TeamAvatar
                      name={item.name}
                      shortTag={item.shortTag}
                      crestUrl={item.crestUrl}
                      size="sm"
                    />
                    <span
                      title={item.name}
                      className="font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate"
                    >
                      {item.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono-tabular">
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {item.metaLabel}
                    </span>
                    <span className="text-xs font-extrabold text-[#0F172A] dark:text-white min-w-[28px] text-right">
                      {item.total}
                    </span>
                  </div>
                </div>

                {/* Stacked EP-gradient horizontal progress bar */}
                <div className="h-3 w-full rounded-full bg-[#EEF2F9] dark:bg-[#0D1424] border border-[#8652F0]/15 dark:border-[#20D8CF]/20 overflow-hidden flex">
                  {pPct > 0 && (
                    <div
                      className="h-full bg-gradient-to-r from-[#7B44EB] to-[#0EB8B0] transition-all duration-300"
                      style={{ width: `${pPct}%` }}
                      title={game === 'ml' ? `Menang: ${item.primary}` : `Placement: ${item.primary}`}
                    />
                  )}
                  {sPct > 0 && (
                    <div
                      className="h-full bg-[#00C853] transition-all duration-300"
                      style={{ width: `${sPct}%` }}
                      title={game === 'ml' ? `Kalah: ${item.secondary}` : `Eliminasi: ${item.secondary}`}
                    />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Compact Aggregate Stats Strip (fills space cleanly when fewer than 5 teams) */}
      {hasData && (
        <div className="grid grid-cols-3 gap-2 pt-1 mt-auto">
          {summaryStats.map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/16 dark:border-[#20D8CF]/18 px-2.5 py-2 text-center"
            >
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
                {stat.label}
              </p>
              <p className={`text-sm font-display font-extrabold font-mono-tabular mt-0.5 ${stat.accent}`}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Compact Summary Footer */}
      <div className="ep-pagination-bar rounded-xl border border-[#8652F0]/20 dark:border-[#20D8CF]/22 px-3 py-1.5 flex items-center justify-between text-[11px] text-[#475569] dark:text-[#CBD5E1] font-semibold">
        <span>Total Tim Ditampilkan</span>
        <span className="font-mono-tabular font-bold text-[#0F172A] dark:text-white">
          {bars.length} / {game === 'ml' ? teams.length : selectedMatchNumber !== null ? bars.length : standings.length}
        </span>
      </div>
    </div>
  );
}

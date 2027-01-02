import { useEffect, useMemo, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight, Trophy } from 'lucide-react';
import type {
  GameSlug,
  MatchResult,
  MlBracketMatch,
  Team,
  TeamStandingRow,
} from '../../types/database.ts';
import { GAME_META } from '../../lib/assets.ts';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';
import { RankChangeBadge } from '../shared/RankChangeBadge.tsx';

import type { ReactNode } from 'react';

interface MiniStandingsCardProps {
  game: GameSlug;
  standings: TeamStandingRow[];
  teams: Team[];
  brResults: MatchResult[];
  mlMatches: MlBracketMatch[];
  selectedMatchNumber: number | null; // null = Semua (aggregated)
  selectedMlStage: string | null; // null = Semua
  onViewFull: () => void;
  headerControl?: ReactNode;
  className?: string;
}

const MINI_PAGE_SIZE = 6;

export function MiniStandingsCard({
  game,
  standings,
  teams,
  brResults,
  mlMatches,
  selectedMatchNumber,
  selectedMlStage,
  onViewFull,
  headerControl,
  className = '',
}: MiniStandingsCardProps) {
  const [page, setPage] = useState(1);
  const gameMeta = GAME_META[game];

  useEffect(() => {
    setPage(1);
  }, [game, selectedMatchNumber, selectedMlStage]);

  const teamById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  // Strictly isolated single-match rows when a match filter chip is active
  const filteredBrMatchRows = useMemo(() => {
    if (game === 'ml' || selectedMatchNumber === null) return [];
    return brResults
      .filter((r) => r.matchNumber === selectedMatchNumber)
      .sort((a, b) => a.placement - b.placement);
  }, [game, brResults, selectedMatchNumber]);

  const filteredMlMatches = useMemo(() => {
    if (game !== 'ml') return [];
    if (!selectedMlStage) return mlMatches;
    return mlMatches.filter((m) => m.stage === selectedMlStage);
  }, [game, mlMatches, selectedMlStage]);

  const activeMapName = filteredBrMatchRows[0]?.mapName ?? '';

  const totalItems =
    game === 'ml'
      ? filteredMlMatches.length
      : selectedMatchNumber !== null
        ? filteredBrMatchRows.length
        : standings.length;

  const totalPages = Math.max(1, Math.ceil(totalItems / MINI_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * MINI_PAGE_SIZE;

  const pagedStandings = standings.slice(start, start + MINI_PAGE_SIZE);
  const pagedBrMatchRows = filteredBrMatchRows.slice(start, start + MINI_PAGE_SIZE);
  const pagedMlMatches = filteredMlMatches.slice(start, start + MINI_PAGE_SIZE);

  return (
    <div className={`ep-bento-card rounded-3xl p-5 flex flex-col justify-between gap-3 min-w-0 h-full ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-4 h-4 text-[#7B44EB] dark:text-[#20D8CF] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-display font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {selectedMatchNumber !== null && game !== 'ml'
                ? `Hasil Match #${selectedMatchNumber}${activeMapName ? ` · ${activeMapName}` : ''}`
                : selectedMlStage && game === 'ml'
                  ? `Bracket ${selectedMlStage} — MLBB`
                  : `Klasemen Resmi — ${gameMeta.shortName}`}
            </h3>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {headerControl}
          <button
            type="button"
            onClick={onViewFull}
            className="text-xs font-bold text-[#6B35D9] dark:text-[#20D8CF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lengkap →
          </button>
        </div>
      </div>

      {/* Locked-height neat table container (compact when few teams, scrolls past 6 rows) */}
      <div className="flex-1 min-h-[212px] max-h-[320px] overflow-x-auto overflow-y-auto rounded-2xl border border-[#8652F0]/22 dark:border-[#20D8CF]/26">
        {game === 'ml' ? (
          <table className="w-full min-w-[390px] table-fixed text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/24 dark:border-[#20D8CF]/26">
              <tr className="text-[11px] font-bold text-[#334155] dark:text-[#E2E8F0]">
                <th className="w-24 py-2.5 pl-3 pr-2">Babak</th>
                <th className="py-2.5 px-2">Pertandingan</th>
                <th className="w-20 py-2.5 pl-2 pr-3 text-right">Skor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#8652F0]/12 dark:divide-[#20D8CF]/14">
              {pagedMlMatches.length === 0 ? (
                ['QF 1', 'QF 2', 'Semi Final', 'Grand Final', 'Juara 3'].map((lbl, idx) => (
                  <tr
                    key={lbl}
                    className={
                      idx % 2 === 1
                        ? 'bg-[#8652F0]/[0.035] dark:bg-[#20D8CF]/[0.04]'
                        : 'bg-white dark:bg-transparent'
                    }
                  >
                    <td className="py-3 pl-3 pr-2 font-mono-tabular font-bold text-[#64748B] dark:text-[#94A3B8]">
                      {lbl}
                    </td>
                    <td className="py-3 px-2 text-[#64748B] dark:text-[#94A3B8] truncate">
                      {idx === 0 ? 'Menunggu jadwal bracket' : 'TBD vs TBD'}
                    </td>
                    <td className="py-3 pl-2 pr-3 text-right font-mono-tabular font-bold text-[#94A3B8]">
                      0 - 0
                    </td>
                  </tr>
                ))
              ) : (
                pagedMlMatches.map((m, idx) => (
                  <tr
                    key={m.id}
                    className={`transition-colors hover:bg-[#8652F0]/8 dark:hover:bg-[#20D8CF]/10 ${
                      idx % 2 === 1
                        ? 'bg-[#8652F0]/[0.035] dark:bg-[#20D8CF]/[0.04]'
                        : 'bg-white dark:bg-transparent'
                    }`}
                  >
                    <td className="py-3 pl-3 pr-2 font-mono-tabular font-bold text-[#6B35D9] dark:text-[#C4B5FD] truncate">
                      {m.stage}
                    </td>
                    <td className="py-3 px-2 font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                      {m.teamAName} vs {m.teamBName}
                    </td>
                    <td className="py-3 pl-2 pr-3 text-right font-mono-tabular font-extrabold text-[#007A50] dark:text-[#4ADE80]">
                      {m.scoreA} - {m.scoreB}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : selectedMatchNumber !== null ? (
          <table className="w-full min-w-[460px] table-fixed text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/24 dark:border-[#20D8CF]/26">
              <tr className="text-[11px] font-bold text-[#334155] dark:text-[#E2E8F0] whitespace-nowrap">
                <th className="w-14 py-3 pl-3.5 pr-1 text-center">Rank</th>
                <th className="py-3 px-2.5">Tim</th>
                <th className="w-20 py-3 px-2 text-center">Posisi</th>
                <th className="w-20 py-3 px-2 text-center">Eliminasi</th>
                <th className="w-20 py-3 pl-2 pr-3.5 text-center">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#8652F0]/12 dark:divide-[#20D8CF]/14">
              {pagedBrMatchRows.length === 0 ? (
                [1, 2, 3, 4, 5].map((slot) => (
                  <tr key={slot} className="text-[#64748B] dark:text-[#94A3B8]">
                    <td className="py-3 pl-3 pr-1 font-mono-tabular font-bold">#{slot}</td>
                    <td className="py-3 px-2 truncate">
                      {slot === 1 ? `Belum ada skor Match #${selectedMatchNumber}` : '—'}
                    </td>
                    <td className="py-3 px-1 text-right font-mono-tabular">0</td>
                    <td className="py-3 px-1 text-right font-mono-tabular">0</td>
                    <td className="py-3 pl-1 pr-3 text-right font-mono-tabular font-bold">0</td>
                  </tr>
                ))
              ) : (
                pagedBrMatchRows.map((row, idx) => {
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
                      <td className="py-2.5 pl-3 pr-1 font-mono-tabular font-bold">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[10px] ${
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
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamAvatar
                            name={row.teamName}
                            shortTag={tMeta?.shortTag}
                            crestUrl={tMeta?.crestUrl}
                            size="sm"
                          />
                          <span className="font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                            {row.teamName}
                          </span>
                          {row.isWinner && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#00B878]/15 dark:bg-[#00B878]/25 text-[#007A50] dark:text-[#4ADE80] text-[9px] font-extrabold shrink-0">
                              <Trophy className="w-2.5 h-2.5" />
                              {gameMeta.winLabel}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-1 text-right font-mono-tabular text-[#475569] dark:text-[#CBD5E1]">
                        {row.placementPoints}
                      </td>
                      <td className="py-2.5 px-1 text-right font-mono-tabular font-bold text-[#6B35D9] dark:text-[#C4B5FD]">
                        {row.teamKills}
                      </td>
                      <td className="py-2.5 pl-1 pr-3 text-right font-mono-tabular font-extrabold text-[#0F172A] dark:text-white">
                        {row.totalPoints}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full min-w-[580px] table-fixed text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/22 dark:border-[#20D8CF]/26">
              <tr className="text-[11px] font-semibold text-[#334155] dark:text-[#E2E8F0] whitespace-nowrap">
                <th className="w-12 py-3 pl-3 pr-1 text-center">#</th>
                <th className="py-3 px-2.5">Tim</th>
                <th className="w-14 py-3 px-1.5 text-center">Match</th>
                <th className="w-[82px] py-3 px-1.5 text-center">Placement</th>
                <th className="w-[78px] py-3 px-1.5 text-center">Eliminasi</th>
                <th className="w-[82px] py-3 px-1.5 text-center">Total Poin</th>
                <th className="w-[86px] py-3 pl-1.5 pr-3 text-center">Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#20D8CF]/14">
              {pagedStandings.length === 0 ? (
                [1, 2, 3, 4, 5].map((rankNo) => (
                  <tr
                    key={rankNo}
                    className={
                      rankNo % 2 === 0
                        ? 'bg-[#8652F0]/[0.025] dark:bg-[#20D8CF]/[0.035]'
                        : 'bg-white dark:bg-transparent'
                    }
                  >
                    <td className="py-2.5 pl-3 pr-1 text-center font-mono-tabular font-bold">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-extrabold ${
                          rankNo === 1
                            ? 'bg-[#00C853] text-white'
                            : 'bg-[#EEF2F9] dark:bg-[#1B263F] text-[#64748B]'
                        }`}
                      >
                        {rankNo}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-[#64748B] dark:text-[#94A3B8] truncate">
                      {rankNo === 1 ? 'Menunggu input skor tim' : `Slot Tim #${rankNo}`}
                    </td>
                    <td className="py-2.5 px-1 text-center font-mono-tabular text-[#94A3B8]">0</td>
                    <td className="py-2.5 px-1 text-center font-mono-tabular text-[#94A3B8]">0</td>
                    <td className="py-2.5 px-1 text-center font-mono-tabular text-[#94A3B8]">0</td>
                    <td className="py-2.5 px-1 text-center font-mono-tabular font-bold text-[#94A3B8]">
                      0
                    </td>
                    <td className="py-2.5 pl-1 pr-3 text-center">
                      <RankChangeBadge delta={0} compact />
                    </td>
                  </tr>
                ))
              ) : (
                pagedStandings.map((row, idx) => (
                  <tr
                    key={row.teamId}
                    className={`transition-colors hover:bg-[#8652F0]/8 dark:hover:bg-[#20D8CF]/10 ${
                      idx % 2 === 1
                        ? 'bg-[#8652F0]/[0.025] dark:bg-[#20D8CF]/[0.035]'
                        : 'bg-white dark:bg-transparent'
                    }`}
                  >
                    <td className="py-2.5 pl-3 pr-1 text-center font-mono-tabular font-bold">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-extrabold ${
                          row.rank === 1
                            ? 'bg-[#00C853] text-white shadow-[0_2px_6px_rgba(0,200,83,0.28)]'
                            : 'bg-[#EEF2F9] dark:bg-[#1B263F] text-[#334155] dark:text-[#CBD5E1]'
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
                          title={`${row.teamName}${row.winsCount > 0 ? ` • ${row.winsCount} ${gameMeta.winLabel}` : ''}`}
                          className="font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate"
                        >
                          {row.teamName}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-1 text-center font-mono-tabular font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {row.matchesPlayed}
                    </td>
                    <td className="py-2.5 px-1 text-center font-mono-tabular font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {row.placementPoints}
                    </td>
                    <td className="py-2.5 px-1 text-center font-mono-tabular font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {row.killPoints}
                    </td>
                    <td className="py-2.5 px-1 text-center font-mono-tabular font-extrabold text-[#0F172A] dark:text-white">
                      {row.totalPoints}
                    </td>
                    <td className="py-2.5 pl-1 pr-3 text-center">
                      <RankChangeBadge
                        delta={row.rankDelta}
                        previousRank={row.previousRank}
                        compact
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Compact Pagination Footer */}
      <div className="ep-pagination-bar rounded-xl border border-[#8652F0]/20 dark:border-[#20D8CF]/22 px-3 py-1.5 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[#475569] dark:text-[#CBD5E1] font-mono-tabular">
          {totalItems === 0 ? '0 entri' : `${start + 1}–${Math.min(start + MINI_PAGE_SIZE, totalItems)} dari ${totalItems}`}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Halaman klasemen sebelumnya"
            className="w-6 h-6 rounded-lg bg-white dark:bg-[#0D1424] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 flex items-center justify-center text-[#334155] dark:text-[#E2E8F0] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="px-1.5 font-mono-tabular font-bold text-[#0F172A] dark:text-white">
            {safePage}/{totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            aria-label="Halaman klasemen berikutnya"
            className="w-6 h-6 rounded-lg bg-white dark:bg-[#0D1424] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 flex items-center justify-center text-[#334155] dark:text-[#E2E8F0] disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

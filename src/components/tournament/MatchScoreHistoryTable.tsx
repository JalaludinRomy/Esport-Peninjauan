import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { MatchResult } from '../../types/database.ts';
import {
  MatchPaginationBar,
  type MatchPageSize,
  type MatchPaginationOption,
} from '../ui/MatchPaginationBar.tsx';

interface MatchScoreHistoryTableProps {
  unitLabel: string;
  shortGameName: string;
  results: MatchResult[];
  activeMatchNumber?: number | null;
  onActiveMatchChange?: (matchNumber: number) => void;
  onDeleteResult: (result: MatchResult) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

interface MatchGroup {
  matchNumber: number;
  mapName: string;
  rows: MatchResult[];
}

export function MatchScoreHistoryTable({
  unitLabel,
  shortGameName,
  results,
  activeMatchNumber,
  onActiveMatchChange,
  onDeleteResult,
  onRefresh,
  refreshing = false,
}: MatchScoreHistoryTableProps) {
  const [internalMatchNumber, setInternalMatchNumber] = useState<number | null>(
    null,
  );
  const [pageSize, setPageSize] = useState<MatchPageSize>(20);
  const [rowPage, setRowPage] = useState(1);

  // Group strictly by matchNumber so multiple matches are NEVER mixed in one table
  const matchGroups = useMemo<MatchGroup[]>(() => {
    const grouped = new Map<number, MatchResult[]>();
    for (const r of results) {
      const bucket = grouped.get(r.matchNumber) ?? [];
      bucket.push(r);
      grouped.set(r.matchNumber, bucket);
    }
    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([matchNumber, list]) => {
        const sortedRows = [...list].sort(
          (a, b) => a.placement - b.placement || b.totalPoints - a.totalPoints,
        );
        return {
          matchNumber,
          mapName: sortedRows[0]?.mapName ?? '-',
          rows: sortedRows,
        };
      });
  }, [results]);

  const matchOptions = useMemo<MatchPaginationOption[]>(
    () =>
      matchGroups.map((g) => ({
        matchNumber: g.matchNumber,
        mapName: g.mapName,
        teamCount: g.rows.length,
      })),
    [matchGroups],
  );

  // Resolve currently displayed match index
  const preferredMatchNumber = activeMatchNumber ?? internalMatchNumber;
  const activeIndex = useMemo(() => {
    if (matchGroups.length === 0) return 0;
    if (preferredMatchNumber !== null) {
      const idx = matchGroups.findIndex((g) => g.matchNumber === preferredMatchNumber);
      if (idx >= 0) return idx;
    }
    return matchGroups.length - 1;
  }, [matchGroups, preferredMatchNumber]);

  const activeGroup = matchGroups[activeIndex] ?? null;
  const activeRows = activeGroup?.rows ?? [];

  const totalRowPages = Math.max(1, Math.ceil(activeRows.length / pageSize));
  const safeRowPage = Math.min(Math.max(1, rowPage), totalRowPages);

  useEffect(() => {
    setRowPage(1);
  }, [activeGroup?.matchNumber, pageSize]);

  const visibleRows = useMemo(() => {
    const start = (safeRowPage - 1) * pageSize;
    return activeRows.slice(start, start + pageSize);
  }, [activeRows, safeRowPage, pageSize]);

  const handleSelectIndex = (index: number) => {
    const target = matchGroups[index];
    if (!target) return;
    setInternalMatchNumber(target.matchNumber);
    onActiveMatchChange?.(target.matchNumber);
  };

  const rangeStart = activeRows.length === 0 ? 0 : (safeRowPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safeRowPage * pageSize, activeRows.length);

  return (
    <div className="bg-white dark:bg-[#11182A] rounded-3xl p-5 sm:p-6 border border-[#8652F0]/20 dark:border-[#20D8CF]/20 shadow-[0_8px_28px_rgba(134,82,240,0.06)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.28)] space-y-4 min-w-0">
      {/* Header + Active Match Summary Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base sm:text-lg font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Riwayat Skor {unitLabel}
            </h3>
            {activeGroup ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#8652F0]/15 via-[#20D8CF]/15 to-[#00B878]/15 dark:from-[#8652F0]/30 dark:via-[#20D8CF]/20 dark:to-[#00B878]/25 border border-[#8652F0]/30 dark:border-[#20D8CF]/35 text-[11px] sm:text-xs font-bold text-[#723EE0] dark:text-[#20D8CF] whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-[#00B878] shrink-0" />
                {unitLabel} #{activeGroup.matchNumber} • {activeGroup.mapName} (
                {activeGroup.rows.length} Tim)
              </span>
            ) : (
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F4F5FA] dark:bg-[#18233C] border border-[#E6EAF2] dark:border-[#2C3B59] text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Belum Ada {unitLabel}
              </span>
            )}
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Periksa atau hapus entri jika terjadi kesalahan pengisian. Setiap {unitLabel.toLowerCase()} dipisahkan pada halamannya sendiri.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3 py-1.5 rounded-full bg-[#00B878]/10 dark:bg-[#00B878]/20 border border-[#00B878]/30 text-[11px] font-mono-tabular font-bold text-[#008C5B] dark:text-[#34D399] whitespace-nowrap">
            {matchGroups.length} {unitLabel} · {results.length} Entri
          </span>
        </div>
      </div>

      {/* Per-Match Pagination Controls */}
      <MatchPaginationBar
        unitLabel={unitLabel}
        matches={matchOptions}
        currentIndex={activeIndex}
        onSelectIndex={handleSelectIndex}
        pageSize={pageSize}
        onPageSizeChange={setPageSize}
        onRefresh={onRefresh}
        refreshing={refreshing}
        rowPage={safeRowPage}
        totalRowPages={totalRowPages}
        onRowPageChange={setRowPage}
      />

      {/* Locked-dimension anti-melar table container */}
      <div className="h-[380px] min-h-[380px] max-h-[380px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#8652F0]/22 dark:border-[#20D8CF]/22 bg-white dark:bg-[#101726]">
        <table className="w-full min-w-[680px] table-fixed text-left border-collapse text-[13px]">
          <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/25 dark:border-[#20D8CF]/25 backdrop-blur-sm">
            <tr className="text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
              <th className="w-[18%] py-3.5 pl-5 pr-3">{unitLabel}</th>
              <th className="w-[30%] py-3.5 px-3">Tim</th>
              <th className="w-[12%] py-3.5 px-3 text-right whitespace-nowrap">
                Peringkat
              </th>
              <th className="w-[10%] py-3.5 px-3 text-right whitespace-nowrap">
                Posisi
              </th>
              <th className="w-[10%] py-3.5 px-3 text-right whitespace-nowrap">
                Kill
              </th>
              <th className="w-[11%] py-3.5 px-3 text-right whitespace-nowrap">
                Total
              </th>
              <th className="w-[9%] py-3.5 pl-3 pr-5 text-center whitespace-nowrap">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-24 text-center text-sm text-[#94A3B8] dark:text-[#64748B]"
                >
                  Belum ada skor {shortGameName} yang tercatat. Simpan skor pertama melalui form di atas.
                </td>
              </tr>
            ) : (
              visibleRows.map((r, idx) => {
                const isWinner = r.placement === 1;
                const rankClass = isWinner
                  ? 'text-[#008C5B] dark:text-[#34D399] font-extrabold'
                  : r.placement === 2
                    ? 'text-[#0E9F9A] dark:text-[#20D8CF] font-bold'
                    : r.placement === 3
                      ? 'text-[#723EE0] dark:text-[#C4B5FD] font-bold'
                      : 'text-[#12161F] dark:text-[#E2E8F0] font-medium';
                const rowBg =
                  idx % 2 === 1
                    ? 'bg-[#F4F6FC]/80 dark:bg-[#161F34]/75'
                    : 'bg-white dark:bg-[#101726]';

                return (
                  <tr
                    key={r.id}
                    className={`${rowBg} border-b border-[#E6EAF2] dark:border-[#1E2B45] hover:bg-[#8652F0]/8 dark:hover:bg-[#20D8CF]/10 transition-colors`}
                  >
                    <td
                      title={`#${r.matchNumber} · ${r.mapName}`}
                      className="py-3.5 pl-5 pr-3 font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate whitespace-nowrap"
                    >
                      #{r.matchNumber} · {r.mapName}
                    </td>
                    <td
                      title={r.teamName}
                      className="py-3.5 px-3 font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                    >
                      {r.teamName}
                    </td>
                    <td
                      className={`py-3.5 px-3 text-right font-mono-tabular whitespace-nowrap ${rankClass}`}
                    >
                      #{r.placement}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                      {r.placementPoints}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular text-[#EA580C] dark:text-[#FB923C] font-semibold whitespace-nowrap">
                      {r.teamKills}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono-tabular font-extrabold text-[#723EE0] dark:text-[#20D8CF] whitespace-nowrap">
                      {r.totalPoints}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteResult(r)}
                        aria-label={`Hapus hasil ${r.teamName} pada ${unitLabel} #${r.matchNumber}`}
                        className="inline-flex items-center justify-center p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer status strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
        <span>
          {activeGroup
            ? `Menampilkan ${rangeStart}–${rangeEnd} dari ${activeRows.length} tim pada ${unitLabel} #${activeGroup.matchNumber} (${activeGroup.mapName})`
            : `Tidak ada data ${unitLabel.toLowerCase()} untuk ditampilkan`}
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[#008C5B] dark:text-[#34D399]">
          <span className="w-2 h-2 rounded-full bg-[#00B878]" />
          {activeGroup
            ? `Mode Terpisah • Hanya ${unitLabel} #${activeGroup.matchNumber}`
            : 'Mode Terpisah per Match'}
        </span>
      </div>
    </div>
  );
}

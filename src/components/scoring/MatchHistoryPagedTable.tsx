import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { MatchResult } from '../../types/database.ts';

export const ROWS_PER_PAGE_OPTIONS = [10, 20, 50, 100] as const;
export type RowsPerPageOption = (typeof ROWS_PER_PAGE_OPTIONS)[number];

interface MatchHistoryPagedTableProps {
  unitLabel: string;
  shortGameName: string;
  results: MatchResult[];
  activeMatchNumber: number;
  activeMapFallback: string;
  onSelectMatchNumber: (matchNumber: number, mapName?: string) => void;
  onDeleteResult: (result: MatchResult) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

interface MatchPageGroup {
  matchNumber: number;
  mapName: string;
  rows: MatchResult[];
}

export function MatchHistoryPagedTable({
  unitLabel,
  shortGameName,
  results,
  activeMatchNumber,
  activeMapFallback,
  onSelectMatchNumber,
  onDeleteResult,
  onRefresh,
  refreshing = false,
}: MatchHistoryPagedTableProps) {
  const [rowsPerPage, setRowsPerPage] = useState<RowsPerPageOption>(20);
  const [rowPage, setRowPage] = useState(1);
  const [jumpInput, setJumpInput] = useState(String(Math.max(1, activeMatchNumber)));

  const cleanActiveMatch = Math.max(1, Math.floor(activeMatchNumber || 1));

  // Build strictly isolated match pages sorted ascending (Match #1, #2, #3, ...)
  // Include cleanActiveMatch even if it has 0 entries so left form <-> right table stay 100% in sync.
  const { matchPages, recordedMatchCount } = useMemo(() => {
    const grouped = new Map<number, MatchResult[]>();
    for (const r of results) {
      const bucket = grouped.get(r.matchNumber) ?? [];
      bucket.push(r);
      grouped.set(r.matchNumber, bucket);
    }

    const recordedCount = grouped.size;
    if (!grouped.has(cleanActiveMatch)) {
      grouped.set(cleanActiveMatch, []);
    }

    const pages: MatchPageGroup[] = Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([matchNumber, list]) => {
        const sortedRows = [...list].sort(
          (a, b) => a.placement - b.placement || b.totalPoints - a.totalPoints,
        );
        return {
          matchNumber,
          mapName: sortedRows[0]?.mapName ?? activeMapFallback,
          rows: sortedRows,
        };
      });

    return { matchPages: pages, recordedMatchCount: recordedCount };
  }, [results, cleanActiveMatch, activeMapFallback]);

  const totalPages = Math.max(1, matchPages.length);
  const currentPageIndex = Math.max(
    0,
    matchPages.findIndex((g) => g.matchNumber === cleanActiveMatch),
  );
  const currentGroup = matchPages[currentPageIndex] ?? {
    matchNumber: cleanActiveMatch,
    mapName: activeMapFallback,
    rows: [],
  };

  useEffect(() => {
    setJumpInput(String(currentPageIndex + 1));
    setRowPage(1);
  }, [currentPageIndex, cleanActiveMatch]);

  useEffect(() => {
    setRowPage(1);
  }, [rowsPerPage]);

  const totalRowPages = Math.max(1, Math.ceil(currentGroup.rows.length / rowsPerPage));
  const safeRowPage = Math.min(Math.max(1, rowPage), totalRowPages);

  const visibleRows = useMemo(() => {
    const start = (safeRowPage - 1) * rowsPerPage;
    return currentGroup.rows.slice(start, start + rowsPerPage);
  }, [currentGroup.rows, safeRowPage, rowsPerPage]);

  const rangeStart =
    currentGroup.rows.length === 0 ? 0 : (safeRowPage - 1) * rowsPerPage + 1;
  const rangeEnd = Math.min(safeRowPage * rowsPerPage, currentGroup.rows.length);

  const goToPageIndex = (nextIndex: number) => {
    const bounded = Math.min(Math.max(0, nextIndex), matchPages.length - 1);
    const target = matchPages[bounded];
    if (!target) return;
    onSelectMatchNumber(
      target.matchNumber,
      target.rows.length > 0 ? target.mapName : undefined,
    );
  };

  const commitJumpInput = () => {
    const parsed = Math.floor(Number(jumpInput));
    if (!Number.isFinite(parsed) || parsed < 1) {
      setJumpInput(String(currentPageIndex + 1));
      return;
    }
    if (parsed <= totalPages) {
      goToPageIndex(parsed - 1);
    } else {
      onSelectMatchNumber(parsed);
    }
  };

  const canPrev = currentPageIndex > 0;
  const canNext = currentPageIndex < totalPages - 1;

  const navBtnClass =
    'inline-flex items-center justify-center w-8 h-8 rounded-xl border border-[#8652F0]/25 dark:border-[#20D8CF]/25 bg-white dark:bg-[#0E1526] text-[#12161F] dark:text-[#E2E8F0] hover:border-[#8652F0] dark:hover:border-[#20D8CF] hover:bg-[#8652F0]/10 dark:hover:bg-[#20D8CF]/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0';

  return (
    <div className="lg:col-span-3 bg-white dark:bg-[#11182A] rounded-3xl p-5 sm:p-6 border border-[#8652F0]/20 dark:border-[#20D8CF]/20 shadow-[0_8px_28px_rgba(134,82,240,0.06)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.28)] flex flex-col gap-4 min-w-0">
      {/* Header + Active Match Badge */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 shrink-0">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Riwayat Skor {unitLabel} ({results.length})
            </h3>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#00B878]/12 dark:bg-[#00B878]/20 border border-[#00B878]/30 text-[11px] font-mono-tabular font-bold text-[#008C5B] dark:text-[#34D399] whitespace-nowrap">
              {recordedMatchCount} {unitLabel} Terisi
            </span>
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Periksa atau hapus entri jika terjadi kesalahan pengisian. Hanya menampilkan 1 {unitLabel.toLowerCase()} per halaman.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#8652F0]/14 via-[#20D8CF]/14 to-[#00B878]/14 dark:from-[#8652F0]/30 dark:via-[#20D8CF]/20 dark:to-[#00B878]/25 border border-[#8652F0]/30 dark:border-[#20D8CF]/35 text-xs font-bold text-[#723EE0] dark:text-[#20D8CF] whitespace-nowrap self-start shrink-0">
          <span className="w-2 h-2 rounded-full bg-[#00B878] shrink-0" />
          {unitLabel} #{currentGroup.matchNumber} • {currentGroup.mapName} —{' '}
          {currentGroup.rows.length} Tim
        </span>
      </div>

      {/* Locked-dimension table container (anti-melar) */}
      <div className="h-[360px] min-h-[360px] max-h-[360px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#8652F0]/22 dark:border-[#20D8CF]/22 bg-white dark:bg-[#101726]">
        <table className="w-full min-w-[600px] table-fixed text-left border-collapse text-xs">
          <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/25 dark:border-[#20D8CF]/25">
            <tr className="text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
              <th className="w-28 py-3 pl-4 pr-2">{unitLabel}</th>
              <th className="py-3 px-2">Tim</th>
              <th className="w-20 py-3 px-2 text-right whitespace-nowrap">Peringkat</th>
              <th className="w-16 py-3 px-2 text-right whitespace-nowrap">Posisi</th>
              <th className="w-14 py-3 px-2 text-right whitespace-nowrap">Kill</th>
              <th className="w-16 py-3 px-2 text-right whitespace-nowrap">Total</th>
              <th className="w-14 py-3 pl-2 pr-4 text-center whitespace-nowrap">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="py-24 px-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                >
                  <p className="font-semibold text-[#12161F] dark:text-[#E2E8F0] mb-1">
                    Belum ada entri untuk {unitLabel} #{currentGroup.matchNumber} ({currentGroup.mapName})
                  </p>
                  <p className="text-[11px]">
                    Simpan skor {shortGameName} melalui form di sebelah kiri agar tampil pada halaman ini.
                  </p>
                </td>
              </tr>
            ) : (
              visibleRows.map((r, idx) => {
                const rankClass =
                  r.placement === 1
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
                      className="py-3 pl-4 pr-2 font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate whitespace-nowrap"
                    >
                      #{r.matchNumber} · {r.mapName}
                    </td>
                    <td
                      title={r.teamName}
                      className="py-3 px-2 font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                    >
                      {r.teamName}
                    </td>
                    <td
                      className={`py-3 px-2 text-right font-mono-tabular whitespace-nowrap ${rankClass}`}
                    >
                      #{r.placement}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-tabular text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                      {r.placementPoints}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-tabular text-[#EA580C] dark:text-[#FB923C] font-semibold whitespace-nowrap">
                      {r.teamKills}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-tabular font-extrabold text-[#723EE0] dark:text-[#20D8CF] whitespace-nowrap">
                      {r.totalPoints}
                    </td>
                    <td className="py-3 pl-2 pr-4 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteResult(r)}
                        aria-label={`Hapus hasil ${r.teamName} pada ${unitLabel} #${r.matchNumber}`}
                        className="inline-flex items-center justify-center p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Pagination & Rows Per Page Bar */}
      <div className="ep-pagination-bar rounded-2xl border border-[#8652F0]/20 dark:border-[#20D8CF]/20 p-3 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Navigation << < Match [X] of [N] > >> + Refresh */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => goToPageIndex(0)}
              disabled={!canPrev}
              aria-label={`${unitLabel} pertama`}
              title={`${unitLabel} pertama`}
              className={navBtnClass}
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => goToPageIndex(currentPageIndex - 1)}
              disabled={!canPrev}
              aria-label={`${unitLabel} sebelumnya`}
              title={`${unitLabel} sebelumnya`}
              className={navBtnClass}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitJumpInput();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-xl border border-[#8652F0]/30 dark:border-[#20D8CF]/30 bg-white dark:bg-[#0E1526] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap"
            >
              <span className="text-[#64748B] dark:text-[#94A3B8]">{unitLabel}</span>
              <input
                type="number"
                min={1}
                max={99}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                onBlur={commitJumpInput}
                aria-label={`Lompat ke halaman ${unitLabel}`}
                className="w-11 h-6 rounded-lg bg-[#8652F0]/10 dark:bg-[#8652F0]/25 text-center font-mono-tabular font-bold text-[#723EE0] dark:text-[#C4B5FD] outline-none border border-transparent focus:border-[#00B878]"
              />
              <span className="text-[#64748B] dark:text-[#94A3B8] font-mono-tabular">
                of {totalPages}
              </span>
            </form>

            <button
              type="button"
              onClick={() => goToPageIndex(currentPageIndex + 1)}
              disabled={!canNext}
              aria-label={`${unitLabel} berikutnya`}
              title={`${unitLabel} berikutnya`}
              className={navBtnClass}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => goToPageIndex(totalPages - 1)}
              disabled={!canNext}
              aria-label={`${unitLabel} terakhir`}
              title={`${unitLabel} terakhir`}
              className={navBtnClass}
            >
              <ChevronsRight className="w-4 h-4" />
            </button>

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Muat ulang data dari Supabase"
                title="Muat ulang data dari Supabase"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-[#00B878]/35 bg-[#00B878]/10 hover:bg-[#00B878]/20 text-[#008C5B] dark:text-[#34D399] text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}
          </div>

          {/* Right: Quick match dropdown + Rows/Page selector */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={currentGroup.matchNumber}
              aria-label={`Pilih ${unitLabel} cepat`}
              onChange={(e) => {
                const chosen = Number(e.target.value);
                const page = matchPages.find((p) => p.matchNumber === chosen);
                onSelectMatchNumber(
                  chosen,
                  page && page.rows.length > 0 ? page.mapName : undefined,
                );
              }}
              className="h-8 max-w-[195px] px-2.5 rounded-xl border border-[#20D8CF]/40 dark:border-[#20D8CF]/35 bg-white dark:bg-[#0E1526] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0] cursor-pointer"
            >
              {matchPages.map((p) => (
                <option key={p.matchNumber} value={p.matchNumber}>
                  {unitLabel} #{p.matchNumber} • {p.mapName} ({p.rows.length} Tim)
                </option>
              ))}
            </select>

            <div className="inline-flex items-center gap-1.5">
              <label
                htmlFor="ep-scoring-rows-per-page"
                className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap"
              >
                Baris/Halaman:
              </label>
              <select
                id="ep-scoring-rows-per-page"
                value={rowsPerPage}
                onChange={(e) =>
                  setRowsPerPage(Number(e.target.value) as RowsPerPageOption)
                }
                className="h-8 px-2 rounded-xl border border-[#8652F0]/30 dark:border-[#8652F0]/40 bg-white dark:bg-[#0E1526] text-xs font-mono-tabular font-bold text-[#723EE0] dark:text-[#C4B5FD] outline-none focus:border-[#00B878] cursor-pointer"
              >
                {ROWS_PER_PAGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Row slice summary + intra-match pagination when teams > Baris/Halaman */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
          <span>
            {currentGroup.rows.length > 0
              ? `Menampilkan ${rangeStart}–${rangeEnd} dari ${currentGroup.rows.length} tim pada ${unitLabel} #${currentGroup.matchNumber}`
              : `${unitLabel} #${currentGroup.matchNumber} belum memiliki entri skor`}
          </span>

          {totalRowPages > 1 && (
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white dark:bg-[#0E1526] border border-[#00B878]/30 font-mono-tabular font-semibold text-[#008C5B] dark:text-[#34D399]">
              <button
                type="button"
                disabled={safeRowPage <= 1}
                onClick={() => setRowPage((p) => Math.max(1, p - 1))}
                className="px-1 disabled:opacity-40 cursor-pointer"
                aria-label="Halaman tim sebelumnya"
              >
                ‹
              </button>
              <span>
                Hal {safeRowPage}/{totalRowPages}
              </span>
              <button
                type="button"
                disabled={safeRowPage >= totalRowPages}
                onClick={() => setRowPage((p) => Math.min(totalRowPages, p + 1))}
                className="px-1 disabled:opacity-40 cursor-pointer"
                aria-label="Halaman tim berikutnya"
              >
                ›
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

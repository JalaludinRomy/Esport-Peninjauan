import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
} from 'lucide-react';

export interface MatchPaginationOption {
  matchNumber: number;
  mapName: string;
  teamCount: number;
}

export const MATCH_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
export type MatchPageSize = (typeof MATCH_PAGE_SIZE_OPTIONS)[number];

interface MatchPaginationBarProps {
  unitLabel: string;
  matches: MatchPaginationOption[];
  currentIndex: number;
  onSelectIndex: (index: number) => void;
  pageSize: MatchPageSize;
  onPageSizeChange: (size: MatchPageSize) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  rowPage?: number;
  totalRowPages?: number;
  onRowPageChange?: (page: number) => void;
}

export function MatchPaginationBar({
  unitLabel,
  matches,
  currentIndex,
  onSelectIndex,
  pageSize,
  onPageSizeChange,
  onRefresh,
  refreshing = false,
  rowPage = 1,
  totalRowPages = 1,
  onRowPageChange,
}: MatchPaginationBarProps) {
  const totalMatches = matches.length;
  const safeIndex =
    totalMatches > 0 ? Math.min(Math.max(0, currentIndex), totalMatches - 1) : 0;
  const canPrev = totalMatches > 1 && safeIndex > 0;
  const canNext = totalMatches > 1 && safeIndex < totalMatches - 1;

  const navBtnClass =
    'inline-flex items-center justify-center w-8 h-8 rounded-xl border border-[#8652F0]/25 dark:border-[#20D8CF]/25 bg-white dark:bg-[#0E1526] text-[#12161F] dark:text-[#E2E8F0] hover:border-[#8652F0] dark:hover:border-[#20D8CF] hover:bg-[#8652F0]/10 dark:hover:bg-[#20D8CF]/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0';

  return (
    <div className="ep-pagination-bar rounded-2xl border border-[#8652F0]/20 dark:border-[#20D8CF]/20 px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      {/* Left: Match step navigation << < Match [X] of Y > >> + Refresh */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectIndex(0)}
          disabled={!canPrev}
          aria-label={`${unitLabel} pertama`}
          title={`${unitLabel} pertama`}
          className={navBtnClass}
        >
          <ChevronsLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectIndex(safeIndex - 1)}
          disabled={!canPrev}
          aria-label={`${unitLabel} sebelumnya`}
          title={`${unitLabel} sebelumnya`}
          className={navBtnClass}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-xl border border-[#8652F0]/30 dark:border-[#20D8CF]/30 bg-white dark:bg-[#0E1526] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap">
          <span className="text-[#64748B] dark:text-[#94A3B8]">{unitLabel}</span>
          <input
            type="number"
            min={totalMatches > 0 ? 1 : 0}
            max={totalMatches}
            value={totalMatches > 0 ? safeIndex + 1 : 0}
            disabled={totalMatches === 0}
            aria-label={`Nomor halaman ${unitLabel}`}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (!Number.isFinite(parsed) || totalMatches === 0) return;
              const nextIdx = Math.min(Math.max(1, Math.floor(parsed)), totalMatches) - 1;
              onSelectIndex(nextIdx);
            }}
            className="w-11 h-6 rounded-lg bg-[#8652F0]/10 dark:bg-[#8652F0]/25 text-center font-mono-tabular font-bold text-[#723EE0] dark:text-[#C4B5FD] outline-none border border-transparent focus:border-[#00B878] disabled:opacity-50"
          />
          <span className="text-[#64748B] dark:text-[#94A3B8] font-mono-tabular">
            of {totalMatches}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelectIndex(safeIndex + 1)}
          disabled={!canNext}
          aria-label={`${unitLabel} berikutnya`}
          title={`${unitLabel} berikutnya`}
          className={navBtnClass}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onSelectIndex(totalMatches - 1)}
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
            aria-label="Muat ulang riwayat skor"
            title="Muat ulang data dari server"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-[#00B878]/35 bg-[#00B878]/10 hover:bg-[#00B878]/20 text-[#008C5B] dark:text-[#34D399] text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ml-1 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        )}
      </div>

      {/* Right: Dropdown Match + Optional intra-match page + Selector Baris/Halaman */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-2 min-w-0">
          <label
            htmlFor="ep-match-select"
            className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap"
          >
            Pilih {unitLabel}:
          </label>
          <select
            id="ep-match-select"
            value={totalMatches > 0 ? safeIndex : ''}
            disabled={totalMatches === 0}
            onChange={(e) => onSelectIndex(Number(e.target.value))}
            className="h-8 max-w-[230px] px-3 rounded-xl border border-[#20D8CF]/40 dark:border-[#20D8CF]/35 bg-white dark:bg-[#0E1526] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0] disabled:opacity-50 cursor-pointer"
          >
            {totalMatches === 0 ? (
              <option value="">Belum ada {unitLabel}</option>
            ) : (
              matches.map((m, idx) => (
                <option key={m.matchNumber} value={idx}>
                  {unitLabel} #{m.matchNumber} • {m.mapName} ({m.teamCount} Tim)
                </option>
              ))
            )}
          </select>
        </div>

        <div className="inline-flex items-center gap-1.5">
          <label
            htmlFor="ep-rows-per-page"
            className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap"
          >
            Baris/Halaman:
          </label>
          <select
            id="ep-rows-per-page"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value) as MatchPageSize)}
            className="h-8 px-2.5 rounded-xl border border-[#8652F0]/30 dark:border-[#8652F0]/40 bg-white dark:bg-[#0E1526] text-xs font-mono-tabular font-bold text-[#723EE0] dark:text-[#C4B5FD] outline-none focus:border-[#00B878] cursor-pointer"
          >
            {MATCH_PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {totalRowPages > 1 && onRowPageChange && (
          <div className="inline-flex items-center gap-1 px-2 h-8 rounded-xl bg-white dark:bg-[#0E1526] border border-[#00B878]/30 text-[11px] font-mono-tabular font-semibold text-[#008C5B] dark:text-[#34D399]">
            <button
              type="button"
              disabled={rowPage <= 1}
              onClick={() => onRowPageChange(rowPage - 1)}
              className="px-1 disabled:opacity-40 cursor-pointer"
              aria-label="Halaman baris sebelumnya"
            >
              ‹
            </button>
            <span>
              Hal {rowPage}/{totalRowPages}
            </span>
            <button
              type="button"
              disabled={rowPage >= totalRowPages}
              onClick={() => onRowPageChange(rowPage + 1)}
              className="px-1 disabled:opacity-40 cursor-pointer"
              aria-label="Halaman baris berikutnya"
            >
              ›
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

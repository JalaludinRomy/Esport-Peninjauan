interface RankChangeBadgeProps {
  delta?: number | null;
  previousRank?: number | null;
  compact?: boolean;
}

export function RankChangeBadge({
  delta,
  previousRank,
  compact = false,
}: RankChangeBadgeProps) {
  if (typeof delta === 'number' && delta > 0) {
    return (
      <span
        title={
          previousRank
            ? `Naik ${delta} peringkat (sebelumnya #${previousRank})`
            : `Naik ${delta} peringkat`
        }
        className={`inline-flex items-center justify-center gap-1 font-mono-tabular font-bold text-[#00A859] dark:text-[#4ADE80] ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        <span aria-hidden="true" className={compact ? 'text-[9px] leading-none' : 'text-[10px] leading-none'}>
          ▲
        </span>
        <span>+{delta}</span>
      </span>
    );
  }

  if (typeof delta === 'number' && delta < 0) {
    return (
      <span
        title={
          previousRank
            ? `Turun ${Math.abs(delta)} peringkat (sebelumnya #${previousRank})`
            : `Turun ${Math.abs(delta)} peringkat`
        }
        className={`inline-flex items-center justify-center gap-1 font-mono-tabular font-bold text-[#EF4444] dark:text-[#F87171] ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        <span aria-hidden="true" className={compact ? 'text-[9px] leading-none' : 'text-[10px] leading-none'}>
          ▼
        </span>
        <span>{delta}</span>
      </span>
    );
  }

  return (
    <span
      title={previousRank ? `Peringkat tetap (#${previousRank})` : 'Belum ada pembanding match sebelumnya'}
      className="inline-flex items-center justify-center font-mono-tabular font-semibold text-[#94A3B8] dark:text-[#64748B]"
    >
      —
    </span>
  );
}

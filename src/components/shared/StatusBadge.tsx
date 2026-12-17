import type { MatchStatus } from '../../types/database.ts';

interface StatusBadgeProps {
  status: MatchStatus;
}

const STATUS_STYLES: Record<
  MatchStatus,
  { bg: string; text: string; dot: string; label: string }
> = {
  DONE: {
    bg: 'bg-[#00B878]/12 dark:bg-[#00B878]/20',
    text: 'text-[#008C5B] dark:text-[#4ADE80]',
    dot: 'bg-[#00B878]',
    label: 'Selesai',
  },
  WAITING: {
    bg: 'bg-[#FEF7E6] dark:bg-[#F59E0B]/15',
    text: 'text-[#A16B0B] dark:text-[#FCD34D]',
    dot: 'bg-[#E5A93B]',
    label: 'Menunggu',
  },
  LIVE: {
    bg: 'bg-[#FDECEC] dark:bg-red-500/20',
    text: 'text-[#B93838] dark:text-red-300',
    dot: 'bg-[#E15B5B]',
    label: 'Berlangsung',
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.WAITING;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${style.bg} ${style.text}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}

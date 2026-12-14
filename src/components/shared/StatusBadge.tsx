import type { MatchStatus } from '../../types/database.ts';

interface StatusBadgeProps {
  status: MatchStatus;
}

const STATUS_STYLES: Record<
  MatchStatus,
  { bg: string; text: string; dot: string; label: string }
> = {
  DONE: {
    bg: 'bg-[#EFF6FF]',
    text: 'text-[#1D4ED8]',
    dot: 'bg-[#2563EB]',
    label: 'Done',
  },
  WAITING: {
    bg: 'bg-[#FEF7E6]',
    text: 'text-[#A16B0B]',
    dot: 'bg-[#E5A93B]',
    label: 'Waiting',
  },
  LIVE: {
    bg: 'bg-[#FDECEC]',
    text: 'text-[#B93838]',
    dot: 'bg-[#E15B5B]',
    label: 'Live',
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

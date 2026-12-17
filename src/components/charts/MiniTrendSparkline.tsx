interface MiniTrendSparklineProps {
  title: string;
  value: string;
  deltaLabel: string;
  points: number[];
}

export function MiniTrendSparkline({
  title,
  value,
  deltaLabel,
  points,
}: MiniTrendSparklineProps) {
  const safePoints = points.length >= 2 ? points : [12, 18, 16, 24, 29];
  const max = Math.max(...safePoints, 1);
  const min = Math.min(...safePoints, 0);
  const range = Math.max(1, max - min);

  const coords = safePoints.map((val, i) => {
    const x = (i / (safePoints.length - 1)) * 180;
    const y = 44 - ((val - min) / range) * 32;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const polyline = coords.join(' ');
  const area = `0,50 ${polyline} 180,50`;

  return (
    <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">{title}</p>
          <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] mt-1">
            {value}
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[#008C5B] dark:text-[#4ADE80] text-xs font-semibold whitespace-nowrap">
          {deltaLabel}
        </span>
      </div>

      <svg
        viewBox="0 0 180 50"
        className="w-full h-12 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="epTrendGrad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#8652F0" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#20D8CF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={area} fill="url(#epTrendGrad)" />
        <polyline
          fill="none"
          stroke="#8652F0"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
      </svg>
    </div>
  );
}

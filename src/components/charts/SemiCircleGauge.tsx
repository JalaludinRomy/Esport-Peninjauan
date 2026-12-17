interface SemiCircleGaugeProps {
  current: number;
  max: number;
  title: string;
  subtitle: string;
}

export function SemiCircleGauge({
  current,
  max,
  title,
  subtitle,
}: SemiCircleGaugeProps) {
  const safeMax = Math.max(1, max);
  const ratio = Math.min(1, Math.max(0, current / safeMax));
  const percentage = Math.round(ratio * 100);

  const radius = 68;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference * (1 - ratio);

  return (
    <div className="flex flex-col justify-between h-full">
      <div>
        <h3 className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9]">{title}</h3>
        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">{subtitle}</p>
      </div>

      <div className="relative flex flex-col items-center justify-center pt-3">
        <svg
          viewBox="0 0 180 105"
          className="w-44 h-28 overflow-visible"
          role="img"
          aria-label={`${title}: ${current} dari ${safeMax}`}
        >
          <defs>
            <linearGradient id="epSemiGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#8652F0" />
              <stop offset="55%" stopColor="#20D8CF" />
              <stop offset="100%" stopColor="#00B878" />
            </linearGradient>
          </defs>
          {/* Background Arc */}
          <path
            d="M 22 90 A 68 68 0 0 1 158 90"
            fill="none"
            className="stroke-[#E6EAF2] dark:stroke-[#1F273B]"
            strokeWidth="16"
            strokeLinecap="round"
          />
          {/* Progress Arc */}
          <path
            d="M 22 90 A 68 68 0 0 1 158 90"
            fill="none"
            stroke="url(#epSemiGaugeGrad)"
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-500 ease-out"
          />
        </svg>

        <div className="absolute bottom-1 text-center">
          <div className="text-2xl font-display font-extrabold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9]">
            {current}
            <span className="text-sm font-semibold text-[#64748B] dark:text-[#94A3B8]">/{safeMax}</span>
          </div>
          <p className="text-[11px] font-semibold text-[#00B878] dark:text-[#20D8CF]">
            {percentage}% Terisi
          </p>
        </div>
      </div>
    </div>
  );
}

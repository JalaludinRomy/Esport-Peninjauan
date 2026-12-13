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
        <h3 className="text-sm font-bold text-[#1A1D1F]">{title}</h3>
        <p className="text-xs text-[#6F767E] mt-0.5">{subtitle}</p>
      </div>

      <div className="relative flex flex-col items-center justify-center pt-3">
        <svg
          viewBox="0 0 180 105"
          className="w-44 h-28 overflow-visible"
          role="img"
          aria-label={`${title}: ${current} dari ${safeMax}`}
        >
          {/* Background Arc */}
          <path
            d="M 22 90 A 68 68 0 0 1 158 90"
            fill="none"
            stroke="#EAF0EC"
            strokeWidth="16"
            strokeLinecap="round"
          />
          {/* Progress Arc */}
          <path
            d="M 22 90 A 68 68 0 0 1 158 90"
            fill="none"
            stroke="#74C686"
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-500 ease-out"
          />
        </svg>

        <div className="absolute bottom-1 text-center">
          <div className="text-2xl font-display font-extrabold font-mono-tabular text-[#1A1D1F]">
            {current}
            <span className="text-sm font-semibold text-[#6F767E]">/{safeMax}</span>
          </div>
          <p className="text-[11px] font-semibold text-[#2D7A42]">
            {percentage}% Terisi
          </p>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';

export interface DotMatrixPoint {
  label: string;
  primaryValue: number; // Mint Green dots
  secondaryValue: number; // Slate Blue dots
}

interface DotMatrixChartProps {
  data: DotMatrixPoint[];
  primaryLabel: string;
  secondaryLabel: string;
}

export function DotMatrixChart({
  data,
  primaryLabel,
  secondaryLabel,
}: DotMatrixChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxDots = 8;
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.primaryValue, d.secondaryValue)),
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00B878]" aria-hidden="true" />
            <span>{primaryLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#8652F0]" aria-hidden="true" />
            <span>{secondaryLabel}</span>
          </span>
        </div>

        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="text-xs font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] font-semibold">
            {data[hoveredIdx].label}: {data[hoveredIdx].primaryValue} / {data[hoveredIdx].secondaryValue}
          </div>
        )}
      </div>

      <div className="grid grid-cols-6 gap-3 pt-2 items-end">
        {data.slice(0, 6).map((item, idx) => {
          const primaryFilled = Math.max(
            item.primaryValue > 0 ? 1 : 0,
            Math.round((item.primaryValue / maxVal) * maxDots),
          );
          const secondaryFilled = Math.max(
            item.secondaryValue > 0 ? 1 : 0,
            Math.round((item.secondaryValue / maxVal) * maxDots),
          );

          return (
            <div
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="flex flex-col items-center gap-2 p-1.5 rounded-2xl hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336] transition-colors cursor-default"
            >
              <div className="flex items-end gap-1.5 h-28">
                {/* Primary column (EP Green) */}
                <div className="flex flex-col-reverse gap-1">
                  {Array.from({ length: maxDots }).map((_, dotIdx) => (
                    <span
                      key={dotIdx}
                      className={`w-2.5 h-2.5 rounded-full transition-colors ${
                        dotIdx < primaryFilled
                          ? 'bg-[#00B878]'
                          : 'bg-[#E6EAF2] dark:bg-[#1F273B]'
                      }`}
                    />
                  ))}
                </div>
                {/* Secondary column (EP Purple) */}
                <div className="flex flex-col-reverse gap-1">
                  {Array.from({ length: maxDots }).map((_, dotIdx) => (
                    <span
                      key={dotIdx}
                      className={`w-2.5 h-2.5 rounded-full transition-colors ${
                        dotIdx < secondaryFilled
                          ? 'bg-[#8652F0]'
                          : 'bg-[#E6EAF2] dark:bg-[#1F273B]'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

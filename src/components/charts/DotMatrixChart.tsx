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
        <div className="flex items-center gap-4 text-xs text-[#6F767E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#74C686]" aria-hidden="true" />
            <span>{primaryLabel}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#426B82]" aria-hidden="true" />
            <span>{secondaryLabel}</span>
          </span>
        </div>

        {hoveredIdx !== null && data[hoveredIdx] && (
          <div className="text-xs font-mono-tabular text-[#1A1D1F] font-semibold">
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
              className="flex flex-col items-center gap-2 p-1.5 rounded-2xl hover:bg-[#F4F6F5] transition-colors cursor-default"
            >
              <div className="flex items-end gap-1.5 h-28">
                {/* Primary column (Mint Green) */}
                <div className="flex flex-col-reverse gap-1">
                  {Array.from({ length: maxDots }).map((_, dotIdx) => (
                    <span
                      key={dotIdx}
                      className={`w-2.5 h-2.5 rounded-full transition-colors ${
                        dotIdx < primaryFilled
                          ? 'bg-[#74C686]'
                          : 'bg-[#E9EFEA]'
                      }`}
                    />
                  ))}
                </div>
                {/* Secondary column (Slate Blue) */}
                <div className="flex flex-col-reverse gap-1">
                  {Array.from({ length: maxDots }).map((_, dotIdx) => (
                    <span
                      key={dotIdx}
                      className={`w-2.5 h-2.5 rounded-full transition-colors ${
                        dotIdx < secondaryFilled
                          ? 'bg-[#426B82]'
                          : 'bg-[#EAEFF2]'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <span className="text-[11px] font-medium text-[#6F767E] whitespace-nowrap">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

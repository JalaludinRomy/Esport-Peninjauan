import { useState } from 'react';

export interface VerticalBarItem {
  label: string;
  value: number;
  hint?: string;
}

interface VerticalBarStatProps {
  title: string;
  subtitle: string;
  items: VerticalBarItem[];
  unit: string;
}

export function VerticalBarStat({
  title,
  subtitle,
  items,
  unit,
}: VerticalBarStatProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#1A1D1F]">{title}</h3>
          <p className="text-xs text-[#6F767E] mt-0.5">{subtitle}</p>
        </div>
        {activeIdx !== null && items[activeIdx] && (
          <span className="text-xs font-mono-tabular font-semibold text-[#2D7A42] whitespace-nowrap">
            {items[activeIdx].value} {unit}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="h-28 flex items-center justify-center text-xs text-[#6F767E]">
          Belum ada data statistik
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-2.5 items-end pt-4 h-32">
          {items.slice(0, 5).map((item, idx) => {
            const pct = Math.max(14, Math.round((item.value / maxVal) * 100));
            const isTop = idx === 0;
            return (
              <div
                key={`${item.label}-${idx}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                className="flex flex-col items-center gap-1.5 h-full justify-end group"
                title={item.hint ?? `${item.label}: ${item.value} ${unit}`}
              >
                <span className="text-[11px] font-mono-tabular font-bold text-[#1A1D1F]">
                  {item.value}
                </span>
                <div className="w-full max-w-[28px] h-20 bg-[#EEF3F0] rounded-xl flex items-end overflow-hidden p-0.5">
                  <div
                    style={{ height: `${pct}%` }}
                    className={`w-full rounded-lg transition-all duration-300 ${
                      isTop
                        ? 'bg-[#74C686]'
                        : 'bg-[#9ED9AB] group-hover:bg-[#74C686]'
                    }`}
                  />
                </div>
                <span className="text-[10px] font-semibold text-[#6F767E] truncate max-w-full">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

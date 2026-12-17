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
          <h3 className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9]">{title}</h3>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">{subtitle}</p>
        </div>
        {activeIdx !== null && items[activeIdx] && (
          <span className="text-xs font-mono-tabular font-semibold text-[#00B878] dark:text-[#20D8CF] whitespace-nowrap">
            {items[activeIdx].value} {unit}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="h-28 flex items-center justify-center text-xs text-[#64748B] dark:text-[#94A3B8]">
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
                <span className="text-[11px] font-mono-tabular font-bold text-[#12161F] dark:text-[#F1F5F9]">
                  {item.value}
                </span>
                <div className="w-full max-w-[28px] h-20 bg-[#F4F5FA] dark:bg-[#1B2336] rounded-xl flex items-end overflow-hidden p-0.5">
                  <div
                    style={{ height: `${pct}%` }}
                    className={`w-full rounded-lg transition-all duration-300 ${
                      isTop
                        ? 'bg-gradient-to-t from-[#8652F0] to-[#20D8CF]'
                        : 'bg-[#8652F0]/45 group-hover:bg-[#00B878]'
                    }`}
                  />
                </div>
                <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate max-w-full">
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

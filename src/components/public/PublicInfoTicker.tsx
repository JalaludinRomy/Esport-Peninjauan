import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Radio } from 'lucide-react';

export interface TickerItem {
  id: string;
  tag: string;
  tagStyle: string;
  text: string;
}

interface PublicInfoTickerProps {
  items: TickerItem[];
}

export function PublicInfoTicker({ items }: PublicInfoTickerProps) {
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);

  // Max 2 crisp items per frame on desktop, 1 on mobile via CSS grid slicing
  const itemsPerFrame = 2;
  const totalPages = Math.max(1, Math.ceil(items.length / itemsPerFrame));

  useEffect(() => {
    setPage(0);
  }, [items.length]);

  useEffect(() => {
    if (paused || totalPages <= 1) return;
    const timer = window.setInterval(() => {
      setPage((prev) => (prev + 1) % totalPages);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused, totalPages]);

  if (items.length === 0) return null;

  const safePage = page % totalPages;
  const start = safePage * itemsPerFrame;
  const visibleSlice = items.slice(start, start + itemsPerFrame);

  return (
    <div
      aria-label="Informasi Live Turnamen"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative overflow-hidden rounded-2xl ep-bento-card flex items-stretch"
    >
      {/* Left Label Bar in EP Gradient */}
      <div className="z-10 px-3.5 py-2.5 bg-gradient-to-r from-[#1A1338] via-[#2B1D63] to-[#0E3A42] text-white text-[11px] font-display font-extrabold tracking-wide uppercase inline-flex items-center gap-2 shrink-0">
        <Radio className="w-3.5 h-3.5 text-[#50F020]" />
        <span className="whitespace-nowrap">Info Terkini</span>
      </div>

      {/* Center Content Frame with Soft Edge Gradient Fades */}
      <div className="relative flex-1 min-w-0 flex items-center px-3 sm:px-4 py-2 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-white dark:from-[#10192B] to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-white dark:from-[#10192B] to-transparent z-10"
        />

        <div
          key={`ticker-frame-${safePage}`}
          className="w-full min-w-0 grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-4 items-center transition-opacity duration-200"
        >
          {visibleSlice.map((item, idx) => (
            <div
              key={item.id}
              className={`min-w-0 items-center gap-2 ${
                idx === 1 ? 'hidden md:flex' : 'flex'
              }`}
            >
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide whitespace-nowrap shrink-0 ${item.tagStyle}`}
              >
                {item.tag}
              </span>
              <span
                title={item.text}
                className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate"
              >
                {item.text}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Compact Frame Switcher */}
      {totalPages > 1 && (
        <div className="z-10 flex items-center gap-1 pr-2.5 pl-1 shrink-0 bg-white/90 dark:bg-[#10192B]/90 border-l border-[#8652F0]/15 dark:border-[#20D8CF]/20">
          <button
            type="button"
            onClick={() => setPage((prev) => (prev - 1 + totalPages) % totalPages)}
            aria-label="Info sebelumnya"
            className="w-6 h-6 rounded-lg text-[#475569] dark:text-[#CBD5E1] hover:bg-[#8652F0]/12 dark:hover:bg-[#20D8CF]/15 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span className="hidden sm:inline text-[10px] font-mono-tabular font-bold text-[#64748B] dark:text-[#94A3B8] px-0.5 whitespace-nowrap">
            {safePage + 1}/{totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((prev) => (prev + 1) % totalPages)}
            aria-label="Info berikutnya"
            className="w-6 h-6 rounded-lg text-[#475569] dark:text-[#CBD5E1] hover:bg-[#8652F0]/12 dark:hover:bg-[#20D8CF]/15 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

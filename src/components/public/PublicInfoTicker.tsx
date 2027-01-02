import { Radio } from 'lucide-react';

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
  if (items.length === 0) return null;

  return (
    <div
      aria-label="Informasi Live Turnamen"
      className="relative overflow-hidden rounded-2xl ep-bento-card flex items-center"
    >
      <div className="z-10 px-3.5 py-2.5 bg-[#16142C] text-[#20D8CF] text-[11px] font-display font-extrabold tracking-wide uppercase inline-flex items-center gap-2 shrink-0">
        <Radio className="w-3.5 h-3.5 text-[#50F020]" />
        <span>Info Terkini</span>
      </div>
      <div className="flex-1 overflow-hidden py-2">
        <div className="animate-ep-marquee flex w-max items-center gap-6 px-4">
          {[...items, ...items].map((item, idx) => (
            <div
              key={`${item.id}-${idx}`}
              className="inline-flex items-center gap-2 shrink-0"
            >
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide ${item.tagStyle}`}
              >
                {item.tag}
              </span>
              <span className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                {item.text}
              </span>
              <span
                className="text-[#CBD5E1] dark:text-[#2C354A] pl-2"
                aria-hidden="true"
              >
                •
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

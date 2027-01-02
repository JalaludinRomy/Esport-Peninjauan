import { Activity, Award, Megaphone, Trophy } from 'lucide-react';
import type { ActivityFeedItem, Post, Season } from '../../types/database.ts';
import { parseTimestampMillis } from '../../lib/date.ts';

interface RightActivitySidebarProps {
  season?: Season | null;
  feedItems: ActivityFeedItem[];
  posts?: Post[];
  totalTeams?: number;
  leaderName?: string;
  leaderPointsLabel?: string;
  onPreviewSk?: (fileId: string) => void;
  onViewAllAnnouncements?: () => void;
}

function formatRelativeTime(ts: string | null | undefined): string {
  const millis = parseTimestampMillis(ts ?? null);
  if (!millis) return 'Baru saja';
  const diffMin = Math.max(0, Math.floor((Date.now() - millis) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  return new Date(millis).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
}

function classifyMainEvent(
  title: string,
): 'score' | 'mvp' | 'announcement' | 'routine' {
  const t = title.toLowerCase();
  if (t.includes('mvp')) return 'mvp';
  if (
    t.includes('wwcd') ||
    t.includes('booyah') ||
    t.includes('skor') ||
    t.includes('hasil') ||
    t.includes('match') ||
    t.includes('juara')
  ) {
    return 'score';
  }
  if (t.includes('pengumuman') || t.includes('jadwal') || t.includes('aturan')) {
    return 'announcement';
  }
  return 'routine';
}

export function RightActivitySidebar({
  feedItems,
  onViewAllAnnouncements,
}: RightActivitySidebarProps) {
  return (
    <aside className="flex flex-col gap-5 h-full min-h-0">
      {/* Aktivitas Terbaru (Minimalist Timeline — ikon hanya untuk event utama) */}
      <div className="ep-bento-card rounded-3xl p-5 flex flex-col gap-3.5 h-full min-h-0 overflow-hidden">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <h2 className="text-base font-display font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            Aktivitas Terbaru
          </h2>
          {onViewAllAnnouncements ? (
            <button
              type="button"
              onClick={onViewAllAnnouncements}
              className="text-xs font-bold text-[#6B35D9] dark:text-[#20D8CF] hover:underline cursor-pointer shrink-0"
            >
              Lihat Semua →
            </button>
          ) : (
            <span className="text-xs font-bold text-[#6B35D9] dark:text-[#20D8CF] tabular-nums">
              {feedItems.length} Entri
            </span>
          )}
        </div>

        <div className="flex-1 min-h-0 max-h-[260px] xl:max-h-none overflow-y-auto pr-1">
          {feedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-6 rounded-2xl bg-[#F3F5FC] dark:bg-[#16223A] border border-dashed border-[#8652F0]/28 dark:border-[#20D8CF]/28">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7B44EB]/18 to-[#20D8CF]/20 text-[#6B35D9] dark:text-[#20D8CF] flex items-center justify-center mb-3">
                <Activity className="w-5 h-5" />
              </div>
              <p className="text-xs font-display font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                Belum Ada Aktivitas Pertandingan
              </p>
              <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] mt-1 leading-relaxed max-w-[230px]">
                Riwayat WWCD/skor masuk, MVP baru, dan pengumuman resmi akan muncul otomatis di sini.
              </p>
            </div>
          ) : (
            <div className="relative pl-4 space-y-3 before:content-[''] before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-[2px] before:bg-gradient-to-b before:from-[#7B44EB]/35 before:via-[#20D8CF]/35 before:to-[#00B878]/35">
              {feedItems.slice(0, 10).map((item) => {
                const kind = classifyMainEvent(item.title);
                return (
                  <div
                    key={item.id}
                    className="relative flex items-start justify-between gap-3 pl-5"
                  >
                    {kind === 'score' ? (
                      <span
                        title="Skor / WWCD Masuk"
                        className="absolute -left-2 top-0.5 w-7 h-7 rounded-full flex items-center justify-center shadow-xs ring-4 ring-white dark:ring-[#10192B] shrink-0 bg-[#00B878] text-white"
                      >
                        <Trophy className="w-3.5 h-3.5" />
                      </span>
                    ) : kind === 'mvp' ? (
                      <span
                        title="MVP Baru"
                        className="absolute -left-2 top-0.5 w-7 h-7 rounded-full flex items-center justify-center shadow-xs ring-4 ring-white dark:ring-[#10192B] shrink-0 bg-[#7B44EB] text-white"
                      >
                        <Award className="w-3.5 h-3.5" />
                      </span>
                    ) : kind === 'announcement' ? (
                      <span
                        title="Pengumuman"
                        className="absolute -left-2 top-0.5 w-7 h-7 rounded-full flex items-center justify-center shadow-xs ring-4 ring-white dark:ring-[#10192B] shrink-0 bg-[#0EB8B0] text-white"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute left-[10px] top-2 w-2.5 h-2.5 rounded-full bg-[#CBD5E1] dark:bg-[#475569] ring-4 ring-white dark:ring-[#10192B]"
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <p
                        title={item.title}
                        className="text-xs font-bold text-[#0F172A] dark:text-[#F1F5F9] leading-snug line-clamp-1"
                      >
                        {item.title}
                      </p>
                      <p
                        title={item.subtitle}
                        className="text-[11px] text-[#475569] dark:text-[#94A3B8] mt-0.5 truncate"
                      >
                        {item.subtitle}
                      </p>
                    </div>

                    <span className="text-[10px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap shrink-0 pt-0.5">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

import { Activity, Bell, FileText, Megaphone, Trophy, Users } from 'lucide-react';
import type { ActivityFeedItem, Post, Season } from '../../types/database.ts';
import { parseTimestampMillis } from '../../lib/date.ts';

interface RightActivitySidebarProps {
  season: Season | null;
  feedItems: ActivityFeedItem[];
  posts?: Post[];
  totalTeams: number;
  leaderName: string;
  leaderPointsLabel: string;
  onPreviewSk: (fileId: string) => void;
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

const TIMELINE_NODE_COLORS = [
  'bg-[#8652F0] text-white',
  'bg-[#00B878] text-white',
  'bg-[#20D8CF] text-white',
  'bg-[#50F020] text-[#12161F]',
];

export function RightActivitySidebar({
  season,
  feedItems,
  posts = [],
  totalTeams,
  leaderName,
  leaderPointsLabel,
  onPreviewSk,
  onViewAllAnnouncements,
}: RightActivitySidebarProps) {
  const notifCount = posts.length + Math.min(feedItems.length, 3);

  return (
    <aside className="flex flex-col gap-5">
      {/* Aktivitas Terbaru (Timeline matching Master Design) */}
      <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
            Aktivitas Terbaru
          </h2>
          <span className="text-xs font-bold text-[#8652F0] dark:text-[#20D8CF] tabular-nums">
            {feedItems.length} Entri
          </span>
        </div>

        <div className="h-[290px] min-h-[290px] max-h-[290px] overflow-y-auto pr-1">
          {feedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-6 rounded-2xl bg-[#F4F5FA]/80 dark:bg-[#1B2336]/55 border border-dashed border-[#CBD5E1] dark:border-[#2C354A]">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#8652F0]/15 to-[#20D8CF]/20 text-[#8652F0] dark:text-[#20D8CF] flex items-center justify-center mb-3">
                <Activity className="w-5 h-5" />
              </div>
              <p className="text-xs font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Belum Ada Aktivitas Pertandingan
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed max-w-[230px]">
                Riwayat input skor, verifikasi tim, dan pembaruan bracket akan muncul otomatis di timeline ini.
              </p>
            </div>
          ) : (
            <div className="relative pl-4 space-y-4 before:content-[''] before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-[2px] before:bg-gradient-to-b before:from-[#8652F0]/35 before:via-[#20D8CF]/40 before:to-[#00B878]/35">
              {feedItems.slice(0, 8).map((item, idx) => {
                const nodeTone =
                  TIMELINE_NODE_COLORS[idx % TIMELINE_NODE_COLORS.length];
                const isTeamEvent = item.title.toLowerCase().includes('tim');
                return (
                  <div
                    key={item.id}
                    className="relative flex items-start justify-between gap-3 pl-5"
                  >
                    <span
                      className={`absolute -left-2 top-0.5 w-7 h-7 rounded-full flex items-center justify-center shadow-xs ring-4 ring-white dark:ring-[#121826] shrink-0 ${nodeTone}`}
                    >
                      {isTeamEvent ? (
                        <Users className="w-3.5 h-3.5" />
                      ) : (
                        <Trophy className="w-3.5 h-3.5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p
                        title={item.title}
                        className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] leading-snug line-clamp-1"
                      >
                        {item.title}
                      </p>
                      <p
                        title={item.subtitle}
                        className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate"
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

      {/* Notifikasi Card matching Master Design */}
      <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#8652F0] dark:text-[#C4B5FD]" />
            <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Notifikasi
            </h2>
            {notifCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold font-mono-tabular flex items-center justify-center">
                {notifCount > 9 ? '9+' : notifCount}
              </span>
            )}
          </div>
          {onViewAllAnnouncements && (
            <button
              type="button"
              onClick={onViewAllAnnouncements}
              className="text-xs font-bold text-[#8652F0] dark:text-[#20D8CF] hover:underline cursor-pointer shrink-0"
            >
              Lihat Semua →
            </button>
          )}
        </div>

        <div className="space-y-2.5 max-h-[190px] overflow-y-auto pr-1">
          {posts.length === 0 && feedItems.length === 0 ? (
            <div className="py-5 px-4 rounded-2xl bg-[#F4F5FA]/80 dark:bg-[#1B2336]/60 border border-dashed border-[#CBD5E1] dark:border-[#2C354A] text-center">
              <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Belum ada pengumuman atau notifikasi baru.
              </p>
            </div>
          ) : (
            <>
              {posts.slice(0, 2).map((p) => (
                <div
                  key={`notif-post-${p.id}`}
                  className="flex items-start justify-between gap-2.5 p-2.5 rounded-2xl bg-[#F4F5FA]/80 dark:bg-[#1B2336]/80"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#20D8CF]/15 text-[#0F9F97] dark:text-[#20D8CF] flex items-center justify-center shrink-0 mt-0.5">
                      <Megaphone className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                        {p.title}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {p.authorName} · {p.category}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] shrink-0">
                    {formatRelativeTime(p.createdAt)}
                  </span>
                </div>
              ))}
              {feedItems.slice(0, Math.max(0, 3 - posts.length)).map((item) => (
                <div
                  key={`notif-feed-${item.id}`}
                  className="flex items-start justify-between gap-2.5 p-2.5 rounded-2xl bg-[#F4F5FA]/80 dark:bg-[#1B2336]/80"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#8652F0]/15 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0 mt-0.5">
                      <Trophy className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] shrink-0">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {/* EP Gradient Arena Summary Card */}
      <div className="ep-hero-gradient text-white rounded-3xl p-5 space-y-4 border border-[#8652F0]/35 shadow-[0_12px_28px_rgba(134,82,240,0.18)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-white/75 tracking-wide">
              Total Hadiah Turnamen
            </p>
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#50F020] mt-0.5">
              {season?.prizePool ?? 'Rp 0'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-[#8652F0]/30 border border-[#20D8CF]/35 flex items-center justify-center text-[#20D8CF] shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/15">
          <div>
            <p className="text-[11px] text-white/70">Total Tim</p>
            <p className="text-base font-display font-bold font-mono-tabular mt-0.5">
              {totalTeams} Tim
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-white/70">Pemimpin Klasemen</p>
            <p className="text-xs font-bold truncate mt-1">{leaderName}</p>
            <p className="text-[11px] font-mono-tabular text-[#20D8CF] truncate">
              {leaderPointsLabel}
            </p>
          </div>
        </div>

        {season?.skFileId ? (
          <button
            type="button"
            onClick={() => onPreviewSk(season.skFileId!)}
            className="w-full py-2.5 px-4 rounded-full bg-[#00B878] hover:bg-[#00A56B] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
          >
            <FileText className="w-3.5 h-3.5" />
            Lihat SK Kepanitiaan Resmi
          </button>
        ) : (
          <div className="w-full py-2.5 px-4 rounded-full bg-white/10 text-white/85 text-xs font-medium text-center border border-white/15">
            {season
              ? `Periode ${season.startDate} s/d ${season.endDate}`
              : 'Menunggu Season Aktif'}
          </div>
        )}
      </div>
    </aside>
  );
}

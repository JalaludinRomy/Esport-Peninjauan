import { Activity, FileText, Trophy } from 'lucide-react';
import type { ActivityFeedItem, Season } from '../../types/database.ts';
import { parseTimestampMillis } from '../../lib/date.ts';
import { StatusBadge } from '../shared/StatusBadge.tsx';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';

interface RightActivitySidebarProps {
  season: Season | null;
  feedItems: ActivityFeedItem[];
  totalTeams: number;
  leaderName: string;
  leaderPointsLabel: string;
  onPreviewSk: (fileId: string) => void;
}

function formatRelativeTime(item: ActivityFeedItem): string {
  const millis = parseTimestampMillis(item.createdAt);
  if (!millis) return 'Baru saja';
  const diffMin = Math.max(0, Math.floor((Date.now() - millis) / 60000));
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  return new Date(millis).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
  });
}

export function RightActivitySidebar({
  season,
  feedItems,
  totalTeams,
  leaderName,
  leaderPointsLabel,
  onPreviewSk,
}: RightActivitySidebarProps) {
  return (
    <aside className="flex flex-col gap-5">
      {/* Live Match Feed */}
      <div className="bg-white dark:bg-[#121826] rounded-3xl p-5 sm:p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Aktivitas Terbaru
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Riwayat pembaruan skor &amp; tim
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#8652F0]/10 dark:bg-[#8652F0]/20 text-[11px] font-mono-tabular font-bold text-[#8652F0] dark:text-[#C4B5FD]">
            {feedItems.length} entri
          </span>
        </div>

        <div className="h-[300px] min-h-[300px] max-h-[300px] overflow-y-auto pr-1">
          {feedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-6 rounded-2xl bg-[#F4F5FA]/80 dark:bg-[#1B2336]/55 border border-dashed border-[#CBD5E1] dark:border-[#2C354A]">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#8652F0]/15 to-[#20D8CF]/20 text-[#8652F0] dark:text-[#20D8CF] flex items-center justify-center mb-3">
                <Activity className="w-5 h-5" />
              </div>
              <p className="text-xs font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Belum Ada Aktivitas Pertandingan
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-relaxed max-w-[230px]">
                Riwayat input skor, verifikasi tim, dan pembaruan bracket oleh panitia akan tampil otomatis di sini.
              </p>
              <span className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#2C354A] text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#20D8CF]" />
                Menunggu pembaruan turnamen
              </span>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9] dark:divide-[#1F273B]">
              {feedItems.slice(0, 10).map((item) => (
                <div
                  key={item.id}
                  className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <TeamAvatar
                      name={item.teamName}
                      crestUrl={item.crestUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p
                        title={item.title}
                        className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] leading-snug line-clamp-2"
                      >
                        {item.title}
                      </p>
                      <p
                        title={item.subtitle}
                        className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5 truncate"
                      >
                        {item.subtitle}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                        <span className="truncate">{item.actorRoleLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular shrink-0">
                          {formatRelativeTime(item)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* EP Gradient Arena Summary Card */}
      <div className="ep-hero-gradient text-white rounded-3xl p-6 space-y-5 border border-[#8652F0]/35 shadow-[0_12px_28px_rgba(134,82,240,0.18)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-white/75 tracking-wide">
              Total Hadiah Turnamen
            </p>
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#50F020] mt-1">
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
            <p className="text-lg font-display font-bold font-mono-tabular mt-0.5">
              {totalTeams} Tim
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-white/70">Pemimpin Klasemen</p>
            <p className="text-sm font-bold truncate mt-1">{leaderName}</p>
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

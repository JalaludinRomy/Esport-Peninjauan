import { FileText, Trophy } from 'lucide-react';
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
      {/* Live Match Feed (Locked height) */}
      <div className="bg-white dark:bg-[#131C26] rounded-3xl p-6 border border-[#E2E7EF] dark:border-[#243242] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Aktivitas Terbaru
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Riwayat pembaruan skor panitia
            </p>
          </div>
          <span className="text-xs font-mono-tabular font-semibold text-[#64748B] dark:text-[#94A3B8]">
            {feedItems.length} entri
          </span>
        </div>

        <div className="h-[300px] min-h-[300px] max-h-[300px] overflow-y-auto divide-y divide-[#F1F5F9] dark:divide-[#1E293B] pr-1">
          {feedItems.length === 0 ? (
            [1, 2, 3, 4].map((slotNo) => (
              <div
                key={`empty-feed-${slotNo}`}
                className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3 opacity-70"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#F1F4F8] dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                      {slotNo === 1
                        ? 'Belum ada aktivitas pertandingan'
                        : `Slot Aktivitas #${slotNo}`}
                    </p>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate">
                      Menunggu pembaruan skor panitia
                    </p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[#F1F4F8] dark:bg-[#1A2430] text-[10px] font-bold text-[#94A3B8] shrink-0">
                  MENUNGGU
                </span>
              </div>
            ))
          ) : (
            feedItems.slice(0, 10).map((item) => (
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
            ))
          )}
        </div>
      </div>

      {/* Dark Tri-Game Arena Summary Card */}
      <div className="bg-gradient-to-br from-[#12161F] via-[#162235] to-[#1E3A8A] text-white rounded-3xl p-6 space-y-5 border border-[#F2A900]/20">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-white/75 tracking-wide">
              Total Hadiah Turnamen
            </p>
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#F2A900] mt-1">
              {season?.prizePool ?? 'Rp 0'}
            </p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-[#F2A900]/15 border border-[#F2A900]/30 flex items-center justify-center text-[#F2A900] shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1 border-t border-white/15">
          <div>
            <p className="text-[11px] text-white/70">Total Tim</p>
            <p className="text-lg font-display font-bold font-mono-tabular mt-0.5">
              {totalTeams} Tim
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-white/70">Pemimpin Klasemen</p>
            <p className="text-sm font-bold truncate mt-1">{leaderName}</p>
            <p className="text-[11px] font-mono-tabular text-[#FACC15] truncate">
              {leaderPointsLabel}
            </p>
          </div>
        </div>

        {season?.skFileId ? (
          <button
            type="button"
            onClick={() => onPreviewSk(season.skFileId!)}
            className="w-full py-2.5 px-4 rounded-full bg-[#F2A900] hover:bg-[#D99700] text-[#12161F] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Lihat SK Kepanitiaan Resmi
          </button>
        ) : (
          <div className="w-full py-2.5 px-4 rounded-full bg-white/10 text-white/85 text-xs font-medium text-center">
            {season
              ? `Periode ${season.startDate} s/d ${season.endDate}`
              : 'Menunggu Season Aktif'}
          </div>
        )}
      </div>
    </aside>
  );
}

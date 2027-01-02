import { Archive, ArrowRight, Calendar, Clock3, MapPin } from 'lucide-react';
import type { GameSlug, Season, SiteSettings } from '../../types/database.ts';
import { GAME_META } from '../../lib/assets.ts';
import { FeaturedGameBannerArtwork } from '../shared/FeaturedGameBannerArtwork.tsx';

export interface NextMatchSummary {
  label: string;
  detail: string;
  scheduleLabel: string;
  isLive?: boolean;
}

interface PublicHeroCardProps {
  game: GameSlug;
  season: Season | null;
  siteSettings?: SiteSettings | null;
  teamsCount: number;
  maxSlots: number;
  slotFillPct: number;
  leaderName: string;
  leaderPointsLabel: string;
  nextMatch: NextMatchSummary;
  archivedSeason?: Season | null;
  canEditBanner?: boolean;
  onScrollToStandings: () => void;
  onOpenArchiveSeason?: (seasonId: string) => void;
}

export function PublicHeroCard({
  game,
  season,
  siteSettings,
  teamsCount,
  maxSlots,
  slotFillPct,
  leaderName,
  leaderPointsLabel,
  nextMatch,
  archivedSeason,
  canEditBanner = false,
  onScrollToStandings,
  onOpenArchiveSeason,
}: PublicHeroCardProps) {
  const gameMeta = GAME_META[game];
  const isArchived = season?.status === 'ARCHIVED';
  const dateRangeLabel = season
    ? `${season.startDate} – ${season.endDate}`
    : 'Jadwal menunggu rilis';

  return (
    <div className="ep-bento-card rounded-3xl p-4 sm:p-5 h-full flex flex-col justify-between gap-4">
      <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
        {/* Artwork Thumbnail Card (Customizable per game in Admin Settings or directly by Super Admin) */}
        <FeaturedGameBannerArtwork
          game={game}
          season={season}
          settings={siteSettings}
          minHeightClass="min-h-[224px] md:h-full"
          canEdit={canEditBanner}
        />

        {/* Unified Metadata, Single Labeled Quota Bar, and Primary CTA */}
        <div className="md:col-span-7 flex flex-col justify-between gap-3.5 min-w-0">
          <div className="space-y-2.5">
            {/* Consistent Season Status Badge + Date Range matching Dropdown */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  isArchived
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
                    : 'bg-[#00B878]/14 dark:bg-[#00B878]/24 text-[#007A50] dark:text-[#4ADE80] border-[#00B878]/35'
                }`}
              >
                {isArchived ? 'Arsip Season' : 'Season Aktif'}
              </span>

              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold font-mono-tabular text-[#475569] dark:text-[#CBD5E1]">
                <Calendar className="w-3.5 h-3.5 text-[#7B44EB] dark:text-[#20D8CF] shrink-0" />
                <span>{dateRangeLabel}</span>
              </span>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-display font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug text-balance">
                {season ? season.name : `${gameMeta.name} — Season Terbaru`}
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-1">
                Pemimpin sementara:{' '}
                <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                  {leaderName}
                </strong>{' '}
                <span className="font-mono-tabular font-bold text-[#008A5B] dark:text-[#4ADE80]">
                  ({leaderPointsLabel})
                </span>
              </p>
            </div>
          </div>

          {/* Single Unified Team Quota Progress Bar (eliminates duplicate count pills) */}
          <div className="space-y-1.5 p-3 rounded-2xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/18 dark:border-[#20D8CF]/22">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#334155] dark:text-[#E2E8F0]">
                Kuota Tim Terdaftar
              </span>
              <span className="font-mono-tabular font-extrabold text-[#6B35D9] dark:text-[#20D8CF]">
                {teamsCount}/{maxSlots} Tim · {slotFillPct}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white dark:bg-[#0D1424] border border-[#8652F0]/15 dark:border-[#20D8CF]/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#7B44EB] via-[#20D8CF] to-[#00B878] transition-all duration-300"
                style={{ width: `${teamsCount === 0 ? 0 : Math.max(6, slotFillPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#475569] dark:text-[#94A3B8]">
              <span>Hadiah resmi</span>
              <span className="font-mono-tabular font-bold text-[#007A50] dark:text-[#4ADE80]">
                {season?.prizePool ?? 'Menunggu Season'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onScrollToStandings}
            className="w-full py-2.5 px-5 rounded-xl ep-btn-gradient text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <span>
              {game === 'ml'
                ? 'Lihat Detail Bracket & Hasil'
                : 'Lihat Detail Klasemen Turnamen'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Next Match & Archive Season Strip */}
      <div className="mt-auto pt-3 border-t border-[#8652F0]/18 dark:border-[#20D8CF]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${
              nextMatch.isLive
                ? 'bg-[#00B878] text-white'
                : 'bg-[#7B44EB]/14 dark:bg-[#8652F0]/28 text-[#6B35D9] dark:text-[#DDD6FE]'
            }`}
          >
            {nextMatch.isLive ? 'Sedang Live' : 'Next Match'}
          </span>
          <span className="font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate">
            {nextMatch.label}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#475569] dark:text-[#CBD5E1] shrink-0">
            <MapPin className="w-3 h-3 text-[#0EB8B0] dark:text-[#20D8CF]" />
            {nextMatch.detail}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[#475569] dark:text-[#CBD5E1] shrink-0">
            <Clock3 className="w-3 h-3 text-[#7B44EB] dark:text-[#C4B5FD]" />
            {nextMatch.scheduleLabel}
          </span>
        </div>

        {archivedSeason && onOpenArchiveSeason && (
          <button
            type="button"
            onClick={() => onOpenArchiveSeason(archivedSeason.id)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#6B35D9] dark:text-[#20D8CF] hover:underline shrink-0 cursor-pointer w-fit"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Arsip: {archivedSeason.name}</span>
          </button>
        )}
      </div>
    </div>
  );
}

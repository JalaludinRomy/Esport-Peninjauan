import { useMemo } from 'react';
import { Award, Crosshair, Trophy } from 'lucide-react';
import type { GameSlug, RankedPlayer, Team } from '../../types/database.ts';
import type { MlMvpRow } from '../../lib/scoring.ts';
import { PlayerAvatar } from '../shared/PlayerAvatar.tsx';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';

interface MvpHighlightCardProps {
  game: GameSlug;
  brMvps: RankedPlayer[];
  mlMvps: MlMvpRow[];
  teams: Team[];
  onViewAll?: () => void;
  className?: string;
}

export function MvpHighlightCard({
  game,
  brMvps,
  mlMvps,
  teams,
  onViewAll,
  className = '',
}: MvpHighlightCardProps) {
  const teamById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const items = useMemo(() => {
    if (game === 'ml') {
      return mlMvps.slice(0, 3).map((pl, idx) => {
        const team = teamById.get(pl.teamId);
        return {
          id: pl.id,
          rank: idx + 1,
          nickname: pl.nickname,
          photoUrl: pl.photoUrl,
          photoFileId: pl.photoFileId,
          teamName: pl.teamName,
          teamTag: team?.shortTag,
          teamCrestUrl: team?.crestUrl,
          primaryValue: `${pl.mvpCount} MVP`,
          secondaryMeta: `${pl.teamWins} Win · ${pl.matchesPlayed} Match`,
        };
      });
    }
    return brMvps.slice(0, 3).map((pl, idx) => {
      const team = teamById.get(pl.teamId);
      return {
        id: pl.id,
        rank: idx + 1,
        nickname: pl.nickname,
        photoUrl: pl.photoUrl,
        photoFileId: pl.photoFileId,
        teamName: pl.teamName,
        teamTag: team?.shortTag,
        teamCrestUrl: team?.crestUrl,
        primaryValue: `${pl.totalKills} Kills`,
        secondaryMeta: `${pl.matchesPlayed} Match · Avg ${pl.avgKills}/m`,
      };
    });
  }, [game, brMvps, mlMvps, teamById]);

  const leader = items[0] ?? null;
  const runnersUp = items.slice(1, 3);

  return (
    <div className={`ep-bento-card rounded-3xl p-5 flex flex-col justify-between gap-3 min-w-0 h-full ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Award className="w-4 h-4 text-[#7B44EB] dark:text-[#20D8CF] shrink-0" />
          <h3 className="text-sm font-display font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
            Sorotan MVP
          </h3>
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs font-bold text-[#6B35D9] dark:text-[#20D8CF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lihat Semua →
          </button>
        )}
      </div>

      {!leader ? (
        <div className="flex-1 flex flex-col justify-between gap-2.5">
          {[1, 2, 3].map((slotNo) => (
            <div
              key={slotNo}
              className="p-3 rounded-2xl bg-[#F3F5FC] dark:bg-[#16223A] border border-dashed border-[#8652F0]/28 dark:border-[#20D8CF]/28 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/20 text-[11px] font-bold font-mono-tabular text-[#64748B] flex items-center justify-center shrink-0">
                  #{slotNo}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#475569] dark:text-[#CBD5E1] truncate">
                    Slot MVP #{slotNo}
                  </p>
                  <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                    Menunggu data pertandingan
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono-tabular font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {game === 'ml' ? '0 MVP' : '0 Kills'}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-2.5">
          {/* Featured #1 MVP Spotlight with Player Photo & Team Crest */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#7B44EB]/12 via-[#20D8CF]/10 to-[#00B878]/14 dark:from-[#8652F0]/26 dark:via-[#20D8CF]/16 dark:to-[#00B878]/20 border border-[#7B44EB]/30 dark:border-[#20D8CF]/35 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <PlayerAvatar
                  nickname={leader.nickname}
                  photoUrl={leader.photoUrl}
                  photoFileId={leader.photoFileId}
                  size="lg"
                />
                <span className="absolute -bottom-1 -right-1 rounded-lg bg-white dark:bg-[#0D1424] p-0.5 shadow-sm border border-[#8652F0]/25">
                  <TeamAvatar
                    name={leader.teamName}
                    shortTag={leader.teamTag}
                    crestUrl={leader.teamCrestUrl}
                    size="sm"
                  />
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6B35D9] dark:text-[#20D8CF]">
                  MVP #1 Sementara
                </p>
                <p
                  title={leader.nickname}
                  className="text-sm font-display font-extrabold text-[#0F172A] dark:text-white truncate"
                >
                  {leader.nickname}
                </p>
                <p className="text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1] truncate">
                  {leader.teamName}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#00B878] text-white font-mono-tabular text-xs font-extrabold shadow-xs">
                {game === 'ml' ? (
                  <Trophy className="w-3 h-3" />
                ) : (
                  <Crosshair className="w-3 h-3" />
                )}
                {leader.primaryValue}
              </span>
              <p className="text-[10px] font-mono-tabular font-semibold text-[#475569] dark:text-[#CBD5E1] mt-1">
                {leader.secondaryMeta}
              </p>
            </div>
          </div>

          {/* Runners-Up #2 and #3 */}
          {runnersUp.map((pl) => (
            <div
              key={pl.id}
              className="p-2.5 rounded-2xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/18 dark:border-[#20D8CF]/22 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-[#7B44EB]/15 dark:bg-[#8652F0]/28 text-[#6B35D9] dark:text-[#C4B5FD] text-[10px] font-extrabold font-mono-tabular flex items-center justify-center shrink-0">
                  #{pl.rank}
                </span>
                <PlayerAvatar
                  nickname={pl.nickname}
                  photoUrl={pl.photoUrl}
                  photoFileId={pl.photoFileId}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                    {pl.nickname}
                  </p>
                  <p className="text-[10px] text-[#475569] dark:text-[#94A3B8] truncate">
                    {pl.teamName} · {pl.secondaryMeta}
                  </p>
                </div>
              </div>

              <span className="text-xs font-mono-tabular font-extrabold text-[#007A50] dark:text-[#4ADE80] shrink-0">
                {pl.primaryValue}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Award, Crosshair, Search } from 'lucide-react';
import type { Player, TeamStandingRow } from '../../types/database.ts';
import { PlayerAvatar } from '../shared/PlayerAvatar.tsx';
import { GameLogo } from '../shared/GameLogo.tsx';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';

interface LeaderboardTableProps {
  game: 'pubgm' | 'ff';
  standings: TeamStandingRow[];
  players: Player[];
  winLabel: string;
}

export function LeaderboardTable({
  game,
  standings,
  players,
  winLabel,
}: LeaderboardTableProps) {
  const [search, setSearch] = useState('');

  const filteredStandings = standings.filter(
    (s) =>
      s.teamName.toLowerCase().includes(search.toLowerCase()) ||
      s.shortTag.toLowerCase().includes(search.toLowerCase()),
  );

  const topMvps = [...players]
    .filter((p) => p.game === game)
    .sort((a, b) => b.totalKills - a.totalKills)
    .slice(0, 6);

  const isPubgm = game === 'pubgm';
  const rank1Badge = isPubgm
    ? 'bg-[#181A1F] text-[#F2A900] border border-[#F2A900]/40'
    : 'bg-[#EA580C] text-white';
  const top3Badge = isPubgm
    ? 'bg-[#FEF3C7] text-[#92400E]'
    : 'bg-[#FFEDD5] text-[#9A3412]';
  const accentText = isPubgm ? 'text-[#B45309]' : 'text-[#EA580C]';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      {/* Main Team Standings Table */}
      <div className="xl:col-span-2 bg-white rounded-3xl p-6 border border-[#E2E7EF] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <GameLogo game={game} size="lg" />
            <div>
              <h2 className="text-base font-display font-bold text-[#12161F]">
                Klasemen Tim Real-Time
              </h2>
              <p className="text-xs text-[#64748B]">
                Total Poin = Placement Point + Kill Tim ({winLabel} tie-breaker)
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama tim..."
              className="w-full pl-9 pr-3.5 py-2 rounded-full bg-[#F1F4F8] border border-transparent focus:border-[#1D4ED8] focus:bg-white text-xs text-[#12161F] outline-none transition-colors"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E7EF] text-[11px] font-semibold text-[#64748B]">
                <th className="py-2.5 pr-3">Rank</th>
                <th className="py-2.5 px-3">Tim</th>
                <th className="py-2.5 px-3 text-right">Match</th>
                <th className="py-2.5 px-3 text-right">{winLabel}</th>
                <th className="py-2.5 px-3 text-right">Place Pts</th>
                <th className="py-2.5 px-3 text-right">Kill Pts</th>
                <th className="py-2.5 pl-3 text-right">Total Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-xs">
              {filteredStandings.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-[#64748B]"
                  >
                    Belum ada hasil pertandingan yang tercatat.
                  </td>
                </tr>
              ) : (
                filteredStandings.map((row) => {
                  const isTop3 = row.rank <= 3;
                  return (
                    <tr
                      key={row.teamId}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="py-3 pr-3 font-mono-tabular font-bold">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] ${
                            row.rank === 1
                              ? rank1Badge
                              : isTop3
                                ? top3Badge
                                : 'bg-[#F1F4F8] text-[#64748B]'
                          }`}
                        >
                          {row.rank}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <TeamAvatar
                            name={row.teamName}
                            shortTag={row.shortTag}
                            crestUrl={row.crestUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-[#12161F] truncate">
                              {row.teamName}
                            </p>
                            <p className="text-[11px] text-[#64748B] font-mono-tabular">
                              {row.shortTag}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-[#64748B]">
                        {row.matchesPlayed}
                      </td>
                      <td className={`py-3 px-3 text-right font-mono-tabular font-semibold ${accentText}`}>
                        {row.winsCount}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-[#12161F]">
                        {row.placementPoints}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular text-[#1D4ED8] font-semibold">
                        {row.killPoints}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono-tabular font-extrabold text-sm text-[#12161F]">
                        {row.totalPoints}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top MVP / Kill Individu Card */}
      <div className="bg-white rounded-3xl p-6 border border-[#E2E7EF] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-display font-bold text-[#12161F]">
              Top MVP Individu
            </h2>
            <p className="text-xs text-[#64748B]">
              Eliminasi terbanyak Season ini
            </p>
          </div>
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${top3Badge}`}>
            <Award className="w-4 h-4" />
          </div>
        </div>

        <div className="divide-y divide-[#F1F5F9]">
          {topMvps.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B]">
              Belum ada data kill pemain individu.
            </div>
          ) : (
            topMvps.map((player, index) => (
              <div
                key={player.id}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-lg font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 ${
                      index === 0
                        ? rank1Badge
                        : 'bg-[#F1F4F8] text-[#64748B]'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <PlayerAvatar
                    nickname={player.nickname}
                    photoUrl={player.photoUrl}
                    photoFileId={player.photoFileId}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#12161F] truncate">
                      {player.nickname}
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate">
                      {player.teamName} · {player.roleInTeam}
                    </p>
                  </div>
                </div>

                <div className={`flex items-center gap-1.5 font-mono-tabular text-xs font-bold shrink-0 ${accentText}`}>
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>{player.totalKills}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

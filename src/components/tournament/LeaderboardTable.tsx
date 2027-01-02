import { useState } from 'react';
import { Award, Crosshair, Search } from 'lucide-react';
import type { Player, TeamStandingRow } from '../../types/database.ts';
import { rankMvpPlayers } from '../../lib/scoring.ts';
import { PlayerAvatar } from '../shared/PlayerAvatar.tsx';
import { GameLogo } from '../shared/GameLogo.tsx';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';
import { RankChangeBadge } from '../shared/RankChangeBadge.tsx';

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

  const topMvps = rankMvpPlayers(
    players.filter((p) => p.game === game),
    standings,
  ).slice(0, 10);

  const isPubgm = game === 'pubgm';
  const rank1Badge = 'bg-[#00C853] text-white shadow-[0_2px_8px_rgba(0,200,83,0.28)]';
  const otherRankBadge =
    'bg-[#EEF2F9] dark:bg-[#1B263F] text-[#334155] dark:text-[#CBD5E1]';
  const mvpRank1Badge = isPubgm
    ? 'bg-[#181A1F] text-[#F2A900] border border-[#F2A900]/40'
    : 'bg-[#EA580C] text-white';
  const top3Badge = isPubgm
    ? 'bg-[#FEF3C7] dark:bg-[#F2A900]/20 text-[#92400E] dark:text-[#FCD34D]'
    : 'bg-[#FFEDD5] dark:bg-[#EA580C]/20 text-[#9A3412] dark:text-[#FDBA74]';
  const accentText = isPubgm
    ? 'text-[#B45309] dark:text-[#FBBF24]'
    : 'text-[#EA580C] dark:text-[#FB923C]';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-stretch">
      {/* Main Team Standings Table (Locked Dimensions for Bento Grid Stability) */}
      <div className="xl:col-span-2 bg-white dark:bg-[#101829] rounded-3xl p-6 border border-[#8652F0]/25 dark:border-[#20D8CF]/28 shadow-[0_8px_28px_rgba(18,22,31,0.06)] flex flex-col gap-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <GameLogo game={game} size="lg" />
            <div className="min-w-0">
              <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                Klasemen Tim
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                Aturan Anti-Seri: Total Poin · {winLabel} · Placement · Eliminasi · Perubahan vs match sebelumnya
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama tim..."
              className="w-full pl-9 pr-3.5 py-2 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-xs text-[#12161F] dark:text-[#F1F5F9] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] outline-none transition-colors"
            />
          </div>
        </div>

        {/* Fixed-height, table-fixed container with sticky header */}
        <div className="h-[420px] min-h-[420px] max-h-[420px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#8652F0]/22 dark:border-[#20D8CF]/28 relative">
          <table className="w-full min-w-[660px] table-fixed text-left border-collapse">
            <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/22 dark:border-[#20D8CF]/28">
              <tr className="text-xs font-semibold text-[#334155] dark:text-[#E2E8F0]">
                <th className="w-14 py-3 pl-4 pr-2 text-center">#</th>
                <th className="w-[230px] py-3 px-3">Tim</th>
                <th className="w-16 py-3 px-2 text-center">Match</th>
                <th className="w-24 py-3 px-2 text-center">Placement</th>
                <th className="w-24 py-3 px-2 text-center">Eliminasi</th>
                <th className="w-24 py-3 px-2 text-center">Total Poin</th>
                <th className="w-24 py-3 pl-2 pr-4 text-center">Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#20D8CF]/14 text-[13px]">
              {filteredStandings.length === 0 ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr
                    key={`empty-standing-${idx}`}
                    className="text-[#94A3B8] dark:text-[#64748B]"
                  >
                    <td className="py-3 pl-4 pr-2 text-center font-mono-tabular font-bold">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs bg-[#EEF2F9] dark:bg-[#1B263F] text-[#94A3B8] dark:text-[#64748B]">
                        {idx + 1}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] shrink-0" />
                        <p className="font-semibold truncate">
                          {idx === 0
                            ? search.trim()
                              ? 'Tidak ada tim yang cocok'
                              : 'Menunggu input skor tim'
                            : '—'}
                        </p>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center font-mono-tabular">0</td>
                    <td className="py-3 px-2 text-center font-mono-tabular">0</td>
                    <td className="py-3 px-2 text-center font-mono-tabular">0</td>
                    <td className="py-3 px-2 text-center font-mono-tabular font-bold">
                      0
                    </td>
                    <td className="py-3 pl-2 pr-4 text-center">
                      <RankChangeBadge delta={0} />
                    </td>
                  </tr>
                ))
              ) : (
                filteredStandings.map((row, idx) => (
                  <tr
                    key={row.teamId}
                    className={`transition-colors hover:bg-[#8652F0]/8 dark:hover:bg-[#20D8CF]/10 ${
                      idx % 2 === 1
                        ? 'bg-[#8652F0]/[0.025] dark:bg-[#20D8CF]/[0.035]'
                        : 'bg-white dark:bg-transparent'
                    }`}
                  >
                    <td className="py-3 pl-4 pr-2 text-center font-mono-tabular font-bold">
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-extrabold ${
                          row.rank === 1 ? rank1Badge : otherRankBadge
                        }`}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <TeamAvatar
                          name={row.teamName}
                          shortTag={row.shortTag}
                          crestUrl={row.crestUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            title={`${row.teamName}${row.winsCount > 0 ? ` • ${row.winsCount} ${winLabel}` : ''}`}
                            className="font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                          >
                            {row.teamName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center font-mono-tabular font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {row.matchesPlayed}
                    </td>
                    <td className="py-3 px-2 text-center font-mono-tabular font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {row.placementPoints}
                    </td>
                    <td className="py-3 px-2 text-center font-mono-tabular font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                      {row.killPoints}
                    </td>
                    <td className="py-3 px-2 text-center font-mono-tabular font-extrabold text-sm text-[#0F172A] dark:text-white">
                      {row.totalPoints}
                    </td>
                    <td className="py-3 pl-2 pr-4 text-center">
                      <RankChangeBadge
                        delta={row.rankDelta}
                        previousRank={row.previousRank}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top MVP / Kill Individu Card (Locked Height) */}
      <div className="bg-white dark:bg-[#101829] rounded-3xl p-6 border border-[#8652F0]/25 dark:border-[#20D8CF]/28 shadow-[0_8px_28px_rgba(18,22,31,0.06)] flex flex-col gap-4 min-w-0">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
              Peringkat MVP Pemain
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
              Eliminasi terbanyak Season ini
            </p>
          </div>
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${top3Badge}`}
          >
            <Award className="w-4 h-4" />
          </div>
        </div>

        <div className="h-[420px] min-h-[420px] max-h-[420px] overflow-y-auto divide-y divide-[#EEF2F6] dark:divide-[#1F273B] pr-1">
          {topMvps.length === 0 ? (
            Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={`empty-mvp-${idx}`}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-[#94A3B8] dark:text-[#64748B]"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 bg-[#F4F5FA] dark:bg-[#1B2336]">
                    {idx + 1}
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">
                      {idx === 0 ? 'Menunggu data pemain' : '—'}
                    </p>
                    <p className="text-[11px] truncate">Slot MVP #{idx + 1}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 font-mono-tabular text-xs font-bold shrink-0">
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>0</span>
                </div>
              </div>
            ))
          ) : (
            topMvps.map((player) => (
              <div
                key={player.id}
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-6 h-6 rounded-lg font-mono-tabular text-[11px] font-bold flex items-center justify-center shrink-0 ${
                      player.mvpRank === 1
                        ? mvpRank1Badge
                        : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    {player.mvpRank}
                  </span>
                  <PlayerAvatar
                    nickname={player.nickname}
                    photoUrl={player.photoUrl}
                    photoFileId={player.photoFileId}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      title={player.nickname}
                      className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                    >
                      {player.nickname}
                    </p>
                    <p
                      title={`${player.teamName} · ${player.roleInTeam} · Avg ${player.avgKills}/match`}
                      className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate"
                    >
                      {player.teamName} · {player.matchesPlayed > 0 ? `Avg ${player.avgKills}/m` : player.roleInTeam}
                    </p>
                  </div>
                </div>

                <div
                  className={`flex items-center gap-1.5 font-mono-tabular text-xs font-bold shrink-0 ${accentText}`}
                >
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

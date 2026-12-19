import { useMemo, useState } from 'react';
import { Award, Search, Trophy } from 'lucide-react';
import type { MlBracketMatch, Player, Team } from '../../types/database.ts';
import { rankMlMvpPlayers } from '../../lib/scoring.ts';
import { GameLogo } from '../shared/GameLogo.tsx';
import { PlayerAvatar } from '../shared/PlayerAvatar.tsx';

interface MlMvpTableProps {
  matches: MlBracketMatch[];
  players: Player[];
  teams: Team[];
}

export function MlMvpTable({ matches, players, teams }: MlMvpTableProps) {
  const [search, setSearch] = useState('');

  const rankedMvps = useMemo(
    () => rankMlMvpPlayers(players, matches, teams),
    [players, matches, teams],
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rankedMvps;
    return rankedMvps.filter(
      (r) =>
        r.nickname.toLowerCase().includes(q) ||
        r.teamName.toLowerCase().includes(q) ||
        r.roleInTeam.toLowerCase().includes(q),
    );
  }, [rankedMvps, search]);

  const totalAwards = useMemo(
    () => rankedMvps.reduce((acc, r) => acc + r.mvpCount, 0),
    [rankedMvps],
  );

  return (
    <div className="bg-white dark:bg-[#11182A] rounded-3xl p-6 border border-[#8652F0]/20 dark:border-[#20D8CF]/20 shadow-[0_6px_24px_rgba(134,82,240,0.05)] flex flex-col gap-4 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <GameLogo game="ml" size="lg" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                Tabel Peringkat MVP — Mobile Legends
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#8652F0]/12 dark:bg-[#8652F0]/25 text-[#8652F0] dark:text-[#C4B5FD] text-[11px] font-bold font-mono-tabular">
                <Trophy className="w-3 h-3" />
                {totalAwards} Gelar MVP
              </span>
            </div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
              Diurutkan berdasarkan perolehan Match MVP Bracket, kemenangan tim, dan daftar pemain aktif
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-56 shrink-0">
          <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pemain / tim ML..."
            className="w-full pl-9 pr-3.5 py-2 rounded-full bg-[#F4F5FA] dark:bg-[#18233C] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#11182A] text-xs text-[#12161F] dark:text-[#F1F5F9] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] outline-none transition-colors"
          />
        </div>
      </div>

      <div className="h-[380px] min-h-[380px] max-h-[380px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#8652F0]/22 dark:border-[#20D8CF]/22 bg-white dark:bg-[#101726] relative">
        <table className="w-full min-w-[680px] table-fixed text-left border-collapse">
          <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/25 dark:border-[#20D8CF]/25">
            <tr className="text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
              <th className="w-20 py-3 pl-4 pr-2">Peringkat</th>
              <th className="w-[210px] py-3 px-3">Pemain</th>
              <th className="w-[170px] py-3 px-3">Tim</th>
              <th className="w-28 py-3 px-2">Role</th>
              <th className="w-28 py-3 px-2 text-right">Match MVP</th>
              <th className="w-36 py-3 pl-2 pr-4 text-right">Sorotan Match</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6EAF2] dark:divide-[#1E2B45] text-xs">
            {filteredRows.length === 0 ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr
                  key={`empty-ml-mvp-${idx}`}
                  className={`text-[#94A3B8] dark:text-[#64748B] ${
                    idx % 2 === 1 ? 'bg-[#F4F6FC]/70 dark:bg-[#161F34]/55' : ''
                  }`}
                >
                  <td className="py-3 pl-4 pr-2 font-mono-tabular font-bold">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] bg-[#F4F5FA] dark:bg-[#1B2336] text-[#94A3B8] dark:text-[#64748B]">
                      {idx + 1}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">
                          {idx === 0
                            ? search.trim()
                              ? 'Pemain tidak ditemukan'
                              : 'Menunggu data MVP Mobile Legends'
                            : '—'}
                        </p>
                        <p className="text-[11px] font-mono-tabular truncate">
                          Slot MVP #{idx + 1}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 truncate">—</td>
                  <td className="py-3 px-2 truncate">—</td>
                  <td className="py-3 px-2 text-right font-mono-tabular font-bold">
                    0 MVP
                  </td>
                  <td className="py-3 pl-2 pr-4 text-right truncate">
                    Menunggu
                  </td>
                </tr>
              ))
            ) : (
              filteredRows.map((row, idx) => {
                const isWinner = row.mvpCount > 0;
                const isTop3 = row.mvpRank <= 3;
                return (
                  <tr
                    key={row.id}
                    className={`${
                      idx % 2 === 1
                        ? 'bg-[#F4F6FC]/80 dark:bg-[#161F34]/75'
                        : 'bg-white dark:bg-[#101726]'
                    } hover:bg-[#8652F0]/8 dark:hover:bg-[#20D8CF]/10 transition-colors`}
                  >
                    <td className="py-3 pl-4 pr-2 font-mono-tabular font-bold">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] ${
                          row.mvpRank === 1 && isWinner
                            ? 'bg-[#8652F0] text-white shadow-xs'
                            : isTop3 && isWinner
                              ? 'bg-[#00B878]/15 dark:bg-[#00B878]/25 text-[#008A5B] dark:text-[#34D399]'
                              : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      >
                        {row.mvpRank}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PlayerAvatar
                          nickname={row.nickname}
                          photoUrl={row.photoUrl}
                          photoFileId={row.photoFileId}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            title={row.nickname}
                            className="font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                          >
                            {row.nickname}
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono-tabular truncate">
                            {row.teamWins > 0
                              ? `${row.teamWins} Menang Bracket`
                              : `${row.matchesPlayed} Match`}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td
                      title={row.teamName}
                      className="py-3 px-3 font-semibold text-[#12161F] dark:text-[#E2E8F0] truncate"
                    >
                      {row.teamName}
                    </td>
                    <td className="py-3 px-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate max-w-full">
                        {row.roleInTeam}
                      </span>
                    </td>
                    <td className="py-3 px-2 text-right font-mono-tabular">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                          row.mvpCount > 0
                            ? 'bg-[#8652F0]/12 dark:bg-[#8652F0]/25 text-[#8652F0] dark:text-[#C4B5FD]'
                            : 'bg-[#F4F5FA] dark:bg-[#1B2336] text-[#94A3B8] dark:text-[#64748B]'
                        }`}
                      >
                        <Award className="w-3 h-3" />
                        {row.mvpCount} MVP
                      </span>
                    </td>
                    <td
                      title={row.matchLabels.join(', ') || 'Belum ada'}
                      className="py-3 pl-2 pr-4 text-right text-[11px] font-semibold text-[#008A5B] dark:text-[#4ADE80] truncate"
                    >
                      {row.lastMvpMatchLabel ?? (
                        <span className="text-[#94A3B8] dark:text-[#64748B] font-normal">
                          Belum ada
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Columns2, Crosshair, Search, Shield, Users } from 'lucide-react';
import type { GameSlug, Player, Team } from '../../types/database.ts';
import { GAME_META } from '../../lib/assets.ts';
import { PlayerAvatar } from '../shared/PlayerAvatar.tsx';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';

type ViewMode = 'split' | 'teams' | 'players';

interface PublicTeamPlayerDirectoryProps {
  game: GameSlug;
  seasonName: string;
  teams: Team[];
  players: Player[];
}

export function PublicTeamPlayerDirectory({
  game,
  seasonName,
  teams,
  players,
}: PublicTeamPlayerDirectoryProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [teamSearch, setTeamSearch] = useState('');
  const [playerSearch, setPlayerSearch] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('ALL');

  const gameMeta = GAME_META[game];

  const teamById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const playersByTeam = useMemo(() => {
    const map = new Map<string, Player[]>();
    for (const p of players) {
      const list = map.get(p.teamId);
      if (list) list.push(p);
      else map.set(p.teamId, [p]);
    }
    return map;
  }, [players]);

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teams.filter((t) => {
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.shortTag.toLowerCase().includes(q)
      );
    });
  }, [teams, teamSearch]);

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    return players.filter((p) => {
      if (selectedTeamId !== 'ALL' && p.teamId !== selectedTeamId) return false;
      if (!q) return true;
      return (
        p.nickname.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q) ||
        p.roleInTeam.toLowerCase().includes(q)
      );
    });
  }, [players, selectedTeamId, playerSearch]);

  const activeTeamName =
    selectedTeamId === 'ALL'
      ? 'Semua Tim'
      : teamById.get(selectedTeamId)?.name ?? 'Tim Terpilih';

  return (
    <section className="space-y-4">
      {/* Header + View Switcher (Daftar Tim / Daftar Nama Pemain / Split) */}
      <div className="ep-bento-card rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#7B44EB]/18 via-[#20D8CF]/16 to-[#00B878]/18 border border-[#8652F0]/28 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-[#6B35D9] dark:text-[#20D8CF]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-display font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
              Daftar Tim &amp; Nama Pemain — {gameMeta.name}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
              {seasonName} · {teams.length} Tim · {players.length} Pemain terdaftar
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 w-fit">
          {(
            [
              { id: 'split', label: 'Pisah Berdampingan', icon: Columns2 },
              { id: 'teams', label: `Daftar Tim (${teams.length})`, icon: Shield },
              { id: 'players', label: `Daftar Nama (${players.length})`, icon: Users },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-[#7B44EB] to-[#00A86D] text-white shadow-xs'
                    : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content Grid */}
      <div
        className={
          viewMode === 'split'
            ? 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch'
            : 'grid grid-cols-1 gap-5'
        }
      >
        {/* PANEL 1: DAFTAR TIM TERPISAH */}
        {(viewMode === 'split' || viewMode === 'teams') && (
          <div
            className={`ep-bento-card rounded-3xl p-5 flex flex-col gap-3 min-w-0 ${
              viewMode === 'split' ? 'xl:col-span-5' : ''
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h3 className="text-sm font-display font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Daftar Tim ({filteredTeams.length})
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Klik tim untuk memfilter daftar nama pemain
                </p>
              </div>
              <div className="relative w-full sm:w-44 shrink-0">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="Cari tim..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 text-xs text-[#0F172A] dark:text-white outline-none focus:border-[#7B44EB]"
                />
              </div>
            </div>

            <div className="h-[420px] overflow-y-auto pr-1 space-y-2">
              {selectedTeamId !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedTeamId('ALL')}
                  className="w-full px-3 py-2 rounded-xl border border-dashed border-[#7B44EB]/45 text-xs font-bold text-[#6B35D9] dark:text-[#20D8CF] hover:bg-[#7B44EB]/8 cursor-pointer"
                >
                  Tampilkan Semua Pemain (Hapus Filter: {activeTeamName})
                </button>
              )}

              {filteredTeams.length === 0 ? (
                <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center text-xs text-[#64748B] dark:text-[#94A3B8] rounded-2xl bg-[#F3F5FC] dark:bg-[#16223A] border border-dashed border-[#8652F0]/25 p-5">
                  <Shield className="w-6 h-6 text-[#7B44EB]/50 mb-2" />
                  <p className="font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                    Belum Ada Tim Terdaftar
                  </p>
                </div>
              ) : (
                filteredTeams.map((team, idx) => {
                  const isSelected = selectedTeamId === team.id;
                  const count = (playersByTeam.get(team.id) ?? []).length || team.playerNames.length;
                  return (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() =>
                        setSelectedTeamId((prev) => (prev === team.id ? 'ALL' : team.id))
                      }
                      className={`w-full text-left p-3 rounded-2xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-r from-[#7B44EB]/14 via-[#20D8CF]/10 to-[#00B878]/12 border-[#7B44EB] shadow-xs'
                          : 'bg-[#F7F8FD] dark:bg-[#152036] border-[#8652F0]/18 dark:border-[#20D8CF]/20 hover:border-[#7B44EB]/45'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-[#EEF2F9] dark:bg-[#1B263F] font-mono-tabular text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <TeamAvatar
                          name={team.name}
                          shortTag={team.shortTag}
                          crestUrl={team.crestUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                            {team.name}
                          </p>
                          <p className="text-[11px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
                            {team.shortTag} · {count} Pemain
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          team.status === 'VERIFIED'
                            ? 'bg-[#00B878]/15 text-[#007A50] dark:text-[#4ADE80]'
                            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {team.status === 'VERIFIED' ? 'Resmi' : 'Menunggu'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* PANEL 2: DAFTAR NAMA PEMAIN TERPISAH */}
        {(viewMode === 'split' || viewMode === 'players') && (
          <div
            className={`ep-bento-card rounded-3xl p-5 flex flex-col gap-3 min-w-0 ${
              viewMode === 'split' ? 'xl:col-span-7' : ''
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <h3 className="text-sm font-display font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  Daftar Nama Pemain ({filteredPlayers.length})
                  {selectedTeamId !== 'ALL' ? ` — ${activeTeamName}` : ''}
                </h3>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Tabel terpisah khusus seluruh nickname, role, dan tim
                </p>
              </div>
              <div className="relative w-full sm:w-52 shrink-0">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Cari nickname / role..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 text-xs text-[#0F172A] dark:text-white outline-none focus:border-[#7B44EB]"
                />
              </div>
            </div>

            <div className="h-[420px] overflow-x-auto overflow-y-auto rounded-2xl border border-[#8652F0]/22 dark:border-[#20D8CF]/26">
              <table className="w-full min-w-[520px] table-fixed text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/22 dark:border-[#20D8CF]/26">
                  <tr className="text-[11px] font-semibold text-[#334155] dark:text-[#E2E8F0]">
                    <th className="w-12 py-2.5 pl-3 pr-1 text-center">#</th>
                    <th className="py-2.5 px-2">Nama Pemain (IGN)</th>
                    <th className="w-32 py-2.5 px-2">Tim</th>
                    <th className="w-24 py-2.5 px-2">Role</th>
                    {game !== 'ml' && (
                      <th className="w-20 py-2.5 pl-1 pr-3 text-center">Kills</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#20D8CF]/14">
                  {filteredPlayers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={game === 'ml' ? 4 : 5}
                        className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                      >
                        Belum ada nama pemain yang cocok.
                      </td>
                    </tr>
                  ) : (
                    filteredPlayers.map((pl, idx) => {
                      const tMeta = teamById.get(pl.teamId);
                      return (
                        <tr
                          key={pl.id}
                          className={`transition-colors hover:bg-[#8652F0]/8 dark:hover:bg-[#20D8CF]/10 ${
                            idx % 2 === 1
                              ? 'bg-[#8652F0]/[0.025] dark:bg-[#20D8CF]/[0.035]'
                              : 'bg-white dark:bg-transparent'
                          }`}
                        >
                          <td className="py-2.5 pl-3 pr-1 text-center font-mono-tabular font-bold text-[#64748B] dark:text-[#94A3B8]">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <PlayerAvatar
                                nickname={pl.nickname}
                                photoUrl={pl.photoUrl}
                                photoFileId={pl.photoFileId}
                                size="sm"
                              />
                              <span
                                title={pl.nickname}
                                className="font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate"
                              >
                                {pl.nickname}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <TeamAvatar
                                name={pl.teamName}
                                shortTag={tMeta?.shortTag}
                                crestUrl={tMeta?.crestUrl}
                                size="sm"
                              />
                              <span className="truncate font-semibold text-[#334155] dark:text-[#CBD5E1]">
                                {tMeta?.shortTag || pl.teamName}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-[#475569] dark:text-[#CBD5E1] truncate">
                            {pl.roleInTeam}
                          </td>
                          {game !== 'ml' && (
                            <td className="py-2.5 pl-1 pr-3 text-center font-mono-tabular font-extrabold text-[#007A50] dark:text-[#4ADE80]">
                              <span className="inline-flex items-center gap-1">
                                <Crosshair className="w-3 h-3" />
                                {pl.totalKills}
                              </span>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

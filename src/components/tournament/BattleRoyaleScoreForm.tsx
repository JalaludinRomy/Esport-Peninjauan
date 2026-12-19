import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Trash2 } from 'lucide-react';
import type {
  ActivityFeedItem,
  MatchPlayerLog,
  MatchResult,
  Player,
  Team,
} from '../../types/database.ts';
import { apiDelete, apiPost } from '../../lib/api.ts';
import { GAME_META } from '../../lib/assets.ts';
import { calculateMatchTotalPoints } from '../../lib/scoring.ts';
import { useToast } from '../../lib/toast.tsx';
import { TournamentScoringGuide } from './TournamentScoringGuide.tsx';

interface BattleRoyaleScoreFormProps {
  seasonId: string;
  game: 'pubgm' | 'ff';
  teams: Team[];
  players: Player[];
  results: MatchResult[];
  playerLogs: MatchPlayerLog[];
  actorRoleLabel: string;
}

export function BattleRoyaleScoreForm({
  seasonId,
  game,
  teams,
  players,
  results,
}: BattleRoyaleScoreFormProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const meta = GAME_META[game];
  const [matchNumber, setMatchNumber] = useState<number>(1);
  const [mapName, setMapName] = useState<string>(meta.maps[0]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teams[0]?.id ?? '');
  const [placement, setPlacement] = useState<number>(1);
  const [killInputs, setKillInputs] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const activeTeamId = selectedTeamId || teams[0]?.id || '';
  const selectedTeam = teams.find((t) => t.id === activeTeamId);

  const {
    submittedTeamIdsForMatch,
    takenPlacementsForMatch,
  } = useMemo(() => {
    const cleanMatch = Math.max(1, Math.floor(matchNumber));
    const teamSet = new Set<string>();
    const placementMap = new Map<number, string>();
    for (const r of results) {
      if (r.matchNumber === cleanMatch) {
        teamSet.add(r.teamId);
        placementMap.set(r.placement, r.teamName);
      }
    }
    return {
      submittedTeamIdsForMatch: teamSet,
      takenPlacementsForMatch: placementMap,
    };
  }, [results, matchNumber]);

  const cleanPlacement = Math.max(1, Math.floor(placement || 1));
  const collisionTeamForPlacement = takenPlacementsForMatch.get(cleanPlacement);

  const nextAvailablePlacement = useMemo(() => {
    for (let rank = 1; rank <= 30; rank += 1) {
      if (!takenPlacementsForMatch.has(rank)) return rank;
    }
    return 1;
  }, [takenPlacementsForMatch]);

  const isDuplicateForTeam = Boolean(
    selectedTeam && submittedTeamIdsForMatch.has(selectedTeam.id),
  );

  const teamPlayers = useMemo(
    () => players.filter((p) => p.teamId === activeTeamId),
    [players, activeTeamId],
  );

  const totalTeamKills = useMemo(
    () =>
      teamPlayers.reduce(
        (sum, p) => sum + Math.max(0, Number(killInputs[p.id] ?? 0)),
        0,
      ),
    [teamPlayers, killInputs],
  );

  const previewScore = calculateMatchTotalPoints(game, placement, totalTeamKills);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!seasonId) {
      toast.error(
        'Season Belum Aktif',
        `Aktifkan Season ${meta.name} terlebih dahulu.`,
      );
      return;
    }
    if (!selectedTeam) {
      toast.error('Tim Belum Dipilih', 'Pilih tim terlebih dahulu.');
      return;
    }

    const cleanMatch = Math.max(1, Math.floor(matchNumber));
    if (submittedTeamIdsForMatch.has(selectedTeam.id)) {
      const dupMsg = `Skor ${selectedTeam.name} pada ${meta.unitLabel} #${cleanMatch} sudah tercatat. Hapus entri lama bila ingin mengganti nilai.`;
      toast.error('Skor Ganda Dicegah', dupMsg);
      return;
    }
    if (collisionTeamForPlacement) {
      const colMsg = `Peringkat #${cleanPlacement} pada ${meta.unitLabel} #${cleanMatch} sudah diisi ${collisionTeamForPlacement}. Pilih peringkat lain.`;
      toast.error('Peringkat Bentrok Dicegah', colMsg);
      return;
    }

    const submittedKills = teamPlayers.map((p) => ({
      playerId: p.id,
      kills: Math.max(0, Math.floor(Number(killInputs[p.id] ?? 0))),
    }));
    const killDeltaMap = new Map(submittedKills.map((k) => [k.playerId, k.kills]));

    setSaving(true);
    try {
      const resp = await apiPost<{
        id: string;
        totalPoints: number;
        result?: MatchResult;
        logs?: MatchPlayerLog[];
        feedItem?: ActivityFeedItem;
      }>('/api/match-results', {
        seasonId,
        game,
        matchNumber: cleanMatch,
        mapName,
        teamId: selectedTeam.id,
        placement: Math.max(1, Math.floor(placement)),
        playerKills: submittedKills,
      });

      // Instant optimistic/cache update so UI responds in 0ms
      if (resp.result) {
        queryClient.setQueryData<MatchResult[]>(
          ['match_results', seasonId, game],
          (prev = []) => [...prev, resp.result!],
        );
      }
      if (resp.logs && resp.logs.length > 0) {
        queryClient.setQueryData<MatchPlayerLog[]>(
          ['match_player_logs', seasonId, game],
          (prev = []) => [...prev, ...resp.logs!],
        );
      }
      queryClient.setQueryData<Player[]>(
        ['players', seasonId, game],
        (prev = []) =>
          prev.map((p) => {
            if (p.teamId !== selectedTeam.id) return p;
            const added = killDeltaMap.get(p.id) ?? 0;
            return {
              ...p,
              totalKills: p.totalKills + added,
              matchesPlayed: p.matchesPlayed + 1,
            };
          }),
      );
      if (resp.feedItem) {
        queryClient.setQueryData<ActivityFeedItem[]>(
          ['activity_feed', seasonId],
          (prev = []) => [resp.feedItem!, ...prev].slice(0, 40),
        );
      }

      setKillInputs({});
      const nextRankAfterSave = (() => {
        for (let rank = 1; rank <= 30; rank += 1) {
          if (rank !== cleanPlacement && !takenPlacementsForMatch.has(rank)) {
            return rank;
          }
        }
        return 1;
      })();
      setPlacement(nextRankAfterSave);
      const nextTeam = teams.find(
        (t) => t.id !== selectedTeam.id && !submittedTeamIdsForMatch.has(t.id),
      );
      if (nextTeam) setSelectedTeamId(nextTeam.id);

      const okMsg = `Skor ${selectedTeam.name} (${previewScore.totalPoints} Poin) tersimpan dan tayang langsung.`;
      toast.success('Skor Tersimpan', okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan skor.';
      toast.error('Gagal Menyimpan Skor', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteResult = async (result: MatchResult) => {
    const rKey = ['match_results', seasonId, game];
    const lKey = ['match_player_logs', seasonId, game];
    const pKey = ['players', seasonId, game];

    const prevResults = queryClient.getQueryData<MatchResult[]>(rKey);
    const prevLogs = queryClient.getQueryData<MatchPlayerLog[]>(lKey);
    const prevPlayers = queryClient.getQueryData<Player[]>(pKey);

    const removedLogs = (prevLogs ?? []).filter((l) => l.matchResultId === result.id);
    const killMinusMap = new Map<string, number>();
    for (const log of removedLogs) {
      killMinusMap.set(log.playerId, (killMinusMap.get(log.playerId) ?? 0) + log.kills);
    }

    // Instant 0ms optimistic removal from UI
    queryClient.setQueryData<MatchResult[]>(rKey, (prev = []) =>
      prev.filter((r) => r.id !== result.id),
    );
    queryClient.setQueryData<MatchPlayerLog[]>(lKey, (prev = []) =>
      prev.filter((l) => l.matchResultId !== result.id),
    );
    if (killMinusMap.size > 0) {
      queryClient.setQueryData<Player[]>(pKey, (prev = []) =>
        prev.map((p) => {
          const minus = killMinusMap.get(p.id);
          if (minus === undefined) return p;
          return {
            ...p,
            totalKills: Math.max(0, p.totalKills - minus),
            matchesPlayed: Math.max(0, p.matchesPlayed - 1),
          };
        }),
      );
    }

    try {
      await apiDelete(`/api/match-results/${encodeURIComponent(result.id)}`);
      toast.info('Hasil Dihapus', `${result.teamName} (#${result.matchNumber}) telah dihapus.`);
    } catch (err) {
      if (prevResults) queryClient.setQueryData(rKey, prevResults);
      if (prevLogs) queryClient.setQueryData(lKey, prevLogs);
      if (prevPlayers) queryClient.setQueryData(pKey, prevPlayers);
      const msg = err instanceof Error ? err.message : 'Gagal menghapus hasil.';
      toast.error('Gagal Menghapus', msg);
    }
  };

  const sortedResults = [...results].sort(
    (a, b) => b.matchNumber - a.matchNumber || a.placement - b.placement,
  );

  const isPubgm = game === 'pubgm';
  const submitBtnClass = isPubgm
    ? 'bg-[#181A1F] hover:bg-[#12161F] text-[#F2A900] border border-[#F2A900]/40'
    : 'bg-[#EA580C] hover:bg-[#C2410C] text-white';

  return (
    <div className="space-y-5">
      <TournamentScoringGuide game={game} />

      <div className="space-y-6">
        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5 min-w-0"
        >
          <div>
            <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Input Skor {meta.unitLabel} — {meta.name}
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Poin otomatis dihitung dan langsung tayang real-time
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="space-y-4 min-w-0">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    {meta.unitLabel} Ke-
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={matchNumber}
                    onChange={(e) => {
                      const nextMatch = Math.max(1, Number(e.target.value) || 1);
                      setMatchNumber(nextMatch);
                      const usedRanks = new Set(
                        results
                          .filter((r) => r.matchNumber === nextMatch)
                          .map((r) => r.placement),
                      );
                      for (let rank = 1; rank <= 30; rank += 1) {
                        if (!usedRanks.has(rank)) {
                          setPlacement(rank);
                          break;
                        }
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none border border-transparent focus:border-[#8652F0]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    Map
                  </label>
                  <select
                    value={mapName}
                    onChange={(e) => setMapName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none border border-transparent focus:border-[#8652F0]"
                  >
                    {meta.maps.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    Pilih Tim
                  </label>
                  <select
                    value={activeTeamId}
                    onChange={(e) => {
                      setSelectedTeamId(e.target.value);
                      setKillInputs({});
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none truncate border border-transparent focus:border-[#8652F0]"
                  >
                    {teams.length === 0 ? (
                      <option value="">Belum ada tim terdaftar</option>
                    ) : (
                      teams.map((t) => {
                        const done = submittedTeamIdsForMatch.has(t.id);
                        return (
                          <option key={t.id} value={t.id}>
                            {done ? '✓ ' : ''}
                            {t.name} ({t.shortTag}){done ? ' — Sudah Diinput' : ''}
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                    Peringkat
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={placement}
                    onChange={(e) => setPlacement(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular font-bold outline-none border border-transparent focus:border-[#8652F0]"
                  />
                </div>
              </div>

              {isDuplicateForTeam && selectedTeam && (
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Tim <strong>{selectedTeam.name}</strong> sudah diinput pada{' '}
                    <strong>
                      {meta.unitLabel} #{Math.max(1, Math.floor(matchNumber))}
                    </strong>
                    . Ubah nomor match atau hapus entri lama di tabel di bawah untuk mengganti nilai.
                  </span>
                </div>
              )}

              {collisionTeamForPlacement && (
                <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Rank <strong>#{cleanPlacement}</strong> pada{' '}
                      <strong>
                        {meta.unitLabel} #{Math.max(1, Math.floor(matchNumber))}
                      </strong>{' '}
                      sudah diisi oleh <strong>{collisionTeamForPlacement}</strong>.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlacement(nextAvailablePlacement)}
                    className="px-2.5 py-1 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                  >
                    Pakai #{nextAvailablePlacement}
                  </button>
                </div>
              )}

              {takenPlacementsForMatch.size > 0 && (
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono-tabular">
                  Rank terisi ({meta.unitLabel} #{Math.max(1, Math.floor(matchNumber))}):{' '}
                  {Array.from(takenPlacementsForMatch.entries())
                    .sort((a, b) => a[0] - b[0])
                    .map(([r]) => `#${r}`)
                    .join(', ')}
                </p>
              )}

              <div className="rounded-2xl ep-hero-gradient text-white p-4 flex items-center justify-between shadow-sm">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[11px] text-white/80">Perhitungan Poin Otomatis</p>
                  <p className="text-xs font-mono-tabular truncate">
                    Posisi {previewScore.placementPoints} + Kill {previewScore.killPoints}
                    {previewScore.isWinner ? ` · ${meta.winLabel}!` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#50F020]">
                    {previewScore.totalPoints}
                  </p>
                  <p className="text-[10px] text-white/75">Total Poin</p>
                </div>
              </div>
            </div>

            {/* Per-player kill inputs with locked scroll container */}
            <div className="space-y-3 min-w-0">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                  Jumlah Kill Per Pemain
                </label>
                <span className="text-xs font-mono-tabular text-[#EA580C] dark:text-[#FB923C] font-bold">
                  Total Kill: {totalTeamKills}
                </span>
              </div>

              <div className="h-[196px] min-h-[196px] max-h-[196px] overflow-y-auto space-y-2 pr-1">
                {teamPlayers.length === 0 ? (
                  [1, 2, 3, 4].map((slotNo) => (
                    <div
                      key={`empty-kill-slot-${slotNo}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-dashed border-[#CBD5E1] dark:border-[#334155] opacity-70"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                          {slotNo === 1 ? 'Menunggu data roster tim' : `Slot Pemain #${slotNo}`}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] truncate">Roster</p>
                      </div>
                      <span className="w-20 shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-right font-mono-tabular text-xs font-bold text-[#94A3B8]">
                        0
                      </span>
                    </div>
                  ))
                ) : (
                  teamPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B]"
                    >
                      <div className="min-w-0 flex-1">
                        <p
                          title={p.nickname}
                          className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                        >
                          {p.nickname}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {p.roleInTeam}
                        </p>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={killInputs[p.id] ?? 0}
                        onChange={(e) =>
                          setKillInputs((prev) => ({
                            ...prev,
                            [p.id]: Math.max(0, Number(e.target.value)),
                          }))
                        }
                        className="w-20 shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#334155] text-right font-mono-tabular text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
                      />
                    </div>
                  ))
                )}
              </div>

              <button
                type="submit"
                disabled={
                  saving ||
                  !seasonId ||
                  teams.length === 0 ||
                  isDuplicateForTeam ||
                  Boolean(collisionTeamForPlacement)
                }
                className={`w-full py-3 rounded-full text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer ${submitBtnClass}`}
              >
                {saving
                  ? 'Menyimpan Skor...'
                  : isDuplicateForTeam
                    ? `Skor ${meta.unitLabel} #${Math.max(1, Math.floor(matchNumber))} Sudah Diinput`
                    : collisionTeamForPlacement
                      ? `Peringkat #${cleanPlacement} Sudah Terisi`
                      : `Simpan Skor ${meta.unitLabel}`}
              </button>
            </div>
          </div>
        </form>

        {/* Match Results Audit List */}
        <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 sm:p-7 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5 min-w-0">
          <div>
            <h3 className="text-lg font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Riwayat Skor {meta.unitLabel} ({sortedResults.length})
            </h3>
            <p className="text-xs sm:text-[13px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
              Periksa atau hapus entri jika terjadi kesalahan pengisian.
            </p>
          </div>

          <div className="min-h-[380px] max-h-[520px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-white dark:bg-[#121826]">
            <table className="w-full min-w-[680px] text-left border-collapse text-[13px]">
              <thead className="sticky top-0 z-10 bg-[#F4F6FA] dark:bg-[#1B2336] border-b border-[#E6EAF2] dark:border-[#1F273B]">
                <tr className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <th className="w-[18%] py-3.5 pl-5 pr-4">{meta.unitLabel}</th>
                  <th className="py-3.5 px-4">Tim</th>
                  <th className="w-[11%] py-3.5 px-4 text-right whitespace-nowrap">Peringkat</th>
                  <th className="w-[10%] py-3.5 px-4 text-right whitespace-nowrap">Posisi</th>
                  <th className="w-[10%] py-3.5 px-4 text-right whitespace-nowrap">Kill</th>
                  <th className="w-[10%] py-3.5 px-4 text-right whitespace-nowrap">Total</th>
                  <th className="w-[9%] py-3.5 pl-4 pr-5 text-center whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {sortedResults.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-20 text-center text-sm text-[#94A3B8] dark:text-[#64748B]"
                    >
                      Belum ada skor {meta.shortName} yang tercatat.
                    </td>
                  </tr>
                ) : (
                  sortedResults.map((r) => (
                    <tr
                      key={r.id}
                      className="border-b border-[#EEF2F6] dark:border-[#1F273B] hover:bg-[#F8FAFC] dark:hover:bg-[#1B2336]/60 transition-colors"
                    >
                      <td className="py-4 pl-5 pr-4 font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap">
                        #{r.matchNumber} · {r.mapName}
                      </td>
                      <td className="py-4 px-4 font-bold text-[#12161F] dark:text-[#F1F5F9]">
                        {r.teamName}
                      </td>
                      <td className="py-4 px-4 text-right font-mono-tabular font-medium text-[#12161F] dark:text-[#E2E8F0] whitespace-nowrap">
                        #{r.placement}
                      </td>
                      <td className="py-4 px-4 text-right font-mono-tabular text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                        {r.placementPoints}
                      </td>
                      <td className="py-4 px-4 text-right font-mono-tabular text-[#EA580C] dark:text-[#FB923C] font-semibold whitespace-nowrap">
                        {r.teamKills}
                      </td>
                      <td className="py-4 px-4 text-right font-mono-tabular font-extrabold text-[#8652F0] dark:text-[#20D8CF] whitespace-nowrap">
                        {r.totalPoints}
                      </td>
                      <td className="py-4 pl-4 pr-5 text-center">
                        <button
                          type="button"
                          onClick={() => void handleDeleteResult(r)}
                          aria-label="Hapus hasil match"
                          className="inline-flex items-center justify-center p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

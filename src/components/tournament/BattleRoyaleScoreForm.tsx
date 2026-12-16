import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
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
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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
    setFeedback(null);

    if (!seasonId) {
      setFeedback({
        type: 'err',
        text: `Season ${meta.name} belum aktif. Aktifkan Season terlebih dahulu di Manajemen Season.`,
      });
      return;
    }
    if (!selectedTeam) {
      setFeedback({ type: 'err', text: 'Pilih tim terlebih dahulu.' });
      return;
    }

    const cleanMatch = Math.max(1, Math.floor(matchNumber));
    if (submittedTeamIdsForMatch.has(selectedTeam.id)) {
      const dupMsg = `Skor ${selectedTeam.name} pada ${meta.unitLabel} #${cleanMatch} sudah tercatat. Hapus entri lama di Riwayat Input jika ingin mengganti nilai.`;
      setFeedback({ type: 'err', text: dupMsg });
      toast.error('Skor ganda dicegah', dupMsg);
      return;
    }
    if (collisionTeamForPlacement) {
      const colMsg = `Rank #${cleanPlacement} pada ${meta.unitLabel} #${cleanMatch} sudah diisi oleh ${collisionTeamForPlacement}. Pilih rank lain agar tidak bentrok.`;
      setFeedback({ type: 'err', text: colMsg });
      toast.error('Rank bentrok dicegah', colMsg);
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

      // Non-blocking background sync
      void queryClient.invalidateQueries({ queryKey: ['match_results'] });
      void queryClient.invalidateQueries({ queryKey: ['match_player_logs'] });
      void queryClient.invalidateQueries({ queryKey: ['players'] });
      void queryClient.invalidateQueries({ queryKey: ['activity_feed'] });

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

      const okMsg = `Skor ${selectedTeam.name} (${previewScore.totalPoints} Pts) tersimpan & live di Homepage!`;
      setFeedback({ type: 'ok', text: okMsg });
      toast.success('Skor tersimpan!', okMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan skor.';
      setFeedback({ type: 'err', text: msg });
      toast.error('Gagal menyimpan skor', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteResult = async (result: MatchResult) => {
    try {
      await apiDelete(`/api/match-results/${encodeURIComponent(result.id)}`);
      queryClient.setQueryData<MatchResult[]>(
        ['match_results', seasonId, game],
        (prev = []) => prev.filter((r) => r.id !== result.id),
      );
      void queryClient.invalidateQueries({ queryKey: ['match_results'] });
      void queryClient.invalidateQueries({ queryKey: ['match_player_logs'] });
      void queryClient.invalidateQueries({ queryKey: ['players'] });
      toast.info('Hasil match dihapus', `${result.teamName} (#${result.matchNumber}) telah dihapus.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus hasil.';
      setFeedback({ type: 'err', text: msg });
      toast.error('Gagal menghapus hasil', msg);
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
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
      {/* Input Form (Locked player kill scroll area) */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-2 bg-white dark:bg-[#131C26] rounded-3xl p-6 border border-[#E2E7EF] dark:border-[#243242] space-y-4 min-w-0"
      >
        <div>
          <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
            Input Skor {meta.unitLabel} — {meta.name}
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Poin otomatis dihitung dan langsung tayang real-time
          </p>
        </div>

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
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F8] dark:bg-[#1A2430] text-sm text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none border border-transparent focus:border-[#2563EB]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
              Map
            </label>
            <select
              value={mapName}
              onChange={(e) => setMapName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F8] dark:bg-[#1A2430] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none border border-transparent focus:border-[#2563EB]"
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
                setFeedback(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F8] dark:bg-[#1A2430] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none truncate border border-transparent focus:border-[#2563EB]"
            >
              {teams.length === 0 ? (
                <option value="">Belum ada tim terdaftar</option>
              ) : (
                teams.map((t) => {
                  const done = submittedTeamIdsForMatch.has(t.id);
                  return (
                    <option key={t.id} value={t.id}>
                      {done ? '✓ ' : ''}
                      {t.name} ({t.shortTag}){done ? ' — Sudah Input' : ''}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
              Rank / Place
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={placement}
              onChange={(e) => setPlacement(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F8] dark:bg-[#1A2430] text-sm text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular font-bold outline-none border border-transparent focus:border-[#2563EB]"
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
              . Ubah nomor match atau hapus entri lama di tabel sebelah kanan untuk mengganti nilai.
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

        {/* Per-player kill inputs with locked scroll container */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
              Jumlah Kill Per Pemain
            </label>
            <span className="text-xs font-mono-tabular text-[#EA580C] dark:text-[#FB923C] font-bold">
              Total Kill: {totalTeamKills}
            </span>
          </div>

          <div className="h-[220px] min-h-[220px] max-h-[220px] overflow-y-auto space-y-2 pr-1">
            {teamPlayers.length === 0 ? (
              [1, 2, 3, 4].map((slotNo) => (
                <div
                  key={`empty-kill-slot-${slotNo}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#1A2430] border border-dashed border-[#CBD5E1] dark:border-[#334155] opacity-70"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                      {slotNo === 1 ? 'Menunggu data roster tim' : `Slot Pemain #${slotNo}`}
                    </p>
                    <p className="text-[11px] text-[#94A3B8] truncate">Roster</p>
                  </div>
                  <span className="w-20 shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#243242] text-right font-mono-tabular text-xs font-bold text-[#94A3B8]">
                    0
                  </span>
                </div>
              ))
            ) : (
              teamPlayers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242]"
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
                    className="w-20 shrink-0 px-3 py-1.5 rounded-lg bg-white dark:bg-[#131C26] border border-[#CBD5E1] dark:border-[#334155] text-right font-mono-tabular text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Live Calculation Summary Box */}
        <div className="rounded-2xl bg-gradient-to-r from-[#12161F] to-[#1E3A8A] text-white p-4 flex items-center justify-between">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] text-white/75">Kalkulasi Poin Otomatis</p>
            <p className="text-xs font-mono-tabular truncate">
              Placement {previewScore.placementPoints} + Kill {previewScore.killPoints}
              {previewScore.isWinner ? ` · ${meta.winLabel}!` : ''}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#F2A900]">
              {previewScore.totalPoints}
            </p>
            <p className="text-[10px] text-white/70">Total Poin</p>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-2xl text-xs font-medium flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-[#DBEAFE] dark:bg-[#1D4ED8]/20 text-[#1E40AF] dark:text-[#93C5FD]'
                : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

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
              ? `Skor ${meta.unitLabel} #${Math.max(1, Math.floor(matchNumber))} Sudah Terinput`
              : collisionTeamForPlacement
                ? `Rank #${cleanPlacement} Sudah Terisi — Pilih Rank Lain`
                : `Publikasikan Skor ${meta.unitLabel}`}
        </button>
      </form>

      {/* Match Results Audit List (Locked Table Dimensions) */}
      <div className="lg:col-span-3 bg-white dark:bg-[#131C26] rounded-3xl p-6 border border-[#E2E7EF] dark:border-[#243242] space-y-4 min-w-0">
        <div>
          <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
            Riwayat Input {meta.unitLabel} ({sortedResults.length})
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Audit atau hapus hasil jika terjadi kesalahan input
          </p>
        </div>

        <div className="h-[420px] min-h-[420px] max-h-[420px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#E2E7EF] dark:border-[#243242]">
          <table className="w-full min-w-[640px] table-fixed text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#F8FAFC] dark:bg-[#1A2430] border-b border-[#E2E7EF] dark:border-[#243242]">
              <tr className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                <th className="w-32 py-3 pl-4 pr-2">{meta.unitLabel}</th>
                <th className="w-[180px] py-3 px-2">Tim</th>
                <th className="w-16 py-3 px-2 text-right">Rank</th>
                <th className="w-16 py-3 px-2 text-right">Place</th>
                <th className="w-16 py-3 px-2 text-right">Kill</th>
                <th className="w-20 py-3 px-2 text-right">Total</th>
                <th className="w-16 py-3 pl-2 pr-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {sortedResults.length === 0 ? (
                Array.from({ length: 8 }).map((_, idx) => (
                  <tr
                    key={`empty-result-row-${idx}`}
                    className="text-[#94A3B8] dark:text-[#64748B] opacity-75"
                  >
                    <td className="py-3 pl-4 pr-2 font-mono-tabular font-semibold truncate">
                      #{idx + 1} · {meta.maps[0]}
                    </td>
                    <td className="py-3 px-2 font-semibold truncate">
                      {idx === 0
                        ? `Belum ada skor ${meta.shortName}`
                        : `Slot Tim #${idx + 1}`}
                    </td>
                    <td className="py-3 px-2 text-right font-mono-tabular">—</td>
                    <td className="py-3 px-2 text-right font-mono-tabular">0</td>
                    <td className="py-3 px-2 text-right font-mono-tabular">0</td>
                    <td className="py-3 px-2 text-right font-mono-tabular font-bold">
                      0
                    </td>
                    <td className="py-3 pl-2 pr-4 text-right">—</td>
                  </tr>
                ))
              ) : (
                sortedResults.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-[#F8FAFC] dark:hover:bg-[#1A2430]/70 transition-colors"
                  >
                    <td
                      title={`#${r.matchNumber} · ${r.mapName}`}
                      className="py-2.5 pl-4 pr-2 font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate"
                    >
                      #{r.matchNumber} · {r.mapName}
                    </td>
                    <td
                      title={r.teamName}
                      className="py-2.5 px-2 font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                    >
                      {r.teamName}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tabular text-[#12161F] dark:text-[#E2E8F0]">
                      #{r.placement}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
                      {r.placementPoints}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tabular text-[#EA580C] dark:text-[#FB923C] font-semibold">
                      {r.teamKills}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tabular font-extrabold text-[#1D4ED8] dark:text-[#60A5FA]">
                      {r.totalPoints}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteResult(r)}
                        aria-label="Hapus hasil match"
                        className="p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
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
  );
}

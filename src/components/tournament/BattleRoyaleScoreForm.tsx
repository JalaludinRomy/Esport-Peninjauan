import { useMemo, useState } from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import {
  doc,
  increment,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import type {
  MatchPlayerLog,
  MatchResult,
  Player,
  Team,
} from '../../types/database.ts';
import { GAME_META } from '../../lib/assets.ts';
import { auth, db, handleFirestoreError, OperationType } from '../../lib/firebase.ts';
import { calculateMatchTotalPoints } from '../../lib/scoring.ts';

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
  playerLogs,
  actorRoleLabel,
}: BattleRoyaleScoreFormProps) {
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

    const uid = auth.currentUser?.uid;
    if (!uid || !selectedTeam) {
      setFeedback({ type: 'err', text: 'Pilih tim terlebih dahulu.' });
      return;
    }

    setSaving(true);
    const resultId = `mr_${game}_m${matchNumber}_${selectedTeam.id}_${Date.now().toString(36)}`;
    const now = serverTimestamp();

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'match_results', resultId), {
        seasonId,
        game,
        matchNumber: Math.max(1, Math.floor(matchNumber)),
        mapName,
        teamId: selectedTeam.id,
        teamName: selectedTeam.name,
        placement: Math.max(1, Math.floor(placement)),
        placementPoints: previewScore.placementPoints,
        teamKills: previewScore.killPoints,
        totalPoints: previewScore.totalPoints,
        isWinner: previewScore.isWinner,
        status: 'DONE',
        recordedBy: uid,
        createdAt: now,
        updatedAt: now,
      });

      for (const p of teamPlayers) {
        const kills = Math.max(0, Math.floor(Number(killInputs[p.id] ?? 0)));
        const logId = `mpl_${resultId}_${p.id}`.slice(0, 120);
        batch.set(doc(db, 'match_player_logs', logId), {
          matchResultId: resultId,
          seasonId,
          game,
          matchNumber: Math.max(1, Math.floor(matchNumber)),
          teamId: selectedTeam.id,
          playerId: p.id,
          nickname: p.nickname,
          kills,
          recordedBy: uid,
          createdAt: now,
        });

        batch.update(doc(db, 'players', p.id), {
          totalKills: increment(kills),
          matchesPlayed: increment(1),
          updatedAt: now,
        });
      }

      batch.set(doc(db, 'activity_feed', `feed_${resultId}`.slice(0, 120)), {
        seasonId,
        game,
        title: `${meta.unitLabel} ${matchNumber} ${mapName} — ${selectedTeam.name}`,
        subtitle: `Rank #${placement} (${previewScore.placementPoints} pts) + ${previewScore.killPoints} Kills = ${previewScore.totalPoints} Pts`,
        teamName: selectedTeam.name,
        crestUrl: selectedTeam.crestUrl,
        status: 'DONE',
        actorRoleLabel,
        createdBy: uid,
        createdAt: now,
      });

      await batch.commit();
      setKillInputs({});
      setFeedback({
        type: 'ok',
        text: `Skor ${selectedTeam.name} (${previewScore.totalPoints} Pts) tersimpan & live di Homepage!`,
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `match_results/${resultId}`);
      } catch (wrapped) {
        setFeedback({
          type: 'err',
          text: wrapped instanceof Error ? wrapped.message : 'Gagal menyimpan skor.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteResult = async (result: MatchResult) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const relatedLogs = playerLogs.filter((l) => l.matchResultId === result.id);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'match_results', result.id));
      for (const log of relatedLogs) {
        batch.delete(doc(db, 'match_player_logs', log.id));
        const playerExists = players.some((p) => p.id === log.playerId);
        if (playerExists) {
          batch.update(doc(db, 'players', log.playerId), {
            totalKills: increment(-log.kills),
            matchesPlayed: increment(-1),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `match_results/${result.id}`);
    }
  };

  const sortedResults = [...results].sort(
    (a, b) => b.matchNumber - a.matchNumber || a.placement - b.placement,
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-2 bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4 h-fit"
      >
        <div>
          <h3 className="text-base font-display font-bold text-[#1A1D1F]">
            Input Skor {meta.unitLabel} — {meta.name}
          </h3>
          <p className="text-xs text-[#6F767E]">
            Poin otomatis dihitung dan langsung tayang real-time
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#1A1D1F]">
              {meta.unitLabel} Ke-
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={matchNumber}
              onChange={(e) => setMatchNumber(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm font-mono-tabular outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#1A1D1F]">Map</label>
            <select
              value={mapName}
              onChange={(e) => setMapName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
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
            <label className="text-xs font-semibold text-[#1A1D1F]">Pilih Tim</label>
            <select
              value={activeTeamId}
              onChange={(e) => {
                setSelectedTeamId(e.target.value);
                setKillInputs({});
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
            >
              {teams.length === 0 ? (
                <option value="">Belum ada tim terdaftar</option>
              ) : (
                teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.shortTag})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#1A1D1F]">Rank / Place</label>
            <input
              type="number"
              min={1}
              max={20}
              value={placement}
              onChange={(e) => setPlacement(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm font-mono-tabular font-bold outline-none"
            />
          </div>
        </div>

        {/* Per-player kill inputs */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[#1A1D1F]">
              Jumlah Kill Per Pemain
            </label>
            <span className="text-xs font-mono-tabular text-[#385E72] font-bold">
              Total Kill: {totalTeamKills}
            </span>
          </div>

          {teamPlayers.length === 0 ? (
            <p className="text-xs text-[#6F767E] p-3 rounded-xl bg-[#F8FAF9]">
              Tim ini belum memiliki pemain roster.
            </p>
          ) : (
            <div className="space-y-2">
              {teamPlayers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#F8FAF9] border border-[#EAEFED]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1A1D1F] truncate">
                      {p.nickname}
                    </p>
                    <p className="text-[11px] text-[#6F767E]">{p.roleInTeam}</p>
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
                    className="w-20 px-3 py-1.5 rounded-lg bg-white border border-[#D8E0DC] text-right font-mono-tabular text-xs font-bold outline-none focus:border-[#74C686]"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Calculation Summary Box */}
        <div className="rounded-2xl bg-[#385E72] text-white p-4 flex items-center justify-between">
          <div className="space-y-0.5">
            <p className="text-[11px] text-white/75">Kalkulasi Poin Otomatis</p>
            <p className="text-xs font-mono-tabular">
              Placement {previewScore.placementPoints} + Kill {previewScore.killPoints}
              {previewScore.isWinner ? ` · ${meta.winLabel}!` : ''}
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-display font-extrabold font-mono-tabular text-[#82D193]">
              {previewScore.totalPoints}
            </p>
            <p className="text-[10px] text-white/70">Total Poin</p>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-2xl text-xs font-medium flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-[#EAF6ED] text-[#2D7A42]'
                : 'bg-red-50 text-red-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving || teams.length === 0}
          className="w-full py-3 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          {saving ? 'Mempublikasikan Skor...' : `Publikasikan Skor ${meta.unitLabel}`}
        </button>
      </form>

      {/* Match Results Audit List */}
      <div className="lg:col-span-3 bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4">
        <div>
          <h3 className="text-base font-display font-bold text-[#1A1D1F]">
            Riwayat Input {meta.unitLabel} ({sortedResults.length})
          </h3>
          <p className="text-xs text-[#6F767E]">
            Audit atau hapus hasil jika terjadi kesalahan input
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#EEF2EF] text-[11px] font-semibold text-[#6F767E]">
                <th className="py-2 pr-3">{meta.unitLabel}</th>
                <th className="py-2 px-3">Tim</th>
                <th className="py-2 px-3 text-right">Rank</th>
                <th className="py-2 px-3 text-right">Place</th>
                <th className="py-2 px-3 text-right">Kill</th>
                <th className="py-2 px-3 text-right">Total</th>
                <th className="py-2 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F6F4]">
              {sortedResults.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#6F767E]">
                    Belum ada skor yang diinput untuk cabang ini.
                  </td>
                </tr>
              ) : (
                sortedResults.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F8FAF9]">
                    <td className="py-2.5 pr-3 font-mono-tabular font-semibold text-[#1A1D1F]">
                      #{r.matchNumber} · {r.mapName}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-[#1A1D1F]">
                      {r.teamName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular">
                      #{r.placement}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[#6F767E]">
                      {r.placementPoints}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[#385E72] font-semibold">
                      {r.teamKills}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular font-extrabold text-[#2D7A42]">
                      {r.totalPoints}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteResult(r)}
                        aria-label="Hapus hasil match"
                        className="p-1.5 rounded-lg text-[#6F767E] hover:text-red-600 hover:bg-red-50 cursor-pointer"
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

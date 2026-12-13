import { useState } from 'react';
import { GitBranch, Plus, Save, Trash2 } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import type {
  BracketStage,
  MatchStatus,
  MlBracketMatch,
  Team,
} from '../../types/database.ts';
import { auth, db, handleFirestoreError, OperationType } from '../../lib/firebase.ts';
import { StatusBadge } from '../shared/StatusBadge.tsx';

interface MlBracketEditorProps {
  seasonId: string;
  matches: MlBracketMatch[];
  teams: Team[];
  actorRoleLabel: string;
}

export function MlBracketEditor({
  seasonId,
  matches,
  teams,
  actorRoleLabel,
}: MlBracketEditorProps) {
  const [creating, setCreating] = useState(false);
  const [matchLabel, setMatchLabel] = useState('Quarter Final 1');
  const [stage, setStage] = useState<BracketStage>('QUARTERFINAL');
  const [roundOrder, setRoundOrder] = useState(1);
  const [bestOf, setBestOf] = useState<1 | 3 | 5 | 7>(3);
  const [scheduleTime, setScheduleTime] = useState('2026-12-15 19:00 WIB');
  const [teamAId, setTeamAId] = useState('');
  const [teamBId, setTeamBId] = useState('');
  const [nextMatchId, setNextMatchId] = useState('');
  const [nextSlot, setNextSlot] = useState<'A' | 'B'>('A');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editScoreA, setEditScoreA] = useState(0);
  const [editScoreB, setEditScoreB] = useState(0);
  const [editStatus, setEditStatus] = useState<MatchStatus>('WAITING');
  const [editMvp, setEditMvp] = useState('');
  const [editTeamAId, setEditTeamAId] = useState('');
  const [editTeamBId, setEditTeamBId] = useState('');
  const [saving, setSaving] = useState(false);

  const handleGenerateTemplate = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setSaving(true);
    const now = serverTimestamp();
    const t = teams;
    const prefix = `ml_${Date.now().toString(36)}`;
    const sf1Id = `${prefix}_sf1`;
    const sf2Id = `${prefix}_sf2`;
    const gfId = `${prefix}_gf`;

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'ml_brackets', sf1Id), {
        seasonId,
        stage: 'SEMIFINAL',
        roundOrder: 1,
        slotIndex: 0,
        matchLabel: 'Semi Final 1',
        bestOf: 3,
        scheduleTime: 'Hari Ini 19:00 WIB',
        teamAId: t[0]?.id ?? null,
        teamAName: t[0]?.name ?? 'TBD Slot 1',
        teamBId: t[1]?.id ?? null,
        teamBName: t[1]?.name ?? 'TBD Slot 2',
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        winnerName: null,
        nextMatchId: gfId,
        nextSlot: 'A',
        status: 'WAITING',
        mvpPlayerName: null,
        updatedBy: uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'ml_brackets', sf2Id), {
        seasonId,
        stage: 'SEMIFINAL',
        roundOrder: 1,
        slotIndex: 1,
        matchLabel: 'Semi Final 2',
        bestOf: 3,
        scheduleTime: 'Hari Ini 20:30 WIB',
        teamAId: t[2]?.id ?? null,
        teamAName: t[2]?.name ?? 'TBD Slot 3',
        teamBId: t[3]?.id ?? null,
        teamBName: t[3]?.name ?? 'TBD Slot 4',
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        winnerName: null,
        nextMatchId: gfId,
        nextSlot: 'B',
        status: 'WAITING',
        mvpPlayerName: null,
        updatedBy: uid,
        createdAt: now,
        updatedAt: now,
      });

      batch.set(doc(db, 'ml_brackets', gfId), {
        seasonId,
        stage: 'FINAL',
        roundOrder: 2,
        slotIndex: 0,
        matchLabel: 'Grand Final',
        bestOf: 5,
        scheduleTime: 'Besok 19:30 WIB',
        teamAId: null,
        teamAName: 'Pemenang SF 1',
        teamBId: null,
        teamBName: 'Pemenang SF 2',
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        winnerName: null,
        nextMatchId: null,
        nextSlot: null,
        status: 'WAITING',
        mvpPlayerName: null,
        updatedBy: uid,
        createdAt: now,
        updatedAt: now,
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'ml_brackets');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setSaving(true);
    const id = `ml_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const teamA = teams.find((t) => t.id === teamAId);
    const teamB = teams.find((t) => t.id === teamBId);
    const now = serverTimestamp();

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'ml_brackets', id), {
        seasonId,
        stage,
        roundOrder,
        slotIndex: matches.length,
        matchLabel: matchLabel.trim() || 'Match MLBB',
        bestOf,
        scheduleTime: scheduleTime.trim() || 'Segera',
        teamAId: teamA?.id ?? null,
        teamAName: teamA?.name ?? 'TBD Tim A',
        teamBId: teamB?.id ?? null,
        teamBName: teamB?.name ?? 'TBD Tim B',
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        winnerName: null,
        nextMatchId: nextMatchId || null,
        nextSlot: nextMatchId ? nextSlot : null,
        status: 'WAITING',
        mvpPlayerName: null,
        updatedBy: uid,
        createdAt: now,
        updatedAt: now,
      });
      await batch.commit();
      setCreating(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `ml_brackets/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (m: MlBracketMatch) => {
    setEditingId(m.id);
    setEditScoreA(m.scoreA);
    setEditScoreB(m.scoreB);
    setEditStatus(m.status);
    setEditMvp(m.mvpPlayerName ?? '');
    setEditTeamAId(m.teamAId ?? '');
    setEditTeamBId(m.teamBId ?? '');
  };

  const saveEdit = async (m: MlBracketMatch) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    setSaving(true);

    const teamA = teams.find((t) => t.id === editTeamAId);
    const teamB = teams.find((t) => t.id === editTeamBId);
    const resolvedAName = teamA?.name ?? m.teamAName;
    const resolvedBName = teamB?.name ?? m.teamBName;
    const resolvedAId = teamA?.id ?? m.teamAId ?? null;
    const resolvedBId = teamB?.id ?? m.teamBId ?? null;

    let winnerId: string | null = null;
    let winnerName: string | null = null;
    if (editStatus === 'DONE' && editScoreA !== editScoreB) {
      if (editScoreA > editScoreB) {
        winnerId = resolvedAId;
        winnerName = resolvedAName;
      } else {
        winnerId = resolvedBId;
        winnerName = resolvedBName;
      }
    }

    const now = serverTimestamp();

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'ml_brackets', m.id), {
        teamAId: resolvedAId,
        teamAName: resolvedAName,
        teamBId: resolvedBId,
        teamBName: resolvedBName,
        scoreA: Math.max(0, editScoreA),
        scoreB: Math.max(0, editScoreB),
        winnerId,
        winnerName,
        status: editStatus,
        mvpPlayerName: editMvp.trim() || null,
        updatedBy: uid,
        updatedAt: now,
      });

      // Auto-advance winner to next bracket node!
      if (winnerName && m.nextMatchId && m.nextSlot) {
        const nextExists = matches.some((nm) => nm.id === m.nextMatchId);
        if (nextExists) {
          batch.update(
            doc(db, 'ml_brackets', m.nextMatchId),
            m.nextSlot === 'A'
              ? {
                  teamAId: winnerId,
                  teamAName: winnerName,
                  updatedBy: uid,
                  updatedAt: now,
                }
              : {
                  teamBId: winnerId,
                  teamBName: winnerName,
                  updatedBy: uid,
                  updatedAt: now,
                },
          );
        }
      }

      batch.set(doc(db, 'activity_feed', `feed_ml_${Date.now()}`), {
        seasonId,
        game: 'ml',
        title: `${m.matchLabel}: ${resolvedAName} (${editScoreA}) vs (${editScoreB}) ${resolvedBName}`,
        subtitle: winnerName
          ? `Pemenang lolos: ${winnerName}`
          : `Status: ${editStatus} · BO${m.bestOf}`,
        teamName: winnerName ?? resolvedAName,
        crestUrl: teamA?.crestUrl ?? teamB?.crestUrl ?? 'svg:sage',
        status: editStatus,
        actorRoleLabel,
        createdBy: uid,
        createdAt: now,
      });

      await batch.commit();
      setEditingId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `ml_brackets/${m.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'ml_brackets', matchId));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ml_brackets/${matchId}`);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-display font-bold text-[#1A1D1F]">
            Atur Sket & Skor Bracket — Mobile Legends
          </h3>
          <p className="text-xs text-[#6F767E]">
            Skor berstatus Done otomatis meloloskan pemenang ke babak berikutnya
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleGenerateTemplate()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F6F5] hover:bg-[#E7ECE9] text-xs font-semibold text-[#1A1D1F] cursor-pointer"
          >
            <GitBranch className="w-3.5 h-3.5 text-[#385E72]" />
            Buat Template 4-Tim (SF + Final)
          </button>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Match Sket
          </button>
        </div>
      </div>

      {creating && (
        <form
          onSubmit={handleCreateMatch}
          className="p-4 rounded-2xl bg-[#F8FAF9] border border-[#DCE5DF] grid grid-cols-1 sm:grid-cols-4 gap-3"
        >
          <input
            type="text"
            placeholder="Label (mis. Quarter Final 1)"
            value={matchLabel}
            onChange={(e) => setMatchLabel(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
          />
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value as BracketStage)}
            className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
          >
            <option value="GROUP">Fase Grup</option>
            <option value="QUARTERFINAL">Perempat Final</option>
            <option value="SEMIFINAL">Semi Final</option>
            <option value="THIRD_PLACE">Juara 3</option>
            <option value="FINAL">Grand Final</option>
          </select>
          <input
            type="number"
            min={1}
            max={6}
            value={roundOrder}
            onChange={(e) => setRoundOrder(Number(e.target.value))}
            placeholder="Urutan Babak (1-6)"
            className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs font-mono-tabular outline-none"
          />
          <select
            value={bestOf}
            onChange={(e) => setBestOf(Number(e.target.value) as 1 | 3 | 5 | 7)}
            className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
          >
            <option value={1}>Best of 1</option>
            <option value={3}>Best of 3</option>
            <option value={5}>Best of 5</option>
            <option value={7}>Best of 7</option>
          </select>
          <select
            value={teamAId}
            onChange={(e) => setTeamAId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
          >
            <option value="">-- Pilih Tim A (atau TBD) --</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={teamBId}
            onChange={(e) => setTeamBId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
          >
            <option value="">-- Pilih Tim B (atau TBD) --</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={scheduleTime}
            onChange={(e) => setScheduleTime(e.target.value)}
            placeholder="Jadwal Match"
            className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
          />
          <div className="flex gap-2">
            <select
              value={nextMatchId}
              onChange={(e) => setNextMatchId(e.target.value)}
              className="flex-1 px-2.5 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
            >
              <option value="">Lolos ke: (Tidak Ada)</option>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.matchLabel}
                </option>
              ))}
            </select>
            {nextMatchId && (
              <select
                value={nextSlot}
                onChange={(e) => setNextSlot(e.target.value as 'A' | 'B')}
                className="w-16 px-2 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
              >
                <option value="A">Slot A</option>
                <option value="B">Slot B</option>
              </select>
            )}
          </div>

          <div className="sm:col-span-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-4 py-2 rounded-full bg-white border border-[#E6EBE8] text-xs font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full bg-[#385E72] text-white text-xs font-bold cursor-pointer"
            >
              Simpan Node Sket
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {matches.map((m) => {
          const isEditing = editingId === m.id;
          return (
            <div
              key={m.id}
              className="p-4 rounded-2xl border border-[#E5EAE7] bg-[#F9FBFA] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-[#1A1D1F]">
                    {m.matchLabel} (BO{m.bestOf})
                  </p>
                  <p className="text-[11px] text-[#6F767E]">
                    {m.scheduleTime} · Babak {m.roundOrder}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={m.status} />
                  <button
                    type="button"
                    onClick={() => void handleDeleteMatch(m.id)}
                    className="p-1.5 rounded-lg text-[#6F767E] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="Hapus match"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {isEditing ? (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={editTeamAId}
                      onChange={(e) => setEditTeamAId(e.target.value)}
                      className="col-span-9 px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
                    >
                      <option value="">{m.teamAName}</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={7}
                      value={editScoreA}
                      onChange={(e) => setEditScoreA(Number(e.target.value))}
                      className="col-span-3 px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs font-mono-tabular font-bold text-center outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={editTeamBId}
                      onChange={(e) => setEditTeamBId(e.target.value)}
                      className="col-span-9 px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
                    >
                      <option value="">{m.teamBName}</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={7}
                      value={editScoreB}
                      onChange={(e) => setEditScoreB(Number(e.target.value))}
                      className="col-span-3 px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs font-mono-tabular font-bold text-center outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as MatchStatus)}
                      className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
                    >
                      <option value="WAITING">Waiting</option>
                      <option value="LIVE">Live</option>
                      <option value="DONE">Done (Loloskan Pemenang)</option>
                    </select>
                    <input
                      type="text"
                      value={editMvp}
                      onChange={(e) => setEditMvp(e.target.value)}
                      placeholder="MVP Match"
                      className="px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3.5 py-1.5 rounded-full bg-white border border-[#E6EBE8] text-xs font-semibold cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveEdit(m)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#74C686] text-white text-xs font-bold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan & Update Sket
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="text-xs space-y-1 min-w-0">
                    <p className="font-semibold text-[#1A1D1F] truncate">
                      {m.teamAName}{' '}
                      <span className="font-mono-tabular font-extrabold text-[#385E72]">
                        {m.scoreA}
                      </span>{' '}
                      –{' '}
                      <span className="font-mono-tabular font-extrabold text-[#385E72]">
                        {m.scoreB}
                      </span>{' '}
                      {m.teamBName}
                    </p>
                    {m.winnerName && (
                      <p className="text-[11px] font-semibold text-[#2D7A42]">
                        Lolos: {m.winnerName}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(m)}
                    className="px-3.5 py-1.5 rounded-full bg-white hover:bg-[#EAF6ED] border border-[#DCE5DF] text-xs font-semibold text-[#1A1D1F] shrink-0 cursor-pointer"
                  >
                    Update Skor
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

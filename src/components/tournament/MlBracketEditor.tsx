import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { GitBranch, Plus, Save, Trash2 } from 'lucide-react';
import type {
  BracketStage,
  MatchStatus,
  MlBracketMatch,
  Player,
  Season,
  Team,
} from '../../types/database.ts';
import { apiDelete, apiPatch, apiPost } from '../../lib/api.ts';
import { useToast } from '../../lib/toast.tsx';
import { StatusBadge } from '../shared/StatusBadge.tsx';
import { TournamentScoringGuide } from './TournamentScoringGuide.tsx';

interface MlBracketEditorProps {
  seasonId: string;
  matches: MlBracketMatch[];
  teams: Team[];
  players?: Player[];
  actorRoleLabel: string;
}

export function MlBracketEditor({
  seasonId,
  matches,
  teams,
  players = [],
}: MlBracketEditorProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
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

  const refreshBrackets = (targetSeasonId?: string | null) => {
    const sid = targetSeasonId ?? seasonId;
    void queryClient.invalidateQueries({ queryKey: ['ml_brackets', sid] });
    void queryClient.invalidateQueries({ queryKey: ['activity_feed', sid] });
  };

  const syncResolvedSeason = (season?: Season | null) => {
    if (!season) return;
    queryClient.setQueryData<Season[]>(['seasons'], (prev = []) =>
      prev.some((s) => s.id === season.id) ? prev : [season, ...prev],
    );
  };

  const handleGenerateTemplate = async () => {
    setSaving(true);
    try {
      const resp = await apiPost<{
        ok: boolean;
        season?: Season | null;
        matches?: MlBracketMatch[];
      }>('/api/ml-brackets/template', { seasonId: seasonId || 'auto' });
      syncResolvedSeason(resp.season);
      const targetSid = resp.season?.id ?? seasonId;
      if (resp.matches && resp.matches.length > 0 && targetSid) {
        queryClient.setQueryData<MlBracketMatch[]>(
          ['ml_brackets', targetSid],
          (prev = []) => [...prev, ...resp.matches!],
        );
      } else {
        refreshBrackets(targetSid);
      }
      toast.success('Template sket ML dibuat', 'Match Semi Final & Grand Final siap diisi.');
    } catch (err) {
      toast.error(
        'Gagal membuat template sket',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const resp = await apiPost<{
        id: string;
        season?: Season | null;
        match?: MlBracketMatch;
      }>('/api/ml-brackets', {
        seasonId: seasonId || 'auto',
        stage,
        roundOrder,
        slotIndex: matches.length,
        matchLabel: matchLabel.trim() || 'Match MLBB',
        bestOf,
        scheduleTime: scheduleTime.trim() || 'Segera',
        teamAId: teamAId || null,
        teamBId: teamBId || null,
        nextMatchId: nextMatchId || null,
        nextSlot: nextMatchId ? nextSlot : null,
      });
      syncResolvedSeason(resp.season);
      const targetSid = resp.season?.id ?? seasonId;
      if (resp.match && targetSid) {
        queryClient.setQueryData<MlBracketMatch[]>(
          ['ml_brackets', targetSid],
          (prev = []) => [...prev, resp.match!],
        );
      } else {
        refreshBrackets(targetSid);
      }
      setCreating(false);
      toast.success('Node sket ditambahkan', matchLabel.trim() || 'Match MLBB');
    } catch (err) {
      toast.error(
        'Gagal menambah match sket',
        err instanceof Error ? err.message : undefined,
      );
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
    const cleanA = Math.max(0, editScoreA);
    const cleanB = Math.max(0, editScoreB);
    if (editStatus === 'DONE' && cleanA === cleanB) {
      toast.error(
        'Skor Seri Tidak Sah',
        'Tentukan pemenang dengan skor berbeda sebelum menandai Selesai.',
      );
      return;
    }

    setSaving(true);
    try {
      await apiPatch(`/api/ml-brackets/${encodeURIComponent(m.id)}`, {
        teamAId: editTeamAId || null,
        teamBId: editTeamBId || null,
        scoreA: cleanA,
        scoreB: cleanB,
        status: editStatus,
        mvpPlayerName: editMvp.trim() || null,
      });

      const resolvedA = teams.find((t) => t.id === editTeamAId);
      const resolvedB = teams.find((t) => t.id === editTeamBId);
      const resolvedAName = resolvedA?.name ?? m.teamAName;
      const resolvedBName = resolvedB?.name ?? m.teamBName;
      const winnerId =
        editStatus === 'DONE'
          ? cleanA > cleanB
            ? (resolvedA?.id ?? m.teamAId ?? null)
            : (resolvedB?.id ?? m.teamBId ?? null)
          : null;
      const winnerName =
        editStatus === 'DONE'
          ? cleanA > cleanB
            ? resolvedAName
            : resolvedBName
          : null;

      queryClient.setQueryData<MlBracketMatch[]>(
        ['ml_brackets', seasonId],
        (prev = []) =>
          prev.map((row) => {
            if (row.id === m.id) {
              return {
                ...row,
                teamAId: resolvedA?.id ?? m.teamAId ?? null,
                teamAName: resolvedAName,
                teamBId: resolvedB?.id ?? m.teamBId ?? null,
                teamBName: resolvedBName,
                scoreA: cleanA,
                scoreB: cleanB,
                status: editStatus,
                mvpPlayerName: editMvp.trim() || null,
                winnerId,
                winnerName,
              };
            }
            if (winnerName && m.nextMatchId === row.id && m.nextSlot) {
              return m.nextSlot === 'A'
                ? { ...row, teamAId: winnerId, teamAName: winnerName }
                : { ...row, teamBId: winnerId, teamBName: winnerName };
            }
            return row;
          }),
      );

      setEditingId(null);
      toast.success(
        'Skor bracket disimpan',
        editStatus === 'DONE'
          ? `${m.matchLabel} selesai & pemenang otomatis lolos.`
          : `${m.matchLabel} diperbarui.`,
      );
    } catch (err) {
      toast.error(
        'Gagal menyimpan skor bracket',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    const key = ['ml_brackets', seasonId];
    const prevMatches = queryClient.getQueryData<MlBracketMatch[]>(key);
    queryClient.setQueryData<MlBracketMatch[]>(key, (prev = []) =>
      prev.filter((row) => row.id !== matchId),
    );
    try {
      await apiDelete(`/api/ml-brackets/${encodeURIComponent(matchId)}`);
      toast.info('Match bracket dihapus');
    } catch (err) {
      if (prevMatches) queryClient.setQueryData(key, prevMatches);
      toast.error(
        'Gagal menghapus match',
        err instanceof Error ? err.message : undefined,
      );
    }
  };

  return (
    <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
            Sket &amp; Skor Bracket — Mobile Legends
          </h3>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
            Status Selesai otomatis meloloskan pemenang ke babak berikutnya.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleGenerateTemplate()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#1F273B] disabled:opacity-50 text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
          >
            <GitBranch className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#20D8CF]" />
            Buat Template 4-Tim (SF + Final)
          </button>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer shadow-sm"
          >
            <Plus className="w-3.5 h-3.5 text-[#50F020]" />
            Tambah Match Sket
          </button>
        </div>
      </div>

      <TournamentScoringGuide game="ml" />

      {creating && (
        <form
          onSubmit={handleCreateMatch}
          className="p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] grid grid-cols-1 sm:grid-cols-4 gap-3"
        >
          <input
            type="text"
            placeholder="Label (mis. Quarter Final 1)"
            value={matchLabel}
            onChange={(e) => setMatchLabel(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
          />
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value as BracketStage)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none"
          />
          <select
            value={bestOf}
            onChange={(e) => setBestOf(Number(e.target.value) as 1 | 3 | 5 | 7)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
          >
            <option value={1}>Best of 1</option>
            <option value={3}>Best of 3</option>
            <option value={5}>Best of 5</option>
            <option value={7}>Best of 7</option>
          </select>
          <select
            value={teamAId}
            onChange={(e) => setTeamAId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
          />
          <div className="flex gap-2">
            <select
              value={nextMatchId}
              onChange={(e) => setNextMatchId(e.target.value)}
              className="flex-1 px-2.5 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
                className="w-16 px-2 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
              className="px-4 py-2 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer shadow-sm"
            >
              Simpan Node Sket
            </button>
          </div>
        </form>
      )}

      <div className="h-[440px] min-h-[440px] max-h-[440px] overflow-y-auto pr-1 grid grid-cols-1 md:grid-cols-2 gap-4 content-start">
        {matches.length === 0
          ? ['Perempat Final 1', 'Perempat Final 2', 'Semi Final 1', 'Grand Final'].map(
              (label, idx) => (
                <div
                  key={`empty-ml-editor-${idx}`}
                  className="p-4 rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#334155] bg-[#F4F5FA] dark:bg-[#1B2336] space-y-3 opacity-75"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                        {label} (BO3)
                      </p>
                      <p className="text-[11px] text-[#94A3B8] truncate">
                        Menunggu jadwal · Babak {idx < 2 ? 1 : idx === 2 ? 2 : 3}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#E6EAF2] dark:bg-[#121826] text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                      MENUNGGU
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <p className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
                      Tim A (TBD) 0 – 0 Tim B (TBD)
                    </p>
                    <span className="px-3 py-1.5 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-semibold text-[#94A3B8]">
                      Belum Diisi
                    </span>
                  </div>
                </div>
              ),
            )
          : matches.map((m) => {
          const isEditing = editingId === m.id;
          return (
            <div
              key={m.id}
              className="p-4 rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA] dark:bg-[#1B2336] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                    {m.matchLabel} (BO{m.bestOf})
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {m.scheduleTime} · Babak {m.roundOrder}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={m.status} />
                  <button
                    type="button"
                    onClick={() => void handleDeleteMatch(m.id)}
                    className="p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer"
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
                      className="col-span-9 px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
                      className="col-span-3 px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular font-bold text-center outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={editTeamBId}
                      onChange={(e) => setEditTeamBId(e.target.value)}
                      className="col-span-9 px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
                      className="col-span-3 px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular font-bold text-center outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as MatchStatus)}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                    >
                      <option value="WAITING">Menunggu</option>
                      <option value="LIVE">Berlangsung</option>
                      <option value="DONE">Selesai (Loloskan Pemenang)</option>
                    </select>
                    <div className="relative">
                      <input
                        type="text"
                        list={`ml-mvp-options-${m.id}`}
                        value={editMvp}
                        onChange={(e) => setEditMvp(e.target.value)}
                        placeholder="MVP Pertandingan"
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                      />
                      <datalist id={`ml-mvp-options-${m.id}`}>
                        {players
                          .filter(
                            (p) =>
                              !editTeamAId && !editTeamBId
                                ? true
                                : p.teamId === editTeamAId ||
                                  p.teamId === editTeamBId ||
                                  p.teamId === m.teamAId ||
                                  p.teamId === m.teamBId,
                          )
                          .map((p) => (
                            <option key={p.id} value={p.nickname}>
                              {p.nickname} ({p.teamName})
                            </option>
                          ))}
                      </datalist>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveEdit(m)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer shadow-sm"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Simpan &amp; Perbarui Sket
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="text-xs space-y-1 min-w-0">
                    <p className="font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate">
                      {m.teamAName}{' '}
                      <span className="font-mono-tabular font-extrabold text-[#8652F0] dark:text-[#20D8CF]">
                        {m.scoreA}
                      </span>{' '}
                      –{' '}
                      <span className="font-mono-tabular font-extrabold text-[#8652F0] dark:text-[#20D8CF]">
                        {m.scoreB}
                      </span>{' '}
                      {m.teamBName}
                    </p>
                    {m.winnerName && (
                      <p className="text-[11px] font-semibold text-[#008C5B] dark:text-[#4ADE80] truncate">
                        Lolos: {m.winnerName}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(m)}
                    className="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#121826] hover:bg-[#8652F0]/10 dark:hover:bg-[#1F273B] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#8652F0] dark:text-[#C4B5FD] shrink-0 cursor-pointer"
                  >
                    Perbarui Skor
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

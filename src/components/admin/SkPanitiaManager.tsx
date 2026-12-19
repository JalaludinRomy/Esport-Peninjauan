import { Fragment, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileText, Pencil, Shield, UserPlus } from 'lucide-react';
import type {
  CommitteeRole,
  CommitteeUser,
  DocumentMimeType,
  Season,
} from '../../types/database.ts';
import { apiPatch, apiPost } from '../../lib/api.ts';
import { useToast } from '../../lib/toast.tsx';
import { FileUploader } from '../shared/FileUploader.tsx';
import { UserAvatar } from '../shared/UserAvatar.tsx';

interface SkPanitiaManagerProps {
  seasons: Season[];
  activeSeason: Season | null;
  committeeUsers: CommitteeUser[];
  onPreviewFile: (fileId: string) => void;
  onStatusMessage: (msg: string) => void;
  onErrorMessage: (err: string) => void;
}

const ROLE_LABELS: Record<CommitteeRole, string> = {
  super_admin: 'Super Admin',
  panitia_pubgm: 'Panitia PUBG',
  panitia_ml: 'Panitia ML',
  panitia_ff: 'Panitia FF',
};

const ROLE_USERNAME_PLACEHOLDER: Record<CommitteeRole, string> = {
  super_admin: 'admin',
  panitia_pubgm: 'panitia_pubg',
  panitia_ml: 'panitia_ml',
  panitia_ff: 'panitia_ff',
};

export function SkPanitiaManager({
  seasons,
  activeSeason,
  committeeUsers,
  onPreviewFile,
  onStatusMessage,
  onErrorMessage,
}: SkPanitiaManagerProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [commUsername, setCommUsername] = useState('');
  const [commEmail, setCommEmail] = useState('');
  const [commPassword, setCommPassword] = useState('');
  const [commName, setCommName] = useState('');
  const [commRole, setCommRole] = useState<CommitteeRole>('panitia_pubgm');
  const [commSkRef, setCommSkRef] = useState('SK-001/EP-S3/2026');
  const [creatingComm, setCreatingComm] = useState(false);

  const [editTargetId, setEditTargetId] = useState<string | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<CommitteeRole>('panitia_pubgm');
  const [editSkRef, setEditSkRef] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [skSeasonId, setSkSeasonId] = useState<string>(activeSeason?.id ?? seasons[0]?.id ?? '');
  const selectedSkSeason =
    seasons.find((s) => s.id === (skSeasonId || activeSeason?.id)) ?? activeSeason;

  const handleAttachSkToSeason = async (
    target: Season,
    meta: { fileId: string; fileName: string; mimeType: DocumentMimeType },
  ) => {
    const prevSeasons = queryClient.getQueryData<Season[]>(['seasons']);
    queryClient.setQueryData<Season[]>(['seasons'], (prev = []) =>
      prev.map((s) =>
        s.id === target.id
          ? {
              ...s,
              skFileId: meta.fileId,
              skFileName: meta.fileName,
              skMimeType: meta.mimeType,
            }
          : s,
      ),
    );
    try {
      await apiPatch(`/api/seasons/${encodeURIComponent(target.id)}`, {
        skFileId: meta.fileId,
        skFileName: meta.fileName,
        skMimeType: meta.mimeType,
      });
      const msg = `SK Kepanitiaan "${meta.fileName}" berhasil ditautkan ke ${target.name}.`;
      onStatusMessage(msg);
      toast.success('SK Kepanitiaan tersimpan', `Dokumen "${meta.fileName}" ditautkan ke ${target.name}.`);
    } catch (err) {
      if (prevSeasons) queryClient.setQueryData(['seasons'], prevSeasons);
      const msg = err instanceof Error ? err.message : 'Gagal menautkan dokumen SK.';
      onErrorMessage(msg);
      toast.error('Gagal menautkan SK', msg);
    }
  };

  const handleAddCommitteeUser = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanUsername = commUsername.trim().toLowerCase();
    const cleanEmail = commEmail.trim().toLowerCase();
    if (!cleanUsername && !cleanEmail) {
      toast.error('Data belum lengkap', 'Isi username atau alamat email panitia terlebih dahulu.');
      return;
    }
    if (commPassword.length < 6) {
      toast.error('Kata sandi terlalu pendek', 'Kata sandi awal panitia minimal 6 karakter.');
      return;
    }

    setCreatingComm(true);
    try {
      const resp = await apiPost<{
        id: string;
        username: string;
        user?: CommitteeUser;
      }>('/api/committee', {
        username: cleanUsername || cleanEmail,
        email: cleanEmail || undefined,
        password: commPassword,
        displayName:
          commName.trim() || (cleanUsername || cleanEmail).split('@')[0],
        role: commRole,
        skReference: commSkRef.trim() || 'SK-EP-2026',
      });
      if (resp.user) {
        queryClient.setQueryData<CommitteeUser[]>(
          ['committee_users'],
          (prev = []) => [resp.user!, ...prev.filter((u) => u.id !== resp.user!.id)],
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: ['committee_users'] });
      }
      setCommUsername('');
      setCommEmail('');
      setCommPassword('');
      setCommName('');
      const msg = `Akun ${cleanUsername || cleanEmail} (${ROLE_LABELS[commRole]}) berhasil didaftarkan.`;
      onStatusMessage(msg);
      toast.success('Panitia didaftarkan', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mendaftarkan panitia.';
      onErrorMessage(msg);
      toast.error('Gagal mendaftarkan panitia', msg);
    } finally {
      setCreatingComm(false);
    }
  };

  const handleToggleCommitteeActive = async (id: string, nextActive: boolean) => {
    const prevUsers = queryClient.getQueryData<CommitteeUser[]>(['committee_users']);
    queryClient.setQueryData<CommitteeUser[]>(['committee_users'], (prev = []) =>
      prev.map((u) => (u.id === id ? { ...u, active: nextActive } : u)),
    );
    try {
      await apiPatch(`/api/committee/${encodeURIComponent(id)}`, {
        active: nextActive,
      });
      toast.info(nextActive ? 'Akun panitia diaktifkan' : 'Akun panitia dinonaktifkan');
    } catch (err) {
      if (prevUsers) queryClient.setQueryData(['committee_users'], prevUsers);
      const msg = err instanceof Error ? err.message : 'Gagal mengubah status akun.';
      onErrorMessage(msg);
      toast.error('Gagal mengubah status akun', msg);
    }
  };

  const startEditCommittee = (cu: CommitteeUser) => {
    setEditTargetId(cu.id);
    setEditDisplayName(cu.displayName);
    setEditUsername(cu.username);
    setEditEmail(cu.email);
    setEditRole(cu.role);
    setEditSkRef(cu.skReference);
    setEditActive(cu.active);
    setEditPassword('');
  };

  const handleSaveCommitteeEdit = async (id: string) => {
    const cleanName = editDisplayName.trim();
    const cleanUser = editUsername.trim().toLowerCase();
    const cleanEmail = editEmail.trim().toLowerCase();
    const cleanSk = editSkRef.trim();

    if (cleanName.length < 2) {
      toast.error('Nama belum lengkap', 'Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!/^[a-z0-9._@-]{3,80}$/.test(cleanUser)) {
      toast.error('Username tidak valid', 'Gunakan huruf kecil, angka, titik, garis bawah, atau @.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.error('Email tidak valid', 'Masukkan alamat email yang benar.');
      return;
    }
    if (!cleanSk) {
      toast.error('Nomor SK kosong', 'Nomor SK tugas wajib diisi.');
      return;
    }
    if (editPassword && editPassword.length < 6) {
      toast.error('Kata sandi terlalu pendek', 'Kata sandi baru minimal 6 karakter.');
      return;
    }

    setSavingEdit(true);
    try {
      const resp = await apiPatch<{ ok: boolean; user?: CommitteeUser }>(
        `/api/committee/${encodeURIComponent(id)}`,
        {
          displayName: cleanName,
          username: cleanUser,
          email: cleanEmail,
          role: editRole,
          skReference: cleanSk,
          active: editActive,
          ...(editPassword ? { password: editPassword } : {}),
        },
      );
      if (resp.user) {
        queryClient.setQueryData<CommitteeUser[]>(
          ['committee_users'],
          (prev = []) => prev.map((row) => (row.id === id ? resp.user! : row)),
        );
      } else {
        queryClient.setQueryData<CommitteeUser[]>(
          ['committee_users'],
          (prev = []) =>
            prev.map((row) =>
              row.id === id
                ? {
                    ...row,
                    displayName: cleanName,
                    username: cleanUser,
                    email: cleanEmail,
                    role: editRole,
                    skReference: cleanSk,
                    active: editActive,
                  }
                : row,
            ),
        );
      }
      setEditTargetId(null);
      setEditPassword('');
      const msg = `Akun ${cleanName} (${ROLE_LABELS[editRole]}) berhasil diperbarui.`;
      onStatusMessage(msg);
      toast.success('Akun panitia diperbarui', msg);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memperbarui akun panitia.';
      onErrorMessage(msg);
      toast.error('Pembaruan gagal', msg);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* SK Kepanitiaan Upload via Google Drive */}
      {selectedSkSeason && (
        <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#8652F0]/12 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                  Dokumen SK Kepanitiaan Resmi (PDF / JPEG / PNG)
                </h2>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                  Unggah dokumen SK ke Google Drive dan tautkan ke Season aktif di Supabase
                </p>
              </div>
            </div>

            {seasons.length > 0 && (
              <select
                value={selectedSkSeason.id}
                onChange={(e) => setSkSeasonId(e.target.value)}
                className="px-3.5 py-2 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none shrink-0"
              >
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.status})
                  </option>
                ))}
              </select>
            )}
          </div>

          <FileUploader
            label={`Unggah / Perbarui SK Kepanitiaan — ${selectedSkSeason.name}`}
            category="sk"
            game="all"
            seasonId={selectedSkSeason.id}
            currentFileId={selectedSkSeason.skFileId}
            currentFileName={selectedSkSeason.skFileName}
            currentMimeType={selectedSkSeason.skMimeType}
            onUploaded={(meta) =>
              void handleAttachSkToSeason(selectedSkSeason, meta)
            }
            onPreview={onPreviewFile}
          />
        </div>
      )}

      {/* Panitia Whitelist Form + Locked Table */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        <form
          onSubmit={handleAddCommitteeUser}
          className="lg:col-span-2 bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4 min-w-0"
        >
          <div>
            <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Daftarkan Akun Panitia
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Daftarkan akun panitia sesuai Surat Keputusan resmi.
            </p>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
              Username Panitia
            </label>
            <input
              type="text"
              required
              value={commUsername}
              onChange={(e) => setCommUsername(e.target.value)}
              placeholder={ROLE_USERNAME_PLACEHOLDER[commRole]}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
              Email Panitia
            </label>
            <input
              type="email"
              value={commEmail}
              onChange={(e) => setCommEmail(e.target.value)}
              placeholder="panitia@esportpeninjauan.id"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
              Kata Sandi Awal (Min. 6 Karakter)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={commPassword}
              onChange={(e) => setCommPassword(e.target.value)}
              placeholder="Kata sandi masuk panitia"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              value={commName}
              onChange={(e) => setCommName(e.target.value)}
              placeholder="Nama lengkap panitia"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Peran / Divisi
              </label>
              <select
                value={commRole}
                onChange={(e) => setCommRole(e.target.value as CommitteeRole)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
              >
                <option value="panitia_pubgm">Panitia PUBG</option>
                <option value="panitia_ml">Panitia ML</option>
                <option value="panitia_ff">Panitia FF</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Nomor SK Tugas
              </label>
              <input
                type="text"
                required
                value={commSkRef}
                onChange={(e) => setCommSkRef(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-xs text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creatingComm}
            className="w-full py-3 rounded-full ep-btn-gradient text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            {creatingComm ? 'Mendaftarkan...' : 'Simpan Akun Panitia'}
          </button>
        </form>

        {/* Locked-Height Scrollable Table of Committee Users */}
        <div className="lg:col-span-3 bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                Daftar Akun Panitia &amp; Admin ({committeeUsers.length})
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                Hak akses dibatasi otomatis sesuai divisi pada basis data Supabase.
              </p>
            </div>
            <Shield className="w-5 h-5 text-[#8652F0] dark:text-[#20D8CF] shrink-0" />
          </div>

          <div className="h-[420px] min-h-[420px] max-h-[420px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B]">
            <table className="w-full min-w-[680px] table-fixed text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#F4F5FA] dark:bg-[#1B2336] border-b border-[#E6EAF2] dark:border-[#1F273B]">
                <tr className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <th className="w-[220px] py-3 pl-4 pr-2">Panitia</th>
                  <th className="w-[150px] py-3 px-2">Divisi / SK</th>
                  <th className="w-24 py-3 px-2 text-center">Status</th>
                  <th className="w-40 py-3 pl-2 pr-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#1F273B]">
                {committeeUsers.length === 0 ? (
                  [1, 2, 3, 4, 5, 6].map((slotIdx) => (
                    <tr
                      key={`empty-comm-${slotIdx}`}
                      className="text-[#94A3B8] dark:text-[#64748B] opacity-70"
                    >
                      <td className="py-3 pl-4 pr-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold truncate">
                              {slotIdx === 1
                                ? 'Belum ada panitia tambahan'
                                : `Slot Panitia #${slotIdx}`}
                            </p>
                            <p className="text-[11px] font-mono-tabular truncate">
                              —
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2 truncate">—</td>
                      <td className="py-3 px-2 text-center">—</td>
                      <td className="py-3 pl-2 pr-4 text-right">—</td>
                    </tr>
                  ))
                ) : (
                  committeeUsers.map((cu) => {
                    const isEditing = editTargetId === cu.id;
                    return (
                      <Fragment key={cu.id}>
                        <tr
                          className={`transition-colors ${
                            isEditing
                              ? 'bg-[#8652F0]/10 dark:bg-[#8652F0]/15'
                              : 'hover:bg-[#F4F5FA] dark:hover:bg-[#1B2336]/70'
                          }`}
                        >
                          <td className="py-3 pl-4 pr-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar
                                name={cu.displayName}
                                avatarUrl={cu.avatarUrl}
                                avatarFileId={cu.avatarFileId}
                                size="sm"
                              />
                              <div className="min-w-0 flex-1">
                                <p
                                  title={cu.displayName}
                                  className="font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                                >
                                  {cu.displayName}
                                </p>
                                <p
                                  title={`@${cu.username} · ${cu.email}`}
                                  className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-mono-tabular truncate"
                                >
                                  @{cu.username} · {cu.email}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-2">
                            <p className="font-semibold text-[#8652F0] dark:text-[#C4B5FD] truncate">
                              {ROLE_LABELS[cu.role]}
                            </p>
                            <p
                              title={cu.skReference}
                              className="text-[11px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8] truncate"
                            >
                              {cu.skReference}
                            </p>
                          </td>

                          <td className="py-3 px-2 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                void handleToggleCommitteeActive(
                                  cu.id,
                                  !cu.active,
                                )
                              }
                              className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                                cu.active
                                  ? 'bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[#008C5B] dark:text-[#4ADE80]'
                                  : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                              }`}
                            >
                              {cu.active ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </td>

                          <td className="py-3 pl-2 pr-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditTargetId(null);
                                } else {
                                  startEditCommittee(cu);
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                                isEditing
                                  ? 'bg-[#8652F0] text-white'
                                  : 'bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#1F273B] text-[#12161F] dark:text-[#F1F5F9]'
                              }`}
                            >
                              <Pencil
                                className={`w-3 h-3 ${
                                  isEditing ? 'text-white' : 'text-[#8652F0] dark:text-[#C4B5FD]'
                                }`}
                              />
                              {isEditing ? 'Tutup' : 'Edit'}
                            </button>
                          </td>
                        </tr>

                        {isEditing && (
                          <tr key={`${cu.id}-edit`}>
                            <td
                              colSpan={4}
                              className="p-4 bg-[#F4F5FA] dark:bg-[#1B2336] border-t border-b border-[#8652F0]/35 dark:border-[#8652F0]/40"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    Nama Lengkap
                                  </label>
                                  <input
                                    type="text"
                                    value={editDisplayName}
                                    onChange={(e) => setEditDisplayName(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    Username
                                  </label>
                                  <input
                                    type="text"
                                    value={editUsername}
                                    onChange={(e) => setEditUsername(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    Email
                                  </label>
                                  <input
                                    type="email"
                                    value={editEmail}
                                    onChange={(e) => setEditEmail(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    Peran / Divisi
                                  </label>
                                  <select
                                    value={editRole}
                                    onChange={(e) =>
                                      setEditRole(e.target.value as CommitteeRole)
                                    }
                                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
                                  >
                                    <option value="panitia_pubgm">Panitia PUBG</option>
                                    <option value="panitia_ml">Panitia ML</option>
                                    <option value="panitia_ff">Panitia FF</option>
                                    <option value="super_admin">Super Admin</option>
                                  </select>
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    Nomor SK Tugas
                                  </label>
                                  <input
                                    type="text"
                                    value={editSkRef}
                                    onChange={(e) => setEditSkRef(e.target.value)}
                                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    Kata Sandi Baru (Opsional)
                                  </label>
                                  <input
                                    type="password"
                                    value={editPassword}
                                    onChange={(e) => setEditPassword(e.target.value)}
                                    placeholder="Kosongkan jika tetap"
                                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
                                  />
                                </div>
                              </div>

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={editActive}
                                    onChange={(e) => setEditActive(e.target.checked)}
                                    className="w-4 h-4 accent-[#8652F0] rounded"
                                  />
                                  <span>Akun Aktif</span>
                                </label>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditTargetId(null);
                                      setEditPassword('');
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingEdit}
                                    onClick={() => void handleSaveCommitteeEdit(cu.id)}
                                    className="py-2 px-4 rounded-xl ep-btn-gradient text-white text-xs font-bold disabled:opacity-60 cursor-pointer shadow-sm"
                                  >
                                    {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

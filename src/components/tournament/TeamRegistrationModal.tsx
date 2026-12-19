import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Loader2, Plus, RotateCcw, Trash2, Upload, UserPlus, X } from 'lucide-react';
import type {
  ActivityFeedItem,
  DocumentMimeType,
  GameSlug,
  Player,
  Season,
  Team,
} from '../../types/database.ts';
import { apiPost } from '../../lib/api.ts';
import {
  GAME_META,
  TEAM_CREST_PRESETS,
} from '../../lib/assets.ts';
import { uploadTournamentDocument } from '../../lib/storage.ts';
import { useToast } from '../../lib/toast.tsx';
import { FileUploader } from '../shared/FileUploader.tsx';
import { PlayerAvatar } from '../shared/PlayerAvatar.tsx';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';

interface RosterDraft {
  nickname: string;
  inGameId: string;
  roleInTeam: string;
  photoUrl: string | null;
  photoFileId: string | null;
}

interface TeamRegistrationModalProps {
  open: boolean;
  seasonId: string;
  game: GameSlug;
  actorRoleLabel: string;
  onClose: () => void;
  onPreviewDoc: (fileId: string) => void;
}

export function TeamRegistrationModal({
  open,
  seasonId,
  game,
  onClose,
  onPreviewDoc,
}: TeamRegistrationModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const defaultRole = GAME_META[game].roles[0] ?? 'Player';
  const [name, setName] = useState('');
  const [shortTag, setShortTag] = useState('');
  const [crestUrl, setCrestUrl] = useState(TEAM_CREST_PRESETS[0].url);
  const [status, setStatus] = useState<'VERIFIED' | 'PENDING'>('VERIFIED');
  const [docMeta, setDocMeta] = useState<{
    fileId: string;
    fileName: string;
    mimeType: DocumentMimeType;
  } | null>(null);
  const isMl = game === 'ml';
  const minPlayers = isMl ? 5 : 1;
  const maxPlayers = 5;

  const buildDefaultRoster = (targetGame: GameSlug): RosterDraft[] => {
    const roles = GAME_META[targetGame].roles;
    const count = targetGame === 'ml' ? 5 : 4;
    return Array.from({ length: count }, (_, idx) => ({
      nickname: '',
      inGameId: '',
      roleInTeam: roles[idx] ?? roles[0] ?? 'Player',
      photoUrl: null,
      photoFileId: null,
    }));
  };

  const [roster, setRoster] = useState<RosterDraft[]>(() => buildDefaultRoster(game));
  const [uploadingPhotoIdx, setUploadingPhotoIdx] = useState<number | null>(null);
  const [uploadingTeamLogo, setUploadingTeamLogo] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setRoster(buildDefaultRoster(game));
    }
  }, [open, game]);

  if (!open) return null;

  const addPlayerRow = () => {
    if (roster.length >= maxPlayers) return;
    setRoster([
      ...roster,
      {
        nickname: '',
        inGameId: '',
        roleInTeam: GAME_META[game].roles[roster.length] ?? defaultRole,
        photoUrl: null,
        photoFileId: null,
      },
    ]);
  };

  const removePlayerRow = (idx: number) => {
    if (roster.length <= minPlayers) return;
    setRoster(roster.filter((_, i) => i !== idx));
  };

  const updatePlayer = (
    idx: number,
    patch: Partial<RosterDraft>,
  ) => {
    setRoster(roster.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const uploadSeasonId = seasonId || `${game}_season_1`;

  const handleUploadTeamLogo = async (file: File | undefined) => {
    if (!file) return;
    setUploadingTeamLogo(true);
    try {
      const res = await uploadTournamentDocument({
        file,
        category: 'team_logo',
        folderType: 'team_logo',
        game,
        seasonId: uploadSeasonId,
        imageOnly: true,
        allowPng: true,
      });
      setCrestUrl(res.fileId);
      toast.success(
        'Logo Tim Diunggah',
        res.source === 'google_drive'
          ? 'Tersimpan di Google Drive (folder 04 - Logo Team).'
          : 'Tersimpan di Cloud Web.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah logo tim.';
      toast.error('Unggah Logo Tim Gagal', msg);
    } finally {
      setUploadingTeamLogo(false);
    }
  };

  const handleUploadPlayerPhoto = async (idx: number, file: File | undefined) => {
    if (!file) return;
    setUploadingPhotoIdx(idx);
    try {
      const res = await uploadTournamentDocument({
        file,
        category: 'player_photo',
        folderType: 'player_photo',
        game,
        seasonId: uploadSeasonId,
        imageOnly: true,
        allowPng: true,
      });
      updatePlayer(idx, {
        photoFileId: res.fileId,
        photoUrl: null,
      });
      toast.success(
        'Foto Peserta Diunggah',
        res.source === 'google_drive'
          ? 'Tersimpan di Google Drive (folder 07 - Foto Peserta).'
          : 'Tersimpan di Cloud Web.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah foto peserta.';
      toast.error('Unggah Foto Gagal', msg);
    } finally {
      setUploadingPhotoIdx(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanName = name.trim();
    const cleanTag = shortTag.trim().toUpperCase().slice(0, 8);
    const validPlayers = roster.filter((p) => p.nickname.trim().length >= 2);

    if (cleanName.length < 2 || cleanTag.length < 2) {
      toast.error('Data Belum Lengkap', 'Nama tim dan tag singkat wajib diisi.');
      return;
    }

    if (isMl && validPlayers.length !== 5) {
      toast.error(
        'Roster Mobile Legends Belum Lengkap',
        'Untuk Mobile Legends, satu tim wajib memiliki tepat 5 pemain roster.',
      );
      return;
    }

    if (validPlayers.length === 0) {
      toast.error('Data Belum Lengkap', 'Isi minimal satu pemain dengan nama panggilan yang sah.');
      return;
    }

    setSaving(true);
    try {
      const resp = await apiPost<{
        id: string;
        season?: Season | null;
        team?: Team;
        players?: Player[];
        feedItem?: ActivityFeedItem;
      }>('/api/teams', {
        seasonId: seasonId || 'auto',
        game,
        name: cleanName,
        shortTag: cleanTag,
        crestUrl,
        status,
        docFileId: docMeta?.fileId ?? null,
        docFileName: docMeta?.fileName ?? null,
        docMimeType: docMeta?.mimeType ?? null,
        roster: validPlayers.slice(0, 5),
      });
      const resolvedSeasonId = resp.team?.seasonId ?? resp.season?.id ?? seasonId;
      if (resp.season) {
        queryClient.setQueryData<Season[]>(['seasons'], (prev = []) =>
          prev.some((s) => s.id === resp.season!.id)
            ? prev
            : [resp.season!, ...prev],
        );
        void queryClient.invalidateQueries({ queryKey: ['seasons'] });
      }
      if (resp.team && resolvedSeasonId) {
        queryClient.setQueryData<Team[]>(
          ['teams', resolvedSeasonId, game],
          (prev = []) => [...prev, resp.team!],
        );
      }
      if (resp.players && resp.players.length > 0 && resolvedSeasonId) {
        queryClient.setQueryData<Player[]>(
          ['players', resolvedSeasonId, game],
          (prev = []) => [...prev, ...resp.players!],
        );
      }
      if (resp.feedItem && resolvedSeasonId) {
        queryClient.setQueryData<ActivityFeedItem[]>(
          ['activity_feed', resolvedSeasonId],
          (prev = []) => [resp.feedItem!, ...prev].slice(0, 40),
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
      void queryClient.invalidateQueries({ queryKey: ['players'] });
      void queryClient.invalidateQueries({ queryKey: ['activity_feed'] });

      setName('');
      setShortTag('');
      setDocMeta(null);
      setRoster(buildDefaultRoster(game));
      toast.success('Tim Terdaftar', `${cleanName} (${cleanTag}) ditambahkan ke ${GAME_META[game].name}.`);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mendaftarkan tim.';
      toast.error('Pendaftaran Gagal', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white dark:bg-[#121826] rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-[#E6EAF2] dark:border-[#1F273B] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6EAF2] dark:border-[#1F273B]">
          <div className="min-w-0">
            <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
              Daftar Tim & Roster — {GAME_META[game].name}
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
              {isMl
                ? 'Wajib 5 pemain per tim (Jungler, Gold, EXP, Mid, Roamer) lengkap dengan foto & dokumen verifikasi'
                : 'Maksimal 5 pemain per tim lengkap dengan foto player & dokumen verifikasi (PDF/JPEG/PNG via Google Drive)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#1F273B] text-[#12161F] dark:text-[#F1F5F9] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Nama Tim
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Garuda Esport"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Tag (2-6 Huruf)
              </label>
              <input
                type="text"
                required
                maxLength={6}
                value={shortTag}
                onChange={(e) => setShortTag(e.target.value.toUpperCase())}
                placeholder="GRDA"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-transparent focus:border-[#8652F0] focus:bg-white dark:focus:bg-[#121826] text-sm text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular uppercase outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Logo / Emblem Tim
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {TEAM_CREST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCrestUrl(preset.url)}
                    className={`p-1 rounded-2xl border-2 transition-colors cursor-pointer ${
                      crestUrl === preset.url
                        ? 'border-[#8652F0] bg-[#8652F0]/15 dark:bg-[#8652F0]/20'
                        : 'border-transparent bg-[#F4F5FA] dark:bg-[#1B2336]'
                    }`}
                    title={preset.label}
                  >
                    <TeamAvatar
                      name={name || preset.label}
                      shortTag={shortTag || 'TM'}
                      crestUrl={preset.url}
                      size="sm"
                    />
                  </button>
                ))}
                {!crestUrl.startsWith('svg:') && (
                  <div className="flex items-center gap-1.5 pl-1">
                    <div className="p-1 rounded-2xl border-2 border-[#8652F0] bg-[#8652F0]/15 dark:bg-[#8652F0]/20">
                      <TeamAvatar
                        name={name || 'Logo Tim'}
                        shortTag={shortTag || 'TM'}
                        crestUrl={crestUrl}
                        size="sm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setCrestUrl(TEAM_CREST_PRESETS[0].url)}
                      title="Kembali ke emblem bawaan"
                      className="p-1.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] text-[#64748B] hover:text-red-600 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#334155] hover:border-[#8652F0] text-[11px] font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer">
                {uploadingTeamLogo ? (
                  <Loader2 className="w-3 h-3 animate-spin text-[#8652F0]" />
                ) : (
                  <Upload className="w-3 h-3 text-[#8652F0] dark:text-[#C4B5FD]" />
                )}
                <span>
                  {uploadingTeamLogo
                    ? 'Mengunggah Logo...'
                    : !crestUrl.startsWith('svg:')
                      ? 'Ganti Logo Tim (.png / .jpg)'
                      : 'Unggah Logo Tim (.png / .jpg)'}
                </span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => void handleUploadTeamLogo(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Status Berkas
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'VERIFIED' | 'PENDING')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none border border-transparent focus:border-[#8652F0]"
              >
                <option value="VERIFIED">Terverifikasi (Siap Tanding)</option>
                <option value="PENDING">Menunggu Verifikasi Berkas</option>
              </select>
            </div>
          </div>

          <FileUploader
            label="Bukti Pembayaran / Identitas Tim (.pdf / .jpg / .png)"
            category="team_doc"
            game={game}
            seasonId={uploadSeasonId}
            currentFileId={docMeta?.fileId}
            currentFileName={docMeta?.fileName}
            currentMimeType={docMeta?.mimeType}
            onUploaded={setDocMeta}
            onPreview={onPreviewDoc}
            onClear={() => setDocMeta(null)}
          />

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Anggota Roster &amp; Foto Player ({roster.length}/5 Pemain{isMl ? ' — Wajib 5 Pemain' : ''})
              </label>
              {roster.length < maxPlayers && (
                <button
                  type="button"
                  onClick={addPlayerRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#8652F0] dark:text-[#C4B5FD] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Pemain
                </button>
              )}
            </div>

            {/* Locked scrollable roster block */}
            <div className="max-h-[290px] overflow-y-auto space-y-2.5 pr-1">
              {roster.map((player, idx) => (
                <div
                  key={idx}
                  className="bg-[#F4F5FA] dark:bg-[#1B2336] p-3 rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] space-y-2"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-12 sm:col-span-5 flex items-center gap-2 min-w-0">
                      <PlayerAvatar
                        nickname={player.nickname || `P${idx + 1}`}
                        photoUrl={player.photoUrl}
                        photoFileId={player.photoFileId}
                        size="sm"
                      />
                      <input
                        type="text"
                        placeholder={`Nickname #${idx + 1}`}
                        value={player.nickname}
                        onChange={(e) =>
                          updatePlayer(idx, { nickname: e.target.value })
                        }
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="ID Game"
                      value={player.inGameId}
                      onChange={(e) =>
                        updatePlayer(idx, { inGameId: e.target.value })
                      }
                      className="col-span-5 sm:col-span-3 px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none"
                    />
                    <select
                      value={player.roleInTeam}
                      onChange={(e) =>
                        updatePlayer(idx, { roleInTeam: e.target.value })
                      }
                      className="col-span-5 sm:col-span-3 px-2.5 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] focus:border-[#8652F0] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                    >
                      {GAME_META[game].roles.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={roster.length <= minPlayers}
                      onClick={() => removePlayerRow(idx)}
                      className="col-span-2 sm:col-span-1 flex items-center justify-center p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Player Photo Upload (.jpg/.jpeg/.png) — kosong otomatis memakai inisial */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-[#E6EAF2] dark:border-[#1F273B]">
                    <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {player.photoFileId
                        ? 'Foto player terunggah'
                        : 'Kosong = Inisial nama otomatis'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {player.photoFileId && (
                        <button
                          type="button"
                          onClick={() =>
                            updatePlayer(idx, {
                              photoFileId: null,
                              photoUrl: null,
                            })
                          }
                          className="px-2 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[10px] font-semibold text-red-600 dark:text-red-400 cursor-pointer"
                        >
                          Hapus Foto
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] hover:border-[#8652F0] text-[11px] font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer">
                        {uploadingPhotoIdx === idx ? (
                          <Loader2 className="w-3 h-3 animate-spin text-[#8652F0]" />
                        ) : (
                          <Camera className="w-3 h-3 text-[#00B878]" />
                        )}
                        <span>
                          {uploadingPhotoIdx === idx
                            ? 'Mengunggah...'
                            : player.photoFileId
                              ? 'Ganti Foto'
                              : 'Unggah Foto'}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                          className="hidden"
                          onChange={(e) =>
                            void handleUploadPlayerPhoto(idx, e.target.files?.[0])
                          }
                        />
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhotoIdx !== null || uploadingTeamLogo}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full ep-btn-gradient text-white text-xs font-bold disabled:opacity-60 cursor-pointer shadow-sm"
            >
              <UserPlus className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Tim & Roster'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Loader2, Plus, Trash2, UserPlus, X } from 'lucide-react';
import type {
  ActivityFeedItem,
  DocumentMimeType,
  GameSlug,
  Player,
  Team,
} from '../../types/database.ts';
import { apiPost } from '../../lib/api.ts';
import {
  GAME_META,
  PLAYER_PORTRAIT_PRESETS,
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
  const [roster, setRoster] = useState<RosterDraft[]>([
    {
      nickname: '',
      inGameId: '',
      roleInTeam: defaultRole,
      photoUrl: PLAYER_PORTRAIT_PRESETS[0].url,
      photoFileId: null,
    },
    {
      nickname: '',
      inGameId: '',
      roleInTeam: GAME_META[game].roles[1] ?? defaultRole,
      photoUrl: PLAYER_PORTRAIT_PRESETS[1].url,
      photoFileId: null,
    },
    {
      nickname: '',
      inGameId: '',
      roleInTeam: GAME_META[game].roles[2] ?? defaultRole,
      photoUrl: PLAYER_PORTRAIT_PRESETS[2].url,
      photoFileId: null,
    },
    {
      nickname: '',
      inGameId: '',
      roleInTeam: GAME_META[game].roles[3] ?? defaultRole,
      photoUrl: PLAYER_PORTRAIT_PRESETS[3].url,
      photoFileId: null,
    },
  ]);
  const [uploadingPhotoIdx, setUploadingPhotoIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const addPlayerRow = () => {
    if (roster.length >= 5) return;
    const preset = PLAYER_PORTRAIT_PRESETS[roster.length % PLAYER_PORTRAIT_PRESETS.length];
    setRoster([
      ...roster,
      {
        nickname: '',
        inGameId: '',
        roleInTeam: defaultRole,
        photoUrl: preset.url,
        photoFileId: null,
      },
    ]);
  };

  const removePlayerRow = (idx: number) => {
    if (roster.length <= 1) return;
    setRoster(roster.filter((_, i) => i !== idx));
  };

  const updatePlayer = (
    idx: number,
    patch: Partial<RosterDraft>,
  ) => {
    setRoster(roster.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleUploadPlayerPhoto = async (idx: number, file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploadingPhotoIdx(idx);
    try {
      const res = await uploadTournamentDocument({
        file,
        category: 'player_photo',
        game,
        seasonId,
        imageOnly: true,
        allowPng: true,
      });
      updatePlayer(idx, {
        photoFileId: res.fileId,
        photoUrl: null,
      });
      toast.success('Foto pemain diunggah');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah foto pemain.';
      setError(msg);
      toast.error('Upload foto gagal', msg);
    } finally {
      setUploadingPhotoIdx(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    const cleanTag = shortTag.trim().toUpperCase().slice(0, 8);
    const validPlayers = roster.filter((p) => p.nickname.trim().length >= 2);

    if (cleanName.length < 2 || cleanTag.length < 2) {
      setError('Nama tim dan tag singkat (min. 2 karakter) wajib diisi.');
      return;
    }

    if (validPlayers.length === 0) {
      setError('Minimal 1 pemain roster dengan nickname valid wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const resp = await apiPost<{
        id: string;
        team?: Team;
        players?: Player[];
        feedItem?: ActivityFeedItem;
      }>('/api/teams', {
        seasonId,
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
      if (resp.team) {
        queryClient.setQueryData<Team[]>(
          ['teams', seasonId, game],
          (prev = []) => [...prev, resp.team!],
        );
      }
      if (resp.players && resp.players.length > 0) {
        queryClient.setQueryData<Player[]>(
          ['players', seasonId, game],
          (prev = []) => [...prev, ...resp.players!],
        );
      }
      if (resp.feedItem) {
        queryClient.setQueryData<ActivityFeedItem[]>(
          ['activity_feed', seasonId],
          (prev = []) => [resp.feedItem!, ...prev].slice(0, 40),
        );
      }
      void queryClient.invalidateQueries({ queryKey: ['teams'] });
      void queryClient.invalidateQueries({ queryKey: ['players'] });
      void queryClient.invalidateQueries({ queryKey: ['activity_feed'] });

      setName('');
      setShortTag('');
      setDocMeta(null);
      toast.success('Tim berhasil didaftarkan', `${cleanName} (${cleanTag}) masuk ke ${GAME_META[game].name}.`);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mendaftarkan tim.';
      setError(msg);
      toast.error('Pendaftaran tim gagal', msg);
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
      <div className="bg-white dark:bg-[#131C26] rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-[#E2E7EF] dark:border-[#243242] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E7EF] dark:border-[#243242]">
          <div className="min-w-0">
            <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
              Daftar Tim & Roster — {GAME_META[game].name}
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
              Maksimal 5 pemain per tim lengkap dengan foto player & dokumen verifikasi (PDF/JPEG/PNG via Google Drive)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#F1F4F8] dark:bg-[#1A2430] hover:bg-[#E2E7EF] dark:hover:bg-[#243242] text-[#12161F] dark:text-[#F1F5F9] cursor-pointer shrink-0"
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F8] dark:bg-[#1A2430] border border-transparent focus:border-[#1D4ED8] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F8] dark:bg-[#1A2430] border border-transparent focus:border-[#1D4ED8] focus:bg-white dark:focus:bg-[#131C26] text-sm text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular uppercase outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Pilih Emblem Tim
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {TEAM_CREST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCrestUrl(preset.url)}
                    className={`p-1 rounded-2xl border-2 transition-colors cursor-pointer ${
                      crestUrl === preset.url
                        ? 'border-[#1D4ED8] bg-[#DBEAFE] dark:bg-[#1D4ED8]/20'
                        : 'border-transparent bg-[#F1F4F8] dark:bg-[#1A2430]'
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
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Status Berkas
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'VERIFIED' | 'PENDING')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F1F4F8] dark:bg-[#1A2430] text-sm text-[#12161F] dark:text-[#F1F5F9] outline-none"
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
            seasonId={seasonId}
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
                Anggota Roster & Foto Player ({roster.length}/5 Pemain)
              </label>
              {roster.length < 5 && (
                <button
                  type="button"
                  onClick={addPlayerRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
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
                  className="bg-[#F8FAFC] dark:bg-[#1A2430] p-3 rounded-2xl border border-[#E2E7EF] dark:border-[#243242] space-y-2"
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
                        className="w-full min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#334155] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="ID Game"
                      value={player.inGameId}
                      onChange={(e) =>
                        updatePlayer(idx, { inGameId: e.target.value })
                      }
                      className="col-span-5 sm:col-span-3 px-3 py-2 rounded-xl bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#334155] text-xs text-[#12161F] dark:text-[#F1F5F9] font-mono-tabular outline-none"
                    />
                    <select
                      value={player.roleInTeam}
                      onChange={(e) =>
                        updatePlayer(idx, { roleInTeam: e.target.value })
                      }
                      className="col-span-5 sm:col-span-3 px-2.5 py-2 rounded-xl bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#334155] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
                    >
                      {GAME_META[game].roles.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={roster.length <= 1}
                      onClick={() => removePlayerRow(idx)}
                      className="col-span-2 sm:col-span-1 flex items-center justify-center p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Player Photo Picker / Upload (.jpg/.jpeg/.png) */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-[#E2E7EF] dark:border-[#243242]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] mr-1">
                        Foto Player:
                      </span>
                      {PLAYER_PORTRAIT_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            updatePlayer(idx, {
                              photoUrl: preset.url,
                              photoFileId: null,
                            })
                          }
                          className={`rounded-lg overflow-hidden border-2 cursor-pointer ${
                            !player.photoFileId && player.photoUrl === preset.url
                              ? 'border-[#1D4ED8]'
                              : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                          title={preset.label}
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 object-cover"
                          />
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#131C26] border border-[#CBD5E1] dark:border-[#334155] hover:border-[#1D4ED8] text-[11px] font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer">
                      {uploadingPhotoIdx === idx ? (
                        <Loader2 className="w-3 h-3 animate-spin text-[#1D4ED8]" />
                      ) : (
                        <Camera className="w-3 h-3 text-[#EA580C]" />
                      )}
                      <span>
                        {uploadingPhotoIdx === idx
                          ? 'Mengunggah...'
                          : player.photoFileId
                            ? 'Foto Terunggah (Ganti)'
                            : 'Upload .JPG/.PNG'}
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
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300 font-medium">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full bg-[#F1F4F8] dark:bg-[#1A2430] hover:bg-[#E2E7EF] dark:hover:bg-[#243242] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhotoIdx !== null}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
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

import { useState } from 'react';
import { Camera, Loader2, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { GameSlug } from '../../types/database.ts';
import {
  GAME_META,
  PLAYER_PORTRAIT_PRESETS,
  TEAM_CREST_PRESETS,
} from '../../lib/assets.ts';
import { auth, db, handleFirestoreError, OperationType } from '../../lib/firebase.ts';
import { uploadTournamentDocument } from '../../lib/storage.ts';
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
  actorRoleLabel,
  onClose,
  onPreviewDoc,
}: TeamRegistrationModalProps) {
  const defaultRole = GAME_META[game].roles[0] ?? 'Player';
  const [name, setName] = useState('');
  const [shortTag, setShortTag] = useState('');
  const [crestUrl, setCrestUrl] = useState(TEAM_CREST_PRESETS[0].url);
  const [status, setStatus] = useState<'VERIFIED' | 'PENDING'>('VERIFIED');
  const [docMeta, setDocMeta] = useState<{
    fileId: string;
    fileName: string;
    mimeType: 'image/jpeg' | 'application/pdf';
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
      });
      updatePlayer(idx, {
        photoFileId: res.fileId,
        photoUrl: null,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengunggah foto pemain.',
      );
    } finally {
      setUploadingPhotoIdx(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const uid = auth.currentUser?.uid;
    if (!uid) {
      setError('Sesi login tidak ditemukan.');
      return;
    }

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
    const teamId = `team_${game}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = serverTimestamp();

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'teams', teamId), {
        seasonId,
        game,
        name: cleanName.slice(0, 80),
        shortTag: cleanTag,
        crestUrl,
        status,
        playerNames: validPlayers.slice(0, 5).map((p) => p.nickname.trim().slice(0, 60)),
        docFileId: docMeta?.fileId ?? null,
        docFileName: docMeta?.fileName ?? null,
        docMimeType: docMeta?.mimeType ?? null,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      });

      validPlayers.slice(0, 5).forEach((p, idx) => {
        const playerId = `pl_${teamId}_${idx}`;
        batch.set(doc(db, 'players', playerId), {
          seasonId,
          teamId,
          teamName: cleanName.slice(0, 80),
          game,
          nickname: p.nickname.trim().slice(0, 60),
          inGameId: (p.inGameId.trim() || `ID-${1000 + idx}`).slice(0, 40),
          roleInTeam: p.roleInTeam.slice(0, 40),
          photoUrl: p.photoFileId ? null : p.photoUrl,
          photoFileId: p.photoFileId ?? null,
          totalKills: 0,
          matchesPlayed: 0,
          createdBy: uid,
          createdAt: now,
          updatedAt: now,
        });
      });

      batch.set(doc(db, 'activity_feed', `feed_reg_${Date.now()}`), {
        seasonId,
        game,
        title: `Pendaftaran Tim Baru: ${cleanName}`,
        subtitle: `${GAME_META[game].name} · ${validPlayers.length} Anggota Roster`,
        teamName: cleanName.slice(0, 80),
        crestUrl,
        status: status === 'VERIFIED' ? 'DONE' : 'WAITING',
        actorRoleLabel,
        createdBy: uid,
        createdAt: now,
      });

      await batch.commit();
      setName('');
      setShortTag('');
      setDocMeta(null);
      onClose();
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `teams/${teamId}`);
      } catch (wrapped) {
        setError(wrapped instanceof Error ? wrapped.message : 'Gagal mendaftarkan tim.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-[#E5EAE7] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF2EF]">
          <div>
            <h3 className="text-base font-display font-bold text-[#1A1D1F]">
              Daftar Tim & Roster — {GAME_META[game].name}
            </h3>
            <p className="text-xs text-[#6F767E]">
              Maksimal 5 pemain per tim lengkap dengan foto player & dokumen verifikasi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#F4F6F5] hover:bg-[#E7ECE9] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-[#1A1D1F]">Nama Tim</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Garuda Esport"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] border border-transparent focus:border-[#74C686] focus:bg-white text-sm outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#1A1D1F]">Tag (2-6 Huruf)</label>
              <input
                type="text"
                required
                maxLength={6}
                value={shortTag}
                onChange={(e) => setShortTag(e.target.value.toUpperCase())}
                placeholder="GRDA"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] border border-transparent focus:border-[#74C686] focus:bg-white text-sm font-mono-tabular uppercase outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#1A1D1F]">Pilih Emblem Tim</label>
              <div className="flex items-center gap-2 flex-wrap">
                {TEAM_CREST_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCrestUrl(preset.url)}
                    className={`p-1 rounded-2xl border-2 transition-colors cursor-pointer ${
                      crestUrl === preset.url
                        ? 'border-[#74C686] bg-[#EAF6ED]'
                        : 'border-transparent bg-[#F4F6F5]'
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
              <label className="text-xs font-semibold text-[#1A1D1F]">Status Berkas</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'VERIFIED' | 'PENDING')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              >
                <option value="VERIFIED">Terverifikasi (Siap Tanding)</option>
                <option value="PENDING">Menunggu Verifikasi Berkas</option>
              </select>
            </div>
          </div>

          <FileUploader
            label="Bukti Pembayaran / Identitas Tim (.jpg / .pdf)"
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
              <label className="text-xs font-semibold text-[#1A1D1F]">
                Anggota Roster & Foto Player ({roster.length}/5 Pemain)
              </label>
              {roster.length < 5 && (
                <button
                  type="button"
                  onClick={addPlayerRow}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D7A42] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Pemain
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {roster.map((player, idx) => (
                <div
                  key={idx}
                  className="bg-[#F8FAF9] p-3 rounded-2xl border border-[#EAEFED] space-y-2"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-12 sm:col-span-5 flex items-center gap-2">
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
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="ID Game"
                      value={player.inGameId}
                      onChange={(e) =>
                        updatePlayer(idx, { inGameId: e.target.value })
                      }
                      className="col-span-5 sm:col-span-3 px-3 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs font-mono-tabular outline-none"
                    />
                    <select
                      value={player.roleInTeam}
                      onChange={(e) =>
                        updatePlayer(idx, { roleInTeam: e.target.value })
                      }
                      className="col-span-5 sm:col-span-3 px-2.5 py-2 rounded-xl bg-white border border-[#E6EBE8] text-xs outline-none"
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
                      className="col-span-2 sm:col-span-1 flex items-center justify-center p-1.5 text-[#6F767E] hover:text-red-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Player Photo Picker / Upload */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-[#ECEFED]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-medium text-[#6F767E] mr-1">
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
                              ? 'border-[#74C686]'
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

                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#DCE3DF] hover:border-[#74C686] text-[11px] font-semibold text-[#1A1D1F] cursor-pointer">
                      {uploadingPhotoIdx === idx ? (
                        <Loader2 className="w-3 h-3 animate-spin text-[#74C686]" />
                      ) : (
                        <Camera className="w-3 h-3 text-[#385E72]" />
                      )}
                      <span>
                        {uploadingPhotoIdx === idx
                          ? 'Mengunggah...'
                          : player.photoFileId
                            ? 'Foto Terunggah (Ganti)'
                            : 'Upload .JPG'}
                      </span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,image/jpeg"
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
            <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full bg-[#F4F6F5] hover:bg-[#E7ECE9] text-xs font-semibold text-[#1A1D1F] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || uploadingPhotoIdx !== null}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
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

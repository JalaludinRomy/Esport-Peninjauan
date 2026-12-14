import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CheckCircle2,
  Database,
  Eye,
  FileText,
  KeyRound,
  LogOut,
  Megaphone,
  Pin,
  Plus,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  CommitteeRole,
  DocumentMimeType,
  GameSlug,
  Player,
  Post,
  PostCategory,
  Season,
} from '../types/database.ts';
import {
  apiDelete,
  apiPatch,
  apiPost,
  clearAuthSession,
} from '../lib/api.ts';
import {
  GAME_HERO_IMAGES,
  GAME_META,
  GAME_THEME,
  OG_SHARE_BANNER_URL,
} from '../lib/assets.ts';
import { seedSampleSeason3 } from '../lib/seed.ts';
import { uploadTournamentDocument } from '../lib/storage.ts';
import {
  useCommitteeUsersRealtime,
  useMatchPlayerLogsRealtime,
  useMatchResultsRealtime,
  useMlBracketsRealtime,
  usePlayersRealtime,
  usePostsRealtime,
  useTeamsRealtime,
  type AuthSessionState,
} from '../lib/tournamentHooks.ts';
import { AdminSettingsPanel } from '../components/admin/AdminSettingsPanel.tsx';
import { FilePreviewModal } from '../components/shared/FilePreviewModal.tsx';
import { FileUploader } from '../components/shared/FileUploader.tsx';
import { GameLogo } from '../components/shared/GameLogo.tsx';
import { PlayerAvatar } from '../components/shared/PlayerAvatar.tsx';
import { TeamAvatar } from '../components/shared/TeamAvatar.tsx';
import { UserAvatar } from '../components/shared/UserAvatar.tsx';
import { BattleRoyaleScoreForm } from '../components/tournament/BattleRoyaleScoreForm.tsx';
import { MlBracketEditor } from '../components/tournament/MlBracketEditor.tsx';
import { MlBracketView } from '../components/tournament/MlBracketView.tsx';
import { TeamRegistrationModal } from '../components/tournament/TeamRegistrationModal.tsx';

interface DashboardProps {
  authSession: AuthSessionState;
  seasons: Season[];
  onGoHome: () => void;
  onOpenProfileModal?: () => void;
}

const ROLE_LABELS: Record<CommitteeRole, string> = {
  super_admin: 'Super Admin',
  panitia_pubgm: 'Panitia PUBG Mobile',
  panitia_ml: 'Panitia Mobile Legends',
  panitia_ff: 'Panitia Free Fire',
};

const POST_CATEGORY_LABELS: Record<PostCategory, string> = {
  PENGUMUMAN: 'Pengumuman',
  JADWAL: 'Jadwal Match',
  HASIL: 'Rekap Hasil',
  ATURAN: 'Regulasi',
};

export function Dashboard({
  authSession,
  seasons,
  onGoHome,
  onOpenProfileModal,
}: DashboardProps) {
  const queryClient = useQueryClient();
  const role = authSession.role ?? 'panitia_pubgm';
  const isAdmin = authSession.isAdmin;

  const allowedGames: GameSlug[] = useMemo(() => {
    if (isAdmin) return ['pubgm', 'ml', 'ff'];
    if (role === 'panitia_pubgm') return ['pubgm'];
    if (role === 'panitia_ml') return ['ml'];
    return ['ff'];
  }, [isAdmin, role]);

  const [adminSection, setAdminSection] = useState<
    'divisions' | 'posts' | 'seasons' | 'committee' | 'settings'
  >(isAdmin && seasons.length === 0 ? 'seasons' : 'divisions');
  const [selectedGame, setSelectedGame] = useState<GameSlug>(allowedGames[0]);

  const activeSeason = useMemo(
    () => seasons.find((s) => s.status === 'ACTIVE') ?? seasons[0] ?? null,
    [seasons],
  );
  const [manageSeasonId, setManageSeasonId] = useState<string | null>(null);
  const targetSeason = useMemo(() => {
    if (isAdmin && manageSeasonId) {
      return seasons.find((s) => s.id === manageSeasonId) ?? activeSeason;
    }
    return activeSeason;
  }, [isAdmin, manageSeasonId, seasons, activeSeason]);

  const seasonId = targetSeason?.id ?? null;

  // Data subscriptions for target season & division
  const { data: teams = [] } = useTeamsRealtime(seasonId, selectedGame);
  const { data: players = [] } = usePlayersRealtime(seasonId, selectedGame);
  const { data: posts = [] } = usePostsRealtime(isAdmin ? seasonId : null);
  const { data: pubgmResults = [] } = useMatchResultsRealtime(
    selectedGame === 'pubgm' ? seasonId : null,
    'pubgm',
  );
  const { data: ffResults = [] } = useMatchResultsRealtime(
    selectedGame === 'ff' ? seasonId : null,
    'ff',
  );
  const { data: pubgmLogs = [] } = useMatchPlayerLogsRealtime(
    selectedGame === 'pubgm' ? seasonId : null,
    'pubgm',
  );
  const { data: ffLogs = [] } = useMatchPlayerLogsRealtime(
    selectedGame === 'ff' ? seasonId : null,
    'ff',
  );
  const { data: mlMatches = [] } = useMlBracketsRealtime(
    selectedGame === 'ml' ? seasonId : null,
  );
  const { data: committeeUsers = [] } = useCommitteeUsersRealtime(isAdmin);

  // Modals & local state
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatingPlayerPhotoId, setUpdatingPlayerPhotoId] = useState<string | null>(null);

  // Create Season form state (Admin)
  const [seasonName, setSeasonName] = useState('Esport Peninjauan — Season 4');
  const [seasonNumber, setSeasonNumber] = useState(
    (seasons[0]?.seasonNumber ?? 3) + 1,
  );
  const [prizePool, setPrizePool] = useState('Rp 30.000.000');
  const [maxTeams, setMaxTeams] = useState(16);
  const [startDate, setStartDate] = useState('2026-12-15');
  const [endDate, setEndDate] = useState('2026-12-30');
  const [skMeta, setSkMeta] = useState<{
    fileId: string;
    fileName: string;
    mimeType: DocumentMimeType;
  } | null>(null);

  // Committee User form state (Admin)
  const [commUsername, setCommUsername] = useState('');
  const [commEmail, setCommEmail] = useState('');
  const [commPassword, setCommPassword] = useState('');
  const [commName, setCommName] = useState('');
  const [commRole, setCommRole] = useState<CommitteeRole>('panitia_pubgm');
  const [commSkRef, setCommSkRef] = useState('SK-001/EP-S3/2026');
  const [creatingComm, setCreatingComm] = useState(false);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetCommEmail, setResetCommEmail] = useState('');
  const [resetCommPassword, setResetCommPassword] = useState('');
  const [savingCommReset, setSavingCommReset] = useState(false);

  // Admin Posts form state
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postGame, setPostGame] = useState<GameSlug | 'all'>('all');
  const [postCategory, setPostCategory] = useState<PostCategory>('PENGUMUMAN');
  const [postPinned, setPostPinned] = useState(true);
  const [postPresetCover, setPostPresetCover] = useState<string>(OG_SHARE_BANNER_URL);
  const [postCoverMeta, setPostCoverMeta] = useState<{
    fileId: string;
    fileName: string;
    mimeType: DocumentMimeType;
  } | null>(null);
  const [savingPost, setSavingPost] = useState(false);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await seedSampleSeason3();
      await queryClient.invalidateQueries();
      setStatusMsg('Data contoh Season 3 berhasil dimuat & aktif di Homepage!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data contoh.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiPost('/api/seasons', {
        name: seasonName.trim() || `Esport Peninjauan — Season ${seasonNumber}`,
        seasonNumber: Math.max(1, Math.floor(seasonNumber)),
        prizePool: prizePool.trim() || 'Rp 10.000.000',
        maxTeamsPerGame: Math.max(4, Math.min(64, maxTeams)),
        startDate,
        endDate,
        skFileId: skMeta?.fileId ?? null,
        skFileName: skMeta?.fileName ?? null,
        skMimeType: skMeta?.mimeType ?? null,
      });
      await queryClient.invalidateQueries({ queryKey: ['seasons'] });
      setSkMeta(null);
      setStatusMsg(`Season ${seasonNumber} berhasil dibuat dan diaktifkan!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat season.');
    }
  };

  const handleActivateSeason = async (target: Season) => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiPatch(`/api/seasons/${encodeURIComponent(target.id)}`, {
        status: 'ACTIVE',
      });
      await queryClient.invalidateQueries({ queryKey: ['seasons'] });
      setStatusMsg(`${target.name} kini menjadi Season ACTIVE di Homepage.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengaktifkan season.');
    }
  };

  const handleAttachSkToSeason = async (
    target: Season,
    meta: { fileId: string; fileName: string; mimeType: DocumentMimeType },
  ) => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await apiPatch(`/api/seasons/${encodeURIComponent(target.id)}`, {
        skFileId: meta.fileId,
        skFileName: meta.fileName,
        skMimeType: meta.mimeType,
      });
      await queryClient.invalidateQueries({ queryKey: ['seasons'] });
      setStatusMsg(`SK Kepanitiaan berhasil ditautkan ke ${target.name}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menautkan SK.');
    }
  };

  const handleDeleteSeason = async (target: Season) => {
    try {
      await apiDelete(`/api/seasons/${encodeURIComponent(target.id)}`);
      await queryClient.invalidateQueries({ queryKey: ['seasons'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus season.');
    }
  };

  const handleAddCommitteeUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);

    const cleanUsername = commUsername.trim().toLowerCase();
    const cleanEmail = commEmail.trim().toLowerCase();
    if (!cleanUsername && !cleanEmail) {
      setErrorMsg('Isi username atau email panitia terlebih dahulu.');
      return;
    }
    if (commPassword.length < 6) {
      setErrorMsg('Password awal panitia minimal 6 karakter.');
      return;
    }

    setCreatingComm(true);
    try {
      await apiPost('/api/committee', {
        username: cleanUsername || cleanEmail,
        email: cleanEmail || undefined,
        password: commPassword,
        displayName: commName.trim() || (cleanUsername || cleanEmail).split('@')[0],
        role: commRole,
        skReference: commSkRef.trim() || 'SK-EP-2026',
      });
      await queryClient.invalidateQueries({ queryKey: ['committee_users'] });
      setCommUsername('');
      setCommEmail('');
      setCommPassword('');
      setCommName('');
      setStatusMsg(
        `Akun panitia ${cleanUsername || cleanEmail} (${ROLE_LABELS[commRole]}) berhasil didaftarkan.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mendaftarkan panitia.');
    } finally {
      setCreatingComm(false);
    }
  };

  const handleToggleCommitteeActive = async (id: string, nextActive: boolean) => {
    try {
      await apiPatch(`/api/committee/${encodeURIComponent(id)}`, {
        active: nextActive,
      });
      await queryClient.invalidateQueries({ queryKey: ['committee_users'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengubah status akun.');
    }
  };

  const handleResetCommitteeCredentials = async (id: string, displayName: string) => {
    setStatusMsg(null);
    setErrorMsg(null);
    const cleanEmail = resetCommEmail.trim().toLowerCase();
    const cleanPass = resetCommPassword;

    if (!cleanEmail && !cleanPass) {
      setErrorMsg('Masukkan email baru dan/atau password baru untuk akun tersebut.');
      return;
    }
    if (cleanPass && cleanPass.length < 6) {
      setErrorMsg('Password baru minimal 6 karakter.');
      return;
    }

    setSavingCommReset(true);
    try {
      await apiPatch(`/api/committee/${encodeURIComponent(id)}/credentials`, {
        email: cleanEmail || undefined,
        password: cleanPass || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ['committee_users'] });
      setResetTargetId(null);
      setResetCommEmail('');
      setResetCommPassword('');
      setStatusMsg(`Email/Password akun ${displayName} berhasil diperbarui.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mereset email/password akun.',
      );
    } finally {
      setSavingCommReset(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    if (!targetSeason) return;

    const cleanTitle = postTitle.trim();
    const cleanContent = postContent.trim();
    if (cleanTitle.length < 2 || cleanContent.length < 5) {
      setErrorMsg('Judul (min. 2 huruf) dan isi postingan (min. 5 huruf) wajib diisi.');
      return;
    }

    setSavingPost(true);
    try {
      await apiPost('/api/posts', {
        seasonId: targetSeason.id,
        game: postGame,
        title: cleanTitle,
        content: cleanContent,
        category: postCategory,
        coverImageUrl: postCoverMeta ? null : postPresetCover || null,
        coverFileId: postCoverMeta?.fileId ?? null,
        pinned: postPinned,
      });
      await queryClient.invalidateQueries({ queryKey: ['posts'] });
      setPostTitle('');
      setPostContent('');
      setPostCoverMeta(null);
      setStatusMsg(`Postingan "${cleanTitle}" berhasil dipublikasikan ke Halaman Utama!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mempublikasikan postingan.');
    } finally {
      setSavingPost(false);
    }
  };

  const handleTogglePostPinned = async (post: Post) => {
    try {
      await apiPatch(`/api/posts/${encodeURIComponent(post.id)}`, {
        pinned: !post.pinned,
      });
      await queryClient.invalidateQueries({ queryKey: ['posts'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui postingan.');
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await apiDelete(`/api/posts/${encodeURIComponent(postId)}`);
      await queryClient.invalidateQueries({ queryKey: ['posts'] });
      setStatusMsg('Postingan dihapus dari Halaman Utama.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus postingan.');
    }
  };

  const handleUpdatePlayerPhoto = async (player: Player, file: File | undefined) => {
    if (!file || !targetSeason) return;
    setErrorMsg(null);
    setUpdatingPlayerPhotoId(player.id);
    try {
      const uploaded = await uploadTournamentDocument({
        file,
        category: 'player_photo',
        game: player.game,
        seasonId: targetSeason.id,
        imageOnly: true,
        allowPng: true,
      });
      await apiPatch(`/api/players/${encodeURIComponent(player.id)}/photo`, {
        photoFileId: uploaded.fileId,
        photoUrl: null,
      });
      await queryClient.invalidateQueries({ queryKey: ['players'] });
      setStatusMsg(`Foto player ${player.nickname} berhasil diperbarui!`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui foto player.',
      );
    } finally {
      setUpdatingPlayerPhotoId(null);
    }
  };

  const handleDeleteTeam = async (teamId: string) => {
    try {
      await apiDelete(`/api/teams/${encodeURIComponent(teamId)}`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['teams'] }),
        queryClient.invalidateQueries({ queryKey: ['players'] }),
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus tim.');
    }
  };

  const actorRoleLabel = ROLE_LABELS[role];

  return (
    <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pb-16 pt-4 space-y-6">
      {/* Workspace Header */}
      <div className="bg-white rounded-3xl p-6 border border-[#E2E7EF] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <UserAvatar
            name={authSession.user?.displayName ?? actorRoleLabel}
            avatarUrl={authSession.user?.avatarUrl}
            avatarFileId={authSession.user?.avatarFileId}
            size="lg"
          />
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#64748B] flex-wrap">
              <span className="font-semibold text-[#1D4ED8]">{actorRoleLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular truncate">
                {authSession.user?.displayName} (@{authSession.user?.username})
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-extrabold text-[#12161F] truncate">
              Workspace Manajemen Turnamen
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {isAdmin && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDemo()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#12161F] hover:bg-[#1E293B] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5 text-[#F2A900]" />
              {seeding ? 'Memuat Data...' : 'Muat Data Contoh Season 3'}
            </button>
          )}

          {onOpenProfileModal && (
            <button
              type="button"
              onClick={onOpenProfileModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Profil & Reset Akun
            </button>
          )}

          <button
            type="button"
            onClick={onGoHome}
            className="px-4 py-2 rounded-full bg-[#F3F5F8] hover:bg-[#E2E7EF] text-xs font-semibold text-[#12161F] cursor-pointer"
          >
            Lihat Homepage Live
          </button>

          <button
            type="button"
            onClick={() => clearAuthSession()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-5 py-3.5 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1D4ED8] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="px-5 py-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Admin Section Switcher */}
      {isAdmin && (
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setAdminSection('divisions')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              adminSection === 'divisions'
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-white text-[#64748B] border border-[#E2E7EF] hover:text-[#12161F]'
            }`}
          >
            Kelola Cabang Game
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('posts')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              adminSection === 'posts'
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-white text-[#64748B] border border-[#E2E7EF] hover:text-[#12161F]'
            }`}
          >
            Postingan & Pengumuman ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('seasons')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              adminSection === 'seasons'
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-white text-[#64748B] border border-[#E2E7EF] hover:text-[#12161F]'
            }`}
          >
            Manajemen Season & SK
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('committee')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              adminSection === 'committee'
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-white text-[#64748B] border border-[#E2E7EF] hover:text-[#12161F]'
            }`}
          >
            SK & Akses Panitia ({committeeUsers.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('settings')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              adminSection === 'settings'
                ? 'bg-[#12161F] text-[#F2A900] border border-[#F2A900]/40'
                : 'bg-white text-[#64748B] border border-[#E2E7EF] hover:text-[#12161F]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            Pengaturan Logo & Database
          </button>
        </div>
      )}

      {/* SECTION: ADMIN SETTINGS (WEB LOGO, GAME LOGOS, SUPABASE DB) */}
      {isAdmin && adminSection === 'settings' && (
        <AdminSettingsPanel seasonId={seasonId ?? 'global'} />
      )}

      {/* SECTION: ADMIN POSTS & ANNOUNCEMENTS */}
      {isAdmin && adminSection === 'posts' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleCreatePost}
            className="lg:col-span-2 bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4 h-fit"
          >
            <div>
              <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                Buat Postingan Turnamen
              </h2>
              <p className="text-xs text-[#6F767E]">
                Postingan tampil langsung di Halaman Utama publik untuk informasi peserta
              </p>
            </div>

            {!targetSeason ? (
              <p className="text-xs text-red-600 bg-red-50 p-3 rounded-2xl">
                Aktifkan Season terlebih dahulu sebelum membuat postingan.
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Target Season</label>
                  <select
                    value={targetSeason.id}
                    onChange={(e) => setManageSeasonId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-xs font-semibold outline-none"
                  >
                    {seasons.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.status})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Cabang Game</label>
                    <select
                      value={postGame}
                      onChange={(e) =>
                        setPostGame(e.target.value as GameSlug | 'all')
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F4F6F5] text-xs outline-none"
                    >
                      <option value="all">Semua Divisi</option>
                      <option value="pubgm">PUBG Mobile</option>
                      <option value="ml">Mobile Legends</option>
                      <option value="ff">Free Fire</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Kategori</label>
                    <select
                      value={postCategory}
                      onChange={(e) =>
                        setPostCategory(e.target.value as PostCategory)
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#F4F6F5] text-xs outline-none"
                    >
                      <option value="PENGUMUMAN">Pengumuman</option>
                      <option value="JADWAL">Jadwal Match</option>
                      <option value="HASIL">Rekap Hasil</option>
                      <option value="ATURAN">Regulasi</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold">Judul Postingan</label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="Contoh: Jadwal Technical Meeting & Check-in"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold">Isi Pengumuman</label>
                  <textarea
                    required
                    rows={4}
                    maxLength={2500}
                    value={postContent}
                    onChange={(e) => setPostContent(e.target.value)}
                    placeholder="Tulis informasi jadwal, aturan room, atau pengumuman resmi turnamen..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-xs leading-relaxed outline-none resize-y"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold">
                    Gambar Sampul Preset (Opsional)
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'Banner', url: OG_SHARE_BANNER_URL },
                      { label: 'PUBGM', url: GAME_HERO_IMAGES.pubgm },
                      { label: 'MLBB', url: GAME_HERO_IMAGES.ml },
                      { label: 'Free Fire', url: GAME_HERO_IMAGES.ff },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setPostPresetCover(preset.url);
                          setPostCoverMeta(null);
                        }}
                        className={`rounded-xl overflow-hidden border-2 p-0.5 cursor-pointer ${
                          !postCoverMeta && postPresetCover === preset.url
                            ? 'border-[#1D4ED8]'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        }`}
                        title={preset.label}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-11 object-cover rounded-lg"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <FileUploader
                  label="Atau Upload Foto Sampul Postingan (.png / .jpg / .webp)"
                  category="post_image"
                  game={postGame}
                  seasonId={targetSeason.id}
                  imageOnly
                  allowPng
                  currentFileId={postCoverMeta?.fileId}
                  currentFileName={postCoverMeta?.fileName}
                  currentMimeType={postCoverMeta?.mimeType}
                  onUploaded={setPostCoverMeta}
                  onPreview={(id) => setPreviewFileId(id)}
                  onClear={() => setPostCoverMeta(null)}
                />

                <label className="flex items-center gap-2 text-xs font-medium text-[#12161F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={postPinned}
                    onChange={(e) => setPostPinned(e.target.checked)}
                    className="w-4 h-4 accent-[#1D4ED8] rounded"
                  />
                  <span>Sematkan (Pin) di posisi paling atas Homepage</span>
                </label>

                <button
                  type="submit"
                  disabled={savingPost}
                  className="w-full py-3 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Megaphone className="w-4 h-4" />
                  {savingPost ? 'Mempublikasikan...' : 'Publikasikan ke Halaman Utama'}
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-3 bg-white rounded-3xl p-6 border border-[#E2E7EF] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-display font-bold text-[#12161F]">
                  Postingan Terpublikasi ({posts.length})
                </h2>
                <p className="text-xs text-[#64748B]">
                  Daftar informasi resmi untuk {targetSeason?.name ?? 'Season ini'}
                </p>
              </div>
              <Megaphone className="w-5 h-5 text-[#1D4ED8]" />
            </div>

            <div className="space-y-3">
              {posts.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#64748B] bg-[#F8FAFC] rounded-2xl">
                  Belum ada postingan pada Season ini. Buat pengumuman baru di formulir sebelah kiri.
                </p>
              ) : (
                posts.map((post) => (
                  <div
                    key={post.id}
                    className="p-4 rounded-2xl border border-[#E2E7EF] bg-[#F8FAFC] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#DBEAFE] text-[#1E40AF] text-[10px] font-bold">
                            {POST_CATEGORY_LABELS[post.category]}
                          </span>
                          <span className="text-[11px] font-semibold text-[#1D4ED8]">
                            {post.game === 'all'
                              ? 'Semua Divisi'
                              : GAME_META[post.game].shortName}
                          </span>
                          {post.pinned && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                              <Pin className="w-2.5 h-2.5" />
                              Disematkan
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-[#1A1D1F]">
                          {post.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleTogglePostPinned(post)}
                          title={post.pinned ? 'Lepas sematan' : 'Sematkan postingan'}
                          className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                            post.pinned
                              ? 'bg-amber-50 border-amber-200 text-amber-700'
                              : 'bg-white border-[#E5EAE7] text-[#6F767E]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePost(post.id)}
                          aria-label="Hapus postingan"
                          className="p-1.5 rounded-lg text-[#6F767E] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-[#6F767E] leading-relaxed whitespace-pre-line">
                      {post.content}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: ADMIN SEASON MANAGEMENT */}
      {isAdmin && adminSection === 'seasons' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleCreateSeason}
            className="lg:col-span-2 bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4 h-fit"
          >
            <div>
              <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                Buat Season Baru
              </h2>
              <p className="text-xs text-[#6F767E]">
                Season baru akan otomatis berstatus ACTIVE di Homepage
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Nama Turnamen / Season</label>
              <input
                type="text"
                required
                value={seasonName}
                onChange={(e) => setSeasonName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Nomor Season</label>
                <input
                  type="number"
                  min={1}
                  value={seasonNumber}
                  onChange={(e) => setSeasonNumber(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm font-mono-tabular outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Kuota Tim / Game</label>
                <input
                  type="number"
                  min={4}
                  max={64}
                  value={maxTeams}
                  onChange={(e) => setMaxTeams(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm font-mono-tabular outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Total Prize Pool</label>
              <input
                type="text"
                required
                value={prizePool}
                onChange={(e) => setPrizePool(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Tanggal Mulai</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F6F5] text-xs font-mono-tabular outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Tanggal Selesai</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F4F6F5] text-xs font-mono-tabular outline-none"
                />
              </div>
            </div>

            <FileUploader
              label="Upload SK Kepanitiaan (.pdf / .jpg)"
              category="sk"
              game="all"
              seasonId={`season_${seasonNumber}`}
              currentFileId={skMeta?.fileId}
              currentFileName={skMeta?.fileName}
              currentMimeType={skMeta?.mimeType}
              onUploaded={setSkMeta}
              onPreview={(id) => setPreviewFileId(id)}
              onClear={() => setSkMeta(null)}
            />

            <button
              type="submit"
              className="w-full py-3 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold cursor-pointer"
            >
              Simpan & Aktifkan Season
            </button>
          </form>

          <div className="lg:col-span-3 bg-white rounded-3xl p-6 border border-[#E2E7EF] space-y-4">
            <div>
              <h2 className="text-base font-display font-bold text-[#12161F]">
                Daftar Season ({seasons.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Hanya satu Season yang berstatus ACTIVE untuk tayang utama di Homepage
              </p>
            </div>

            <div className="space-y-3">
              {seasons.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-2xl border border-[#E2E7EF] bg-[#F8FAFC] space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#12161F]">
                          {s.name}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            s.status === 'ACTIVE'
                              ? 'bg-[#DBEAFE] text-[#1E40AF]'
                              : 'bg-[#E2E8F0] text-[#475569]'
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] font-mono-tabular mt-0.5">
                        {s.prizePool} · Kuota {s.maxTeamsPerGame} tim · {s.startDate} s/d {s.endDate}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {s.status !== 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => void handleActivateSeason(s)}
                          className="px-3.5 py-1.5 rounded-full bg-[#12161F] text-[#F2A900] text-xs font-semibold cursor-pointer"
                        >
                          Aktifkan
                        </button>
                      )}
                      {s.skFileId && (
                        <button
                          type="button"
                          onClick={() => setPreviewFileId(s.skFileId!)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#CBD5E1] text-xs font-semibold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#1D4ED8]" />
                          Lihat SK
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteSeason(s)}
                        className="p-1.5 rounded-lg text-[#6F767E] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label="Hapus season"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {!s.skFileId && (
                    <FileUploader
                      label="Lampirkan / Perbarui SK Kepanitiaan"
                      category="sk"
                      game="all"
                      seasonId={s.id}
                      onUploaded={(meta) => void handleAttachSkToSeason(s, meta)}
                      onPreview={(id) => setPreviewFileId(id)}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: ADMIN COMMITTEE RBAC */}
      {isAdmin && adminSection === 'committee' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleAddCommitteeUser}
            className="lg:col-span-2 bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4 h-fit"
          >
            <div>
              <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                Daftarkan Akun Panitia
              </h2>
              <p className="text-xs text-[#6F767E]">
                Buat username/email dan password panitia sesuai Surat Keputusan (SK) resmi
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Username Panitia</label>
              <input
                type="text"
                required
                value={commUsername}
                onChange={(e) => setCommUsername(e.target.value)}
                placeholder="panitia_pubgm"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Email Panitia (Opsional)</label>
              <input
                type="email"
                value={commEmail}
                onChange={(e) => setCommEmail(e.target.value)}
                placeholder="panitia@esportpeninjauan.id"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">
                Password Awal (Min. 6 Karakter)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={commPassword}
                onChange={(e) => setCommPassword(e.target.value)}
                placeholder="Password login panitia"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Nama Lengkap</label>
              <input
                type="text"
                required
                value={commName}
                onChange={(e) => setCommName(e.target.value)}
                placeholder="Nama Panitia"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Role / Cabang Game</label>
              <select
                value={commRole}
                onChange={(e) => setCommRole(e.target.value as CommitteeRole)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              >
                <option value="panitia_pubgm">Panitia PUBG Mobile</option>
                <option value="panitia_ml">Panitia Mobile Legends</option>
                <option value="panitia_ff">Panitia Free Fire</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Nomor SK Tugas</label>
              <input
                type="text"
                required
                value={commSkRef}
                onChange={(e) => setCommSkRef(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm font-mono-tabular outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={creatingComm}
              className="w-full py-3 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {creatingComm ? 'Mendaftarkan...' : 'Simpan Hak Akses Panitia'}
            </button>
          </form>

          <div className="lg:col-span-3 bg-white rounded-3xl p-6 border border-[#E2E7EF] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-display font-bold text-[#12161F]">
                  Daftar Akun Panitia & Admin ({committeeUsers.length})
                </h2>
                <p className="text-xs text-[#64748B]">
                  Isolasi akses diterapkan otomatis di level API & basis data
                </p>
              </div>
              <Shield className="w-5 h-5 text-[#1D4ED8]" />
            </div>

            <div className="divide-y divide-[#F1F5F9]">
              {committeeUsers.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#64748B]">
                  Belum ada akun panitia tambahan yang didaftarkan.
                </p>
              ) : (
                committeeUsers.map((cu) => {
                  const isResetting = resetTargetId === cu.id;
                  return (
                    <div key={cu.id} className="py-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            name={cu.displayName}
                            avatarUrl={cu.avatarUrl}
                            avatarFileId={cu.avatarFileId}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#12161F] truncate">
                              {cu.displayName} ·{' '}
                              <span className="text-[#1D4ED8]">
                                {ROLE_LABELS[cu.role]}
                              </span>
                            </p>
                            <p className="text-[11px] text-[#64748B] font-mono-tabular truncate">
                              @{cu.username} · {cu.email} · {cu.skReference}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              if (isResetting) {
                                setResetTargetId(null);
                              } else {
                                setResetTargetId(cu.id);
                                setResetCommEmail(cu.email);
                                setResetCommPassword('');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#F3F5F8] hover:bg-[#E2E7EF] text-xs font-semibold text-[#12161F] cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3 text-[#EA580C]" />
                            {isResetting ? 'Tutup Reset' : 'Reset Email/PW'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleCommitteeActive(cu.id, !cu.active)
                            }
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                              cu.active
                                ? 'bg-[#DBEAFE] text-[#1E40AF]'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {cu.active ? 'Aktif' : 'Non-Aktif'}
                          </button>
                        </div>
                      </div>

                      {isResetting && (
                        <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E7EF] grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-[#64748B]">
                              Email Baru
                            </label>
                            <input
                              type="email"
                              value={resetCommEmail}
                              onChange={(e) => setResetCommEmail(e.target.value)}
                              placeholder="email@esportpeninjauan.id"
                              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E7EF] text-xs outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-[#64748B]">
                              Password Baru (Min. 6 Karakter)
                            </label>
                            <input
                              type="password"
                              value={resetCommPassword}
                              onChange={(e) => setResetCommPassword(e.target.value)}
                              placeholder="Kosongkan jika tetap"
                              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E2E7EF] text-xs outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={savingCommReset}
                            onClick={() =>
                              void handleResetCommitteeCredentials(
                                cu.id,
                                cu.displayName,
                              )
                            }
                            className="py-2 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                          >
                            {savingCommReset ? 'Menyimpan...' : 'Simpan Reset Akun'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: DIVISION WORKSPACE (Teams, Scores, Bracket) */}
      {(!isAdmin || adminSection === 'divisions') && (
        <div className="space-y-6">
          {/* Division & Season Controls */}
          <div className="bg-white rounded-3xl p-5 border border-[#E2E7EF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              {allowedGames.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGame(g)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    selectedGame === g
                      ? GAME_THEME[g].activePill
                      : 'bg-[#F1F4F8] text-[#64748B] hover:text-[#12161F]'
                  }`}
                >
                  <GameLogo game={g} size="xs" className="rounded-md" />
                  <span>{GAME_META[g].name}</span>
                </button>
              ))}

              {isAdmin && seasons.length > 0 && (
                <select
                  value={targetSeason?.id ?? ''}
                  onChange={(e) => setManageSeasonId(e.target.value)}
                  className="px-3.5 py-2 rounded-full bg-[#F1F4F8] text-xs font-semibold text-[#12161F] outline-none"
                >
                  {seasons.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.status})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {targetSeason && (
              <button
                type="button"
                onClick={() => setRegModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Daftarkan Tim {GAME_META[selectedGame].shortName}
              </button>
            )}
          </div>

          {!targetSeason ? (
            <div className="bg-white rounded-3xl p-10 border border-[#E6EBE8] text-center space-y-3">
              <p className="text-sm font-bold text-[#1A1D1F]">
                Belum ada Season aktif.
              </p>
              <p className="text-xs text-[#6F767E]">
                {isAdmin
                  ? 'Buka tab "Manajemen Season & SK" atau klik "Muat Data Contoh Season 3" di kanan atas.'
                  : 'Hubungi Super Admin untuk mengaktifkan Season turnamen terbaru.'}
              </p>
            </div>
          ) : (
            <>
              {/* Registered Teams & Documents Audit Grid */}
              <div className="bg-white rounded-3xl p-6 border border-[#E2E7EF] space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-display font-bold text-[#12161F]">
                      Tim Terdaftar — {GAME_META[selectedGame].name} ({teams.length})
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Roster pemain lengkap dengan foto player & pemeriksaan dokumen
                    </p>
                  </div>
                  <Users className="w-5 h-5 text-[#1D4ED8]" />
                </div>

                {teams.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#64748B] bg-[#F8FAFC] rounded-2xl">
                    Belum ada tim terdaftar untuk {GAME_META[selectedGame].name} pada Season ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {teams.map((t) => {
                      const teamPlayers = players.filter((p) => p.teamId === t.id);
                      return (
                        <div
                          key={t.id}
                          className="p-4 rounded-2xl border border-[#E2E7EF] bg-[#F8FAFC] flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <TeamAvatar
                                name={t.name}
                                shortTag={t.shortTag}
                                crestUrl={t.crestUrl}
                                size="md"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#12161F] truncate">
                                  {t.name}
                                </p>
                                <p className="text-[11px] font-mono-tabular text-[#64748B]">
                                  {t.shortTag} · {t.status}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => void handleDeleteTeam(t.id)}
                              aria-label="Hapus tim"
                              className="p-1.5 rounded-lg text-[#64748B] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Player Roster with Photo & Quick Photo Update */}
                          <div className="space-y-1.5">
                            {teamPlayers.length > 0 ? (
                              teamPlayers.map((pl) => (
                                <div
                                  key={pl.id}
                                  className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-[#E2E7EF]"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <PlayerAvatar
                                      nickname={pl.nickname}
                                      photoUrl={pl.photoUrl}
                                      photoFileId={pl.photoFileId}
                                      size="sm"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-[#12161F] truncate">
                                        {pl.nickname}
                                      </p>
                                      <p className="text-[10px] text-[#64748B] truncate">
                                        {pl.roleInTeam}
                                      </p>
                                    </div>
                                  </div>

                                  <label
                                    title="Ganti Foto Player (.png / .jpg / .webp)"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#F1F4F8] hover:bg-[#DBEAFE] text-[10px] font-semibold text-[#1D4ED8] shrink-0 cursor-pointer"
                                  >
                                    <Camera className="w-3 h-3" />
                                    <span>
                                      {updatingPlayerPhotoId === pl.id
                                        ? '...'
                                        : 'Foto'}
                                    </span>
                                    <input
                                      type="file"
                                      accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                                      className="hidden"
                                      onChange={(e) =>
                                        void handleUpdatePlayerPhoto(
                                          pl,
                                          e.target.files?.[0],
                                        )
                                      }
                                    />
                                  </label>
                                </div>
                              ))
                            ) : (
                              <div className="text-xs text-[#64748B]">
                                <span className="font-semibold text-[#12161F]">
                                  Roster:{' '}
                                </span>
                                {t.playerNames.join(', ')}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-[#E2E7EF]">
                            {t.docFileId ? (
                              <button
                                type="button"
                                onClick={() => setPreviewFileId(t.docFileId!)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Preview Berkas ({t.docMimeType === 'application/pdf' ? 'PDF' : 'JPG'})
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#64748B]">
                                Tanpa lampiran berkas
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Game-Specific Module */}
              {selectedGame === 'ml' ? (
                <div className="space-y-6">
                  <MlBracketEditor
                    key={targetSeason.id}
                    seasonId={targetSeason.id}
                    matches={mlMatches}
                    teams={teams}
                    actorRoleLabel={actorRoleLabel}
                  />
                  <MlBracketView matches={mlMatches} teams={teams} />
                </div>
              ) : (
                <BattleRoyaleScoreForm
                  key={`${selectedGame}-${targetSeason.id}`}
                  seasonId={targetSeason.id}
                  game={selectedGame}
                  teams={teams}
                  players={players}
                  results={selectedGame === 'pubgm' ? pubgmResults : ffResults}
                  playerLogs={selectedGame === 'pubgm' ? pubgmLogs : ffLogs}
                  actorRoleLabel={actorRoleLabel}
                />
              )}
            </>
          )}
        </div>
      )}

      {targetSeason && (
        <TeamRegistrationModal
          key={`${selectedGame}-${targetSeason.id}`}
          open={regModalOpen}
          seasonId={targetSeason.id}
          game={selectedGame}
          actorRoleLabel={actorRoleLabel}
          onClose={() => setRegModalOpen(false)}
          onPreviewDoc={(fileId) => setPreviewFileId(fileId)}
        />
      )}

      <FilePreviewModal
        fileId={previewFileId}
        onClose={() => setPreviewFileId(null)}
      />
    </main>
  );
}

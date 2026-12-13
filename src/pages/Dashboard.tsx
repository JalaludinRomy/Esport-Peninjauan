import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Database,
  Eye,
  FileText,
  LogOut,
  Megaphone,
  Pin,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  CommitteeRole,
  GameSlug,
  Player,
  Post,
  PostCategory,
  Season,
} from '../types/database.ts';
import {
  GAME_HERO_IMAGES,
  GAME_META,
  OG_SHARE_BANNER_URL,
} from '../lib/assets.ts';
import {
  auth,
  createCommitteeAuthAccount,
  db,
  handleFirestoreError,
  OperationType,
  signOutCommittee,
} from '../lib/firebase.ts';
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
import { FilePreviewModal } from '../components/shared/FilePreviewModal.tsx';
import { FileUploader } from '../components/shared/FileUploader.tsx';
import { PlayerAvatar } from '../components/shared/PlayerAvatar.tsx';
import { TeamAvatar } from '../components/shared/TeamAvatar.tsx';
import { BattleRoyaleScoreForm } from '../components/tournament/BattleRoyaleScoreForm.tsx';
import { MlBracketEditor } from '../components/tournament/MlBracketEditor.tsx';
import { MlBracketView } from '../components/tournament/MlBracketView.tsx';
import { TeamRegistrationModal } from '../components/tournament/TeamRegistrationModal.tsx';

interface DashboardProps {
  authSession: AuthSessionState;
  seasons: Season[];
  onGoHome: () => void;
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

export function Dashboard({ authSession, seasons, onGoHome }: DashboardProps) {
  const role = authSession.role ?? 'panitia_pubgm';
  const isAdmin = authSession.isAdmin;

  const allowedGames: GameSlug[] = useMemo(() => {
    if (isAdmin) return ['pubgm', 'ml', 'ff'];
    if (role === 'panitia_pubgm') return ['pubgm'];
    if (role === 'panitia_ml') return ['ml'];
    return ['ff'];
  }, [isAdmin, role]);

  const [adminSection, setAdminSection] = useState<
    'divisions' | 'posts' | 'seasons' | 'committee'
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
    mimeType: 'image/jpeg' | 'application/pdf';
  } | null>(null);

  // Committee User form state (Admin)
  const [commEmail, setCommEmail] = useState('');
  const [commPassword, setCommPassword] = useState('');
  const [commName, setCommName] = useState('');
  const [commRole, setCommRole] = useState<CommitteeRole>('panitia_pubgm');
  const [commSkRef, setCommSkRef] = useState('SK-001/EP-S3/2026');
  const [creatingComm, setCreatingComm] = useState(false);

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
    mimeType: 'image/jpeg' | 'application/pdf';
  } | null>(null);
  const [savingPost, setSavingPost] = useState(false);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await seedSampleSeason3();
      setStatusMsg('Data contoh Season 3 berhasil dimuat & aktif di Homepage!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data contoh.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const id = `season_${seasonNumber}_${Date.now().toString(36)}`;
    const now = serverTimestamp();

    try {
      const batch = writeBatch(db);
      for (const s of seasons) {
        if (s.status === 'ACTIVE') {
          batch.update(doc(db, 'seasons', s.id), {
            status: 'ARCHIVED',
            updatedAt: now,
          });
        }
      }

      batch.set(doc(db, 'seasons', id), {
        name: seasonName.trim() || `Esport Peninjauan — Season ${seasonNumber}`,
        seasonNumber: Math.max(1, Math.floor(seasonNumber)),
        status: 'ACTIVE',
        prizePool: prizePool.trim() || 'Rp 10.000.000',
        maxTeamsPerGame: Math.max(4, Math.min(64, maxTeams)),
        startDate,
        endDate,
        skFileId: skMeta?.fileId ?? null,
        skFileName: skMeta?.fileName ?? null,
        skMimeType: skMeta?.mimeType ?? null,
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      });

      await batch.commit();
      setSkMeta(null);
      setErrorMsg(null);
      setStatusMsg(`Season ${seasonNumber} berhasil dibuat dan diaktifkan!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `seasons/${id}`);
    }
  };

  const handleActivateSeason = async (target: Season) => {
    const now = serverTimestamp();
    try {
      const batch = writeBatch(db);
      for (const s of seasons) {
        if (s.id === target.id) {
          batch.update(doc(db, 'seasons', s.id), {
            status: 'ACTIVE',
            updatedAt: now,
          });
        } else if (s.status === 'ACTIVE') {
          batch.update(doc(db, 'seasons', s.id), {
            status: 'ARCHIVED',
            updatedAt: now,
          });
        }
      }
      await batch.commit();
      setErrorMsg(null);
      setStatusMsg(`${target.name} kini menjadi Season ACTIVE di Homepage.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `seasons/${target.id}`);
    }
  };

  const handleAttachSkToSeason = async (
    target: Season,
    meta: { fileId: string; fileName: string; mimeType: 'image/jpeg' | 'application/pdf' },
  ) => {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'seasons', target.id), {
        skFileId: meta.fileId,
        skFileName: meta.fileName,
        skMimeType: meta.mimeType,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setErrorMsg(null);
      setStatusMsg(`SK Kepanitiaan berhasil ditautkan ke ${target.name}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `seasons/${target.id}`);
    }
  };

  const handleDeleteSeason = async (target: Season) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'seasons', target.id));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `seasons/${target.id}`);
    }
  };

  const handleAddCommitteeUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    const uid = auth.currentUser?.uid;
    const cleanEmail = commEmail.trim().toLowerCase();
    const cleanPass = commPassword.trim();
    if (!uid || !cleanEmail.includes('@')) return;

    if (cleanPass && cleanPass.length < 6) {
      setErrorMsg('Password awal panitia minimal 6 karakter.');
      return;
    }

    setCreatingComm(true);
    let authNotice = '';

    if (cleanPass) {
      try {
        const res = await createCommitteeAuthAccount(cleanEmail, cleanPass);
        authNotice = res.verificationSent
          ? ' Akun Email/Password dibuat & email verifikasi telah dikirim.'
          : ' Akun Email/Password dibuat.';
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/email-already-in-use')) {
          authNotice = ' (Akun Auth sudah ada sebelumnya, role diperbarui).';
        } else if (msg.includes('auth/operation-not-allowed')) {
          setErrorMsg(
            'Metode login Email/Password belum diaktifkan di Firebase Console. Role tetap disimpan untuk login Google, silakan aktifkan provider Email/Password di Firebase Authentication.',
          );
        } else {
          setErrorMsg(`Gagal membuat akun password: ${msg}`);
          setCreatingComm(false);
          return;
        }
      }
    }

    const now = serverTimestamp();
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'committee_users', cleanEmail), {
        email: cleanEmail,
        displayName: commName.trim() || cleanEmail.split('@')[0],
        role: commRole,
        skReference: commSkRef.trim() || 'SK-EP-2026',
        active: true,
        assignedBy: uid,
        createdAt: now,
        updatedAt: now,
      });
      await batch.commit();
      setCommEmail('');
      setCommPassword('');
      setCommName('');
      setStatusMsg(
        `Email panitia ${cleanEmail} (${ROLE_LABELS[commRole]}) berhasil didaftarkan.${authNotice}`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `committee_users/${cleanEmail}`);
    } finally {
      setCreatingComm(false);
    }
  };

  const handleToggleCommitteeActive = async (emailKey: string, nextActive: boolean) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'committee_users', emailKey), {
        active: nextActive,
        assignedBy: uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `committee_users/${emailKey}`);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    const uid = auth.currentUser?.uid;
    if (!uid || !targetSeason) return;

    const cleanTitle = postTitle.trim();
    const cleanContent = postContent.trim();
    if (cleanTitle.length < 2 || cleanContent.length < 5) {
      setErrorMsg('Judul (min. 2 huruf) dan isi postingan (min. 5 huruf) wajib diisi.');
      return;
    }

    setSavingPost(true);
    const postId = `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const now = serverTimestamp();
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'posts', postId), {
        seasonId: targetSeason.id,
        game: postGame,
        title: cleanTitle.slice(0, 140),
        content: cleanContent.slice(0, 2500),
        category: postCategory,
        coverImageUrl: postCoverMeta ? null : postPresetCover || null,
        coverFileId: postCoverMeta?.fileId ?? null,
        pinned: postPinned,
        authorName: (
          authSession.committeeProfile?.displayName ||
          auth.currentUser?.displayName ||
          'Super Admin Esport Peninjauan'
        ).slice(0, 100),
        createdBy: uid,
        createdAt: now,
        updatedAt: now,
      });
      await batch.commit();
      setPostTitle('');
      setPostContent('');
      setPostCoverMeta(null);
      setStatusMsg(`Postingan "${cleanTitle}" berhasil dipublikasikan ke Halaman Utama!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `posts/${postId}`);
    } finally {
      setSavingPost(false);
    }
  };

  const handleTogglePostPinned = async (post: Post) => {
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        pinned: !post.pinned,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `posts/${post.id}`);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'posts', postId));
      await batch.commit();
      setStatusMsg('Postingan dihapus dari Halaman Utama.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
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
      });
      await updateDoc(doc(db, 'players', player.id), {
        photoFileId: uploaded.fileId,
        photoUrl: null,
        updatedAt: serverTimestamp(),
      });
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
    const teamPlayers = players.filter((p) => p.teamId === teamId);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'teams', teamId));
      for (const p of teamPlayers) {
        batch.delete(doc(db, 'players', p.id));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teams/${teamId}`);
    }
  };

  const actorRoleLabel = ROLE_LABELS[role];

  return (
    <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pb-16 pt-4 space-y-6">
      {/* Workspace Header */}
      <div className="bg-white rounded-3xl p-6 border border-[#E6EBE8] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#6F767E]">
            <span>{actorRoleLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{authSession.user?.email}</span>
          </div>
          <h1 className="text-2xl font-display font-extrabold text-[#1A1D1F]">
            Workspace Manajemen Turnamen
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {isAdmin && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDemo()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#385E72] hover:bg-[#2F5062] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5 text-[#82D193]" />
              {seeding ? 'Memuat Data...' : 'Muat Data Contoh Season 3'}
            </button>
          )}

          <button
            type="button"
            onClick={onGoHome}
            className="px-4 py-2 rounded-full bg-[#F4F6F5] hover:bg-[#E7ECE9] text-xs font-semibold text-[#1A1D1F] cursor-pointer"
          >
            Lihat Homepage Live
          </button>

          <button
            type="button"
            onClick={() => void signOutCommittee()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-5 py-3.5 rounded-2xl bg-[#EAF6ED] border border-[#CBE7D2] text-xs font-semibold text-[#2D7A42] flex items-center gap-2">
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
                ? 'bg-[#74C686] text-white'
                : 'bg-white text-[#6F767E] border border-[#E6EBE8]'
            }`}
          >
            Kelola Cabang Game
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('posts')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              adminSection === 'posts'
                ? 'bg-[#74C686] text-white'
                : 'bg-white text-[#6F767E] border border-[#E6EBE8]'
            }`}
          >
            Postingan & Pengumuman ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('seasons')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              adminSection === 'seasons'
                ? 'bg-[#74C686] text-white'
                : 'bg-white text-[#6F767E] border border-[#E6EBE8]'
            }`}
          >
            Manajemen Season & SK
          </button>
          <button
            type="button"
            onClick={() => setAdminSection('committee')}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              adminSection === 'committee'
                ? 'bg-[#74C686] text-white'
                : 'bg-white text-[#6F767E] border border-[#E6EBE8]'
            }`}
          >
            SK & Akses Panitia ({committeeUsers.length})
          </button>
        </div>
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
                            ? 'border-[#74C686]'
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
                  label="Atau Upload Foto Sampul Postingan (.jpg)"
                  category="post_image"
                  game={postGame}
                  seasonId={targetSeason.id}
                  imageOnly
                  currentFileId={postCoverMeta?.fileId}
                  currentFileName={postCoverMeta?.fileName}
                  currentMimeType={postCoverMeta?.mimeType}
                  onUploaded={setPostCoverMeta}
                  onPreview={(id) => setPreviewFileId(id)}
                  onClear={() => setPostCoverMeta(null)}
                />

                <label className="flex items-center gap-2 text-xs font-medium text-[#1A1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={postPinned}
                    onChange={(e) => setPostPinned(e.target.checked)}
                    className="w-4 h-4 accent-[#74C686] rounded"
                  />
                  <span>Sematkan (Pin) di posisi paling atas Homepage</span>
                </label>

                <button
                  type="submit"
                  disabled={savingPost}
                  className="w-full py-3 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Megaphone className="w-4 h-4" />
                  {savingPost ? 'Mempublikasikan...' : 'Publikasikan ke Halaman Utama'}
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-3 bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                  Postingan Terpublikasi ({posts.length})
                </h2>
                <p className="text-xs text-[#6F767E]">
                  Daftar informasi resmi untuk {targetSeason?.name ?? 'Season ini'}
                </p>
              </div>
              <Megaphone className="w-5 h-5 text-[#385E72]" />
            </div>

            <div className="space-y-3">
              {posts.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#6F767E] bg-[#F8FAF9] rounded-2xl">
                  Belum ada postingan pada Season ini. Buat pengumuman baru di formulir sebelah kiri.
                </p>
              ) : (
                posts.map((post) => (
                  <div
                    key={post.id}
                    className="p-4 rounded-2xl border border-[#E5EAE7] bg-[#F9FBFA] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EAF6ED] text-[#2D7A42] text-[10px] font-bold">
                            {POST_CATEGORY_LABELS[post.category]}
                          </span>
                          <span className="text-[11px] font-semibold text-[#385E72]">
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
              className="w-full py-3 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold cursor-pointer"
            >
              Simpan & Aktifkan Season
            </button>
          </form>

          <div className="lg:col-span-3 bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4">
            <div>
              <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                Daftar Season ({seasons.length})
              </h2>
              <p className="text-xs text-[#6F767E]">
                Hanya satu Season yang berstatus ACTIVE untuk tayang utama di Homepage
              </p>
            </div>

            <div className="space-y-3">
              {seasons.map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-2xl border border-[#E5EAE7] bg-[#F9FBFA] space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#1A1D1F]">
                          {s.name}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            s.status === 'ACTIVE'
                              ? 'bg-[#EAF6ED] text-[#2D7A42]'
                              : 'bg-[#ECEFED] text-[#6F767E]'
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#6F767E] font-mono-tabular mt-0.5">
                        {s.prizePool} · Kuota {s.maxTeamsPerGame} tim · {s.startDate} s/d {s.endDate}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {s.status !== 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => void handleActivateSeason(s)}
                          className="px-3.5 py-1.5 rounded-full bg-[#385E72] text-white text-xs font-semibold cursor-pointer"
                        >
                          Aktifkan
                        </button>
                      )}
                      {s.skFileId && (
                        <button
                          type="button"
                          onClick={() => setPreviewFileId(s.skFileId!)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-[#D8E0DC] text-xs font-semibold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#385E72]" />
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
                Tetapkan email, password awal (opsional), dan divisi sesuai SK resmi
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Email Panitia</label>
              <input
                type="email"
                required
                value={commEmail}
                onChange={(e) => setCommEmail(e.target.value)}
                placeholder="panitia@esportpeninjauan.id"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">
                Password Awal Akun (Min. 6 Karakter)
              </label>
              <input
                type="password"
                minLength={6}
                value={commPassword}
                onChange={(e) => setCommPassword(e.target.value)}
                placeholder="Isi untuk membuat login Email + Password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F6F5] text-sm outline-none"
              />
              <p className="text-[11px] text-[#6F767E]">
                Kosongkan jika panitia hanya login via Google. Jika diisi, sistem mengirim email verifikasi ke akun tersebut.
              </p>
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
              className="w-full py-3 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {creatingComm ? 'Mendaftarkan...' : 'Simpan Hak Akses Panitia'}
            </button>
          </form>

          <div className="lg:col-span-3 bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                  Daftar Panitia Resmi ({committeeUsers.length})
                </h2>
                <p className="text-xs text-[#6F767E]">
                  Isolasi akses diterapkan otomatis di level keamanan basis data
                </p>
              </div>
              <Shield className="w-5 h-5 text-[#385E72]" />
            </div>

            <div className="divide-y divide-[#F1F4F2]">
              {committeeUsers.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#6F767E]">
                  Belum ada email panitia tambahan yang didaftarkan.
                </p>
              ) : (
                committeeUsers.map((cu) => (
                  <div
                    key={cu.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#1A1D1F]">
                        {cu.displayName} ·{' '}
                        <span className="text-[#2D7A42]">
                          {ROLE_LABELS[cu.role]}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#6F767E] font-mono-tabular">
                        {cu.email} · {cu.skReference}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void handleToggleCommitteeActive(cu.id, !cu.active)
                      }
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                        cu.active
                          ? 'bg-[#EAF6ED] text-[#2D7A42]'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {cu.active ? 'Aktif' : 'Non-Aktif'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: DIVISION WORKSPACE (Teams, Scores, Bracket) */}
      {(!isAdmin || adminSection === 'divisions') && (
        <div className="space-y-6">
          {/* Division & Season Controls */}
          <div className="bg-white rounded-3xl p-5 border border-[#E6EBE8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              {allowedGames.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGame(g)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    selectedGame === g
                      ? 'bg-[#385E72] text-white'
                      : 'bg-[#F4F6F5] text-[#6F767E] hover:text-[#1A1D1F]'
                  }`}
                >
                  {GAME_META[g].name}
                </button>
              ))}

              {isAdmin && seasons.length > 0 && (
                <select
                  value={targetSeason?.id ?? ''}
                  onChange={(e) => setManageSeasonId(e.target.value)}
                  className="px-3.5 py-2 rounded-full bg-[#F4F6F5] text-xs font-semibold text-[#1A1D1F] outline-none"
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#74C686] hover:bg-[#63B675] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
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
              <div className="bg-white rounded-3xl p-6 border border-[#E6EBE8] space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-display font-bold text-[#1A1D1F]">
                      Tim Terdaftar — {GAME_META[selectedGame].name} ({teams.length})
                    </h2>
                    <p className="text-xs text-[#6F767E]">
                      Roster pemain lengkap dengan foto player & pemeriksaan dokumen
                    </p>
                  </div>
                  <Users className="w-5 h-5 text-[#385E72]" />
                </div>

                {teams.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#6F767E] bg-[#F8FAF9] rounded-2xl">
                    Belum ada tim terdaftar untuk {GAME_META[selectedGame].name} pada Season ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {teams.map((t) => {
                      const teamPlayers = players.filter((p) => p.teamId === t.id);
                      return (
                        <div
                          key={t.id}
                          className="p-4 rounded-2xl border border-[#E5EAE7] bg-[#F9FBFA] flex flex-col justify-between gap-3"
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
                                <p className="text-sm font-bold text-[#1A1D1F] truncate">
                                  {t.name}
                                </p>
                                <p className="text-[11px] font-mono-tabular text-[#6F767E]">
                                  {t.shortTag} · {t.status}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => void handleDeleteTeam(t.id)}
                              aria-label="Hapus tim"
                              className="p-1.5 rounded-lg text-[#6F767E] hover:text-red-600 hover:bg-red-50 cursor-pointer"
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
                                  className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-[#ECEFED]"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <PlayerAvatar
                                      nickname={pl.nickname}
                                      photoUrl={pl.photoUrl}
                                      photoFileId={pl.photoFileId}
                                      size="sm"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-[#1A1D1F] truncate">
                                        {pl.nickname}
                                      </p>
                                      <p className="text-[10px] text-[#6F767E] truncate">
                                        {pl.roleInTeam}
                                      </p>
                                    </div>
                                  </div>

                                  <label
                                    title="Ganti Foto Player (.jpg)"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#F4F6F5] hover:bg-[#EAF6ED] text-[10px] font-semibold text-[#385E72] shrink-0 cursor-pointer"
                                  >
                                    <Camera className="w-3 h-3" />
                                    <span>
                                      {updatingPlayerPhotoId === pl.id
                                        ? '...'
                                        : 'Foto'}
                                    </span>
                                    <input
                                      type="file"
                                      accept=".jpg,.jpeg,image/jpeg"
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
                              <div className="text-xs text-[#6F767E]">
                                <span className="font-semibold text-[#1A1D1F]">
                                  Roster:{' '}
                                </span>
                                {t.playerNames.join(', ')}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-1 border-t border-[#EAEFED]">
                            {t.docFileId ? (
                              <button
                                type="button"
                                onClick={() => setPreviewFileId(t.docFileId!)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2D7A42] hover:underline cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Preview Berkas ({t.docMimeType === 'application/pdf' ? 'PDF' : 'JPG'})
                              </button>
                            ) : (
                              <span className="text-[11px] text-[#6F767E]">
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

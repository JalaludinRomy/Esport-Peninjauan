import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  Cloud,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FolderTree,
  Image as ImageIcon,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type { DocumentMimeType, GameSlug, SiteSettings } from '../../types/database.ts';
import {
  apiGet,
  apiPatch,
  apiPost,
  setAuthSession,
  type AuthUserProfile,
} from '../../lib/api.ts';
import { GAME_META } from '../../lib/assets.ts';
import { sanitizeRealMediaUrl } from '../../lib/initials.ts';
import {
  isGoogleDriveFileId,
  listGoogleDriveFolderFiles,
  organizeLegacyDriveFiles,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  useGoogleDriveAuth,
  type GoogleDriveListedFile,
} from '../../lib/googleDrive.ts';
import { migrateCloudDocToGoogleDrive } from '../../lib/storage.ts';
import { SUPABASE_SCHEMA_SQL } from '../../lib/schemaSql.ts';
import { useToast } from '../../lib/toast.tsx';
import { useAuthSession, useSiteSettingsRealtime } from '../../lib/tournamentHooks.ts';
import { FileUploader } from '../shared/FileUploader.tsx';
import { GameLogo, WebBrandLogo } from '../shared/GameLogo.tsx';

interface DbSummaryResponse {
  mode: 'supabase' | 'memory';
  counts: {
    seasons: number;
    committeeAccounts: number;
    posts: number;
    teams: number;
    players: number;
    matchResults: number;
    mlBrackets: number;
    documents: number;
  };
  envStatus: {
    hasSupabaseUrl: boolean;
    hasViteSupabaseUrl: boolean;
    hasServiceRoleKey: boolean;
    hasViteAnonKey: boolean;
    hasAdminPasswordEnv: boolean;
  };
}

interface SupabaseTestResponse {
  configured: boolean;
  connected: boolean;
  message: string;
  sampleError?: string;
  diagnosticHint?: string;
  tables: { name: string; ok: boolean; error?: string }[];
}

const VERCEL_ENV_TEMPLATE = `SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=PASTE_SERVICE_ROLE_KEY_DARI_SUPABASE
VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=PASTE_ANON_PUBLIC_KEY_DARI_SUPABASE
ADMIN_USERNAME=admin
ADMIN_PASSWORD=MASUKKAN_PASSWORD_ADMIN_ANDA`;

export function AdminSettingsPanel({ seasonId }: { seasonId: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: settings } = useSiteSettingsRealtime();
  const driveAuth = useGoogleDriveAuth();
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Logo & Branding form state
  const [siteName, setSiteName] = useState('Esport Peninjauan');
  const [webLogoUrl, setWebLogoUrl] = useState('');
  const [webLogoFileId, setWebLogoFileId] = useState<string | null>(null);
  const [webLogoFileName, setWebLogoFileName] = useState<string | null>(null);
  const [webLogoMime, setWebLogoMime] = useState<DocumentMimeType | null>(null);

  const [faviconUrl, setFaviconUrl] = useState('');
  const [faviconFileId, setFaviconFileId] = useState<string | null>(null);
  const [faviconFileName, setFaviconFileName] = useState<string | null>(null);
  const [faviconMime, setFaviconMime] = useState<DocumentMimeType | null>(null);

  const [pubgmLogoUrl, setPubgmLogoUrl] = useState('');
  const [pubgmLogoFileId, setPubgmLogoFileId] = useState<string | null>(null);
  const [pubgmLogoFileName, setPubgmLogoFileName] = useState<string | null>(null);
  const [pubgmLogoMime, setPubgmLogoMime] = useState<DocumentMimeType | null>(null);

  const [mlLogoUrl, setMlLogoUrl] = useState('');
  const [mlLogoFileId, setMlLogoFileId] = useState<string | null>(null);
  const [mlLogoFileName, setMlLogoFileName] = useState<string | null>(null);
  const [mlLogoMime, setMlLogoMime] = useState<DocumentMimeType | null>(null);

  const [ffLogoUrl, setFfLogoUrl] = useState('');
  const [ffLogoFileId, setFfLogoFileId] = useState<string | null>(null);
  const [ffLogoFileName, setFfLogoFileName] = useState<string | null>(null);
  const [ffLogoMime, setFfLogoMime] = useState<DocumentMimeType | null>(null);

  const [savingSettings, setSavingSettings] = useState(false);

  // Database Panel State
  const {
    data: dbSummary,
    error: summaryError,
    isFetching: loadingSummary,
    refetch: refetchSummary,
  } = useQuery<DbSummaryResponse>({
    queryKey: ['admin_db_summary'],
    queryFn: () => apiGet<DbSummaryResponse>('/api/admin/db-summary'),
  });

  const [testingDb, setTestingDb] = useState(false);
  const [dbTestResult, setDbTestResult] = useState<SupabaseTestResponse | null>(null);
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [organizingDrive, setOrganizingDrive] = useState(false);
  const [driveFiles, setDriveFiles] = useState<GoogleDriveListedFile[]>([]);
  const [loadingDriveFiles, setLoadingDriveFiles] = useState(false);

  const { user: authUser } = useAuthSession();
  const supabaseToastShownRef = useRef(false);
  const summaryErrNotifiedRef = useRef<string | null>(null);
  const lastDriveAuthErrRef = useRef<string | null>(null);

  useEffect(() => {
    if (dbSummary?.mode === 'supabase' && !supabaseToastShownRef.current) {
      supabaseToastShownRef.current = true;
      toast.success(
        'Terhubung ke Supabase',
        'Penyimpanan awan aktif dan tersinkron.',
      );
    }
  }, [dbSummary?.mode, toast]);

  useEffect(() => {
    if (!summaryError) return;
    const msg =
      summaryError instanceof Error
        ? summaryError.message
        : 'Gagal membaca ringkasan basis data.';
    if (summaryErrNotifiedRef.current !== msg) {
      summaryErrNotifiedRef.current = msg;
      toast.error('Gagal Memuat Status Server', msg);
    }
  }, [summaryError, toast]);

  useEffect(() => {
    if (!driveAuth.error) {
      lastDriveAuthErrRef.current = null;
      return;
    }
    if (lastDriveAuthErrRef.current !== driveAuth.error) {
      lastDriveAuthErrRef.current = driveAuth.error;
      toast.error('Kendala Google Drive', driveAuth.error);
    }
  }, [driveAuth.error, toast]);

  const refreshDriveFiles = async () => {
    if (!driveAuth.connected) {
      setDriveFiles([]);
      return;
    }
    setLoadingDriveFiles(true);
    try {
      const res = await listGoogleDriveFolderFiles();
      setDriveFiles(res.files);
    } catch (err) {
      toast.error(
        'Gagal Memeriksa Drive',
        err instanceof Error ? err.message : 'Gagal membaca isi folder Google Drive.',
      );
    } finally {
      setLoadingDriveFiles(false);
    }
  };

  const handleOrganizeDriveFolders = async () => {
    if (!driveAuth.connected) return;
    setOrganizingDrive(true);
    try {
      const moved = await organizeLegacyDriveFiles();
      await refreshDriveFiles();
      if (moved > 0) {
        toast.success(
          'Folder Drive Dirapikan',
          `${moved} berkas lama berhasil dipindahkan ke subfolder kategori.`,
        );
      } else {
        toast.info(
          'Folder Sudah Rapi',
          'Seluruh berkas di Google Drive sudah tersusun sesuai kategori.',
        );
      }
    } catch (err) {
      toast.error(
        'Gagal Merapikan Folder',
        err instanceof Error ? err.message : 'Tidak dapat menyusun ulang folder Drive.',
      );
    } finally {
      setOrganizingDrive(false);
    }
  };

  useEffect(() => {
    if (driveAuth.connected) {
      void refreshDriveFiles();
    } else {
      setDriveFiles([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveAuth.connected, webLogoFileId, faviconFileId, pubgmLogoFileId, mlLogoFileId, ffLogoFileId, authUser?.avatarFileId]);

  const assetLocationChecks = [
    { label: 'Foto Profil Akun', fileId: authUser?.avatarFileId ?? null },
    { label: 'Logo Web Utama', fileId: webLogoFileId },
    { label: 'Logo Falcon / Favicon', fileId: faviconFileId },
    { label: 'Logo PUBGM', fileId: pubgmLogoFileId },
    { label: 'Logo Mobile Legends', fileId: mlLogoFileId },
    { label: 'Logo Free Fire', fileId: ffLogoFileId },
  ];

  const pendingCloudItemsCount = assetLocationChecks.filter(
    (item) => Boolean(item.fileId) && !isGoogleDriveFileId(item.fileId),
  ).length;

  const handleMigrateCloudAssetsToDrive = async () => {
    if (!driveAuth.connected) return;
    setSyncingDrive(true);
    let movedCount = 0;
    try {
      const settingsPatch: Partial<{
        webLogoFileId: string | null;
        webLogoUrl: string | null;
        faviconFileId: string | null;
        faviconUrl: string | null;
        pubgmLogoFileId: string | null;
        pubgmLogoUrl: string | null;
        mlLogoFileId: string | null;
        mlLogoUrl: string | null;
        ffLogoFileId: string | null;
        ffLogoUrl: string | null;
      }> = {};

      if (webLogoFileId && !isGoogleDriveFileId(webLogoFileId)) {
        const res = await migrateCloudDocToGoogleDrive({
          fileId: webLogoFileId,
          category: 'brand_logo',
          folderType: 'web_logo',
          game: 'all',
          seasonId,
        });
        setWebLogoFileId(res.fileId);
        setWebLogoFileName(res.fileName);
        setWebLogoMime(res.mimeType);
        settingsPatch.webLogoFileId = res.fileId;
        settingsPatch.webLogoUrl = null;
        movedCount += 1;
      }

      if (faviconFileId && !isGoogleDriveFileId(faviconFileId)) {
        const res = await migrateCloudDocToGoogleDrive({
          fileId: faviconFileId,
          category: 'brand_logo',
          folderType: 'web_logo',
          game: 'all',
          seasonId,
        });
        setFaviconFileId(res.fileId);
        setFaviconFileName(res.fileName);
        setFaviconMime(res.mimeType);
        settingsPatch.faviconFileId = res.fileId;
        settingsPatch.faviconUrl = null;
        movedCount += 1;
      }

      if (pubgmLogoFileId && !isGoogleDriveFileId(pubgmLogoFileId)) {
        const res = await migrateCloudDocToGoogleDrive({
          fileId: pubgmLogoFileId,
          category: 'brand_logo',
          folderType: 'game_logo',
          game: 'pubgm',
          seasonId,
        });
        setPubgmLogoFileId(res.fileId);
        setPubgmLogoFileName(res.fileName);
        setPubgmLogoMime(res.mimeType);
        settingsPatch.pubgmLogoFileId = res.fileId;
        settingsPatch.pubgmLogoUrl = null;
        movedCount += 1;
      }

      if (mlLogoFileId && !isGoogleDriveFileId(mlLogoFileId)) {
        const res = await migrateCloudDocToGoogleDrive({
          fileId: mlLogoFileId,
          category: 'brand_logo',
          folderType: 'game_logo',
          game: 'ml',
          seasonId,
        });
        setMlLogoFileId(res.fileId);
        setMlLogoFileName(res.fileName);
        setMlLogoMime(res.mimeType);
        settingsPatch.mlLogoFileId = res.fileId;
        settingsPatch.mlLogoUrl = null;
        movedCount += 1;
      }

      if (ffLogoFileId && !isGoogleDriveFileId(ffLogoFileId)) {
        const res = await migrateCloudDocToGoogleDrive({
          fileId: ffLogoFileId,
          category: 'brand_logo',
          folderType: 'game_logo',
          game: 'ff',
          seasonId,
        });
        setFfLogoFileId(res.fileId);
        setFfLogoFileName(res.fileName);
        setFfLogoMime(res.mimeType);
        settingsPatch.ffLogoFileId = res.fileId;
        settingsPatch.ffLogoUrl = null;
        movedCount += 1;
      }

      if (Object.keys(settingsPatch).length > 0) {
        await persistSettingsPayload(
          settingsPatch,
          'Logo berhasil dipindahkan ke Google Drive!',
        );
      }

      if (authUser?.avatarFileId && !isGoogleDriveFileId(authUser.avatarFileId)) {
        const res = await migrateCloudDocToGoogleDrive({
          fileId: authUser.avatarFileId,
          category: 'user_avatar',
          folderType: authUser.role === 'super_admin' ? 'profile_photo' : 'user_photo',
          game: 'all',
          seasonId: 'profile',
        });
        const profRes = await apiPatch<{ token: string; user: AuthUserProfile }>(
          '/api/auth/profile',
          {
            avatarFileId: res.fileId,
            avatarUrl: null,
          },
        );
        setAuthSession(profRes.token, profRes.user);
        movedCount += 1;
      }

      if (movedCount > 0) {
        await refreshDriveFiles();
        toast.success(
          'Sinkronisasi Google Drive selesai',
          `${movedCount} foto/logo berhasil dipindahkan ke folder Esport Peninjauan di Google Drive Anda.`,
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindahkan berkas ke Google Drive.';
      toast.error('Sinkronisasi Drive Gagal', msg);
    } finally {
      setSyncingDrive(false);
    }
  };

  const lastSyncedStampRef = useRef<string | null>(null);
  const activeHostname =
    typeof window !== 'undefined' && window.location.hostname
      ? window.location.hostname
      : 'esport-peninjauan.vercel.app';

  useEffect(() => {
    if (!settings) return;
    const stamp = JSON.stringify({
      updatedAt: settings.updatedAt ?? null,
      siteName: settings.siteName,
      webLogoUrl: settings.webLogoUrl,
      webLogoFileId: settings.webLogoFileId,
      faviconUrl: settings.faviconUrl,
      faviconFileId: settings.faviconFileId,
      pubgmLogoUrl: settings.pubgmLogoUrl,
      pubgmLogoFileId: settings.pubgmLogoFileId,
      mlLogoUrl: settings.mlLogoUrl,
      mlLogoFileId: settings.mlLogoFileId,
      ffLogoUrl: settings.ffLogoUrl,
      ffLogoFileId: settings.ffLogoFileId,
    });
    if (lastSyncedStampRef.current === stamp) return;
    lastSyncedStampRef.current = stamp;
    setSiteName(settings.siteName || 'Esport Peninjauan');
    setWebLogoUrl(sanitizeRealMediaUrl(settings.webLogoUrl) ?? '');
    setWebLogoFileId(settings.webLogoFileId ?? null);
    setFaviconUrl(sanitizeRealMediaUrl(settings.faviconUrl) ?? '');
    setFaviconFileId(settings.faviconFileId ?? null);
    setPubgmLogoUrl(sanitizeRealMediaUrl(settings.pubgmLogoUrl) ?? '');
    setPubgmLogoFileId(settings.pubgmLogoFileId ?? null);
    setMlLogoUrl(sanitizeRealMediaUrl(settings.mlLogoUrl) ?? '');
    setMlLogoFileId(settings.mlLogoFileId ?? null);
    setFfLogoUrl(sanitizeRealMediaUrl(settings.ffLogoUrl) ?? '');
    setFfLogoFileId(settings.ffLogoFileId ?? null);
  }, [settings]);

  const persistSettingsPayload = async (
    overrides: Partial<{
      siteName: string;
      webLogoUrl: string | null;
      webLogoFileId: string | null;
      faviconUrl: string | null;
      faviconFileId: string | null;
      pubgmLogoUrl: string | null;
      pubgmLogoFileId: string | null;
      mlLogoUrl: string | null;
      mlLogoFileId: string | null;
      ffLogoUrl: string | null;
      ffLogoFileId: string | null;
    }> = {},
    customToastTitle?: string,
  ) => {
    setSavingSettings(true);
    try {
      const nextWebFileId =
        overrides.webLogoFileId !== undefined ? overrides.webLogoFileId : webLogoFileId;
      const nextWebUrl =
        overrides.webLogoUrl !== undefined
          ? overrides.webLogoUrl
          : nextWebFileId
            ? null
            : webLogoUrl.trim() || null;

      const nextFavFileId =
        overrides.faviconFileId !== undefined ? overrides.faviconFileId : faviconFileId;
      const nextFavUrl =
        overrides.faviconUrl !== undefined
          ? overrides.faviconUrl
          : nextFavFileId
            ? null
            : faviconUrl.trim() || null;

      const nextPubgmFileId =
        overrides.pubgmLogoFileId !== undefined ? overrides.pubgmLogoFileId : pubgmLogoFileId;
      const nextPubgmUrl =
        overrides.pubgmLogoUrl !== undefined
          ? overrides.pubgmLogoUrl
          : nextPubgmFileId
            ? null
            : pubgmLogoUrl.trim() || null;

      const nextMlFileId =
        overrides.mlLogoFileId !== undefined ? overrides.mlLogoFileId : mlLogoFileId;
      const nextMlUrl =
        overrides.mlLogoUrl !== undefined
          ? overrides.mlLogoUrl
          : nextMlFileId
            ? null
            : mlLogoUrl.trim() || null;

      const nextFfFileId =
        overrides.ffLogoFileId !== undefined ? overrides.ffLogoFileId : ffLogoFileId;
      const nextFfUrl =
        overrides.ffLogoUrl !== undefined
          ? overrides.ffLogoUrl
          : nextFfFileId
            ? null
            : ffLogoUrl.trim() || null;

      const saved = await apiPatch<SiteSettings>('/api/admin/settings', {
        siteName: (overrides.siteName ?? siteName).trim() || 'Esport Peninjauan',
        webLogoUrl: nextWebUrl,
        webLogoFileId: nextWebFileId,
        faviconUrl: nextFavUrl,
        faviconFileId: nextFavFileId,
        pubgmLogoUrl: nextPubgmUrl,
        pubgmLogoFileId: nextPubgmFileId,
        mlLogoUrl: nextMlUrl,
        mlLogoFileId: nextMlFileId,
        ffLogoUrl: nextFfUrl,
        ffLogoFileId: nextFfFileId,
      });
      queryClient.setQueryData(['site_settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['site_settings'] });
      const msg =
        customToastTitle ??
        'Identitas web dan logo berhasil disimpan.';
      toast.success('Pengaturan Tersimpan', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan logo.';
      toast.error('Gagal Menyimpan', msg);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistSettingsPayload();
  };

  const handleTestSupabase = async () => {
    setTestingDb(true);
    try {
      const res = await apiPost<SupabaseTestResponse>('/api/admin/test-supabase', {});
      setDbTestResult(res);
      await refetchSummary();
      if (res.connected) {
        toast.success('Terhubung ke Supabase', res.message);
      } else {
        toast.error('Tabel Supabase Belum Lengkap', res.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menguji koneksi Supabase.';
      toast.error('Uji Koneksi Gagal', msg);
    } finally {
      setTestingDb(false);
    }
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    try {
      const data = await apiGet<Record<string, unknown>>('/api/admin/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `esport-peninjauan-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Cadangan Diunduh', 'Berkas cadangan (.json) berhasil diekspor.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor cadangan.';
      toast.error('Ekspor Gagal', msg);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    setBackupBusy(true);
    try {
      const text = await file.text();
      const json = JSON.parse(text) as Record<string, unknown>;
      const res = await apiPost<{ importedCount: number }>('/api/admin/restore', json);
      await queryClient.invalidateQueries();
      const msg = `Berhasil memulihkan ${res.importedCount} entri data dari cadangan.`;
      toast.success('Pemulihan Berhasil', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Berkas cadangan tidak valid.';
      toast.error('Impor Gagal', msg);
    } finally {
      setBackupBusy(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const copyText = async (val: string, kind: 'sql' | 'env' | 'domain') => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === 'sql') {
        setCopiedSql(true);
        toast.info('Skema SQL disalin', 'Tempel di Supabase SQL Editor lalu klik Run.');
        setTimeout(() => setCopiedSql(false), 2500);
      } else if (kind === 'env') {
        setCopiedEnv(true);
        toast.info('Template .env disalin');
        setTimeout(() => setCopiedEnv(false), 2500);
      } else {
        setCopiedDomain(true);
        toast.info('Domain aktif disalin');
        setTimeout(() => setCopiedDomain(false), 2500);
      }
    } catch {
      // Clipboard blocked
    }
  };

  const isSupabaseActive = dbSummary?.mode === 'supabase';

  const renderGameLogoConfig = (
    game: GameSlug,
    urlVal: string,
    setUrlVal: (v: string) => void,
    fileId: string | null,
    setFileId: (v: string | null) => void,
    fileName: string | null,
    setFileName: (v: string | null) => void,
    mime: DocumentMimeType | null,
    setMime: (v: DocumentMimeType | null) => void,
  ) => (
    <div
      key={game}
      className="p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <GameLogo
            game={game}
            size="xl"
            overrideUrl={fileId ? null : urlVal.trim() || null}
            overrideFileId={fileId}
          />
          <div>
            <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Logo {GAME_META[game].name}
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {fileId || urlVal.trim()
                ? 'Menggunakan Logo Kustom/Original'
                : 'Menggunakan Emblem Bawaan'}
            </p>
          </div>
        </div>

        {(fileId || urlVal.trim()) && (
          <button
            type="button"
            onClick={() => {
              setUrlVal('');
              setFileId(null);
              setFileName(null);
              setMime(null);
              const patch =
                game === 'pubgm'
                  ? { pubgmLogoFileId: null, pubgmLogoUrl: null }
                  : game === 'ml'
                    ? { mlLogoFileId: null, mlLogoUrl: null }
                    : { ffLogoFileId: null, ffLogoUrl: null };
              void persistSettingsPayload(patch, `Logo ${GAME_META[game].shortName} direset ke emblem bawaan.`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        )}
      </div>

      <FileUploader
        label={`Unggah Logo ${GAME_META[game].shortName} (.jpg / .jpeg / .png)`}
        category="brand_logo"
        folderType="game_logo"
        game={game}
        seasonId={seasonId}
        imageOnly
        allowPng
        currentFileId={fileId}
        currentFileName={fileName ?? (fileId ? `logo-${game}.png` : null)}
        currentMimeType={mime ?? 'image/png'}
        onUploaded={(meta) => {
          setFileId(meta.fileId);
          setFileName(meta.fileName);
          setMime(meta.mimeType);
          setUrlVal('');
          const patch =
            game === 'pubgm'
              ? { pubgmLogoFileId: meta.fileId, pubgmLogoUrl: null }
              : game === 'ml'
                ? { mlLogoFileId: meta.fileId, mlLogoUrl: null }
                : { ffLogoFileId: meta.fileId, ffLogoUrl: null };
          void persistSettingsPayload(patch, `Logo ${GAME_META[game].shortName} berhasil diperbarui!`);
        }}
        onClear={() => {
          setFileId(null);
          setFileName(null);
          setMime(null);
          const patch =
            game === 'pubgm'
              ? { pubgmLogoFileId: null, pubgmLogoUrl: null }
              : game === 'ml'
                ? { mlLogoFileId: null, mlLogoUrl: null }
                : { ffLogoFileId: null, ffLogoUrl: null };
          void persistSettingsPayload(patch, `Logo ${GAME_META[game].shortName} dihapus.`);
        }}
      />

      <input
        type="url"
        value={urlVal}
        onChange={(e) => {
          setUrlVal(e.target.value);
          if (e.target.value.trim()) {
            setFileId(null);
            setFileName(null);
          }
        }}
        placeholder={`Atau tempel URL logo resmi ${GAME_META[game].shortName}...`}
        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
      />
    </div>
  );

  return (
    <div className="space-y-6">
      {/* GOOGLE DRIVE OAUTH STATUS */}
      <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                driveAuth.connected
                  ? 'bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[#008C5B] dark:text-[#4ADE80]'
                  : 'bg-[#8652F0]/12 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD]'
              }`}
            >
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#8652F0] dark:text-[#20D8CF]">
                Penyimpanan Berkas Google Drive (PDF / JPEG / PNG)
              </p>
              <h2 className="text-base font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9]">
                {driveAuth.connected
                  ? `Google Drive Aktif (${driveAuth.userEmail ?? 'Terhubung'})`
                  : driveAuth.needsReconnect
                    ? `Otorisasi Ulang Google Drive (${driveAuth.userEmail ?? 'Sesi Berakhir'})`
                    : 'Hubungkan Google Drive'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {driveAuth.connected ? (
              <>
                {driveAuth.folderUrl && (
                  <a
                    href={driveAuth.folderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Buka Folder Drive
                  </a>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void signOutGoogleDrive().then(() =>
                      toast.info('Koneksi Drive Diputuskan'),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Putuskan Drive
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={driveAuth.loading}
                onClick={async () => {
                  try {
                    await signInWithGoogleDrive();
                    toast.success(
                      'Google Drive Terhubung',
                      'Berkas unggahan otomatis tersimpan rapi ke subfolder Esport Peninjauan.',
                    );
                  } catch (err) {
                    toast.error(
                      'Koneksi Drive Gagal',
                      err instanceof Error ? err.message : 'Gagal menghubungkan Google Drive.',
                    );
                  }
                }}
                className="gsi-material-button shrink-0 disabled:opacity-60"
              >
                <span className="gsi-material-button-content-wrapper">
                  <span className="gsi-material-button-icon" aria-hidden="true">
                    <svg viewBox="0 0 48 48" className="w-4 h-4">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </span>
                  <span className="gsi-material-button-contents">
                    {driveAuth.loading
                      ? 'Menghubungkan...'
                      : driveAuth.needsReconnect
                        ? 'Otorisasi Ulang Google Drive'
                        : 'Sign in with Google — Hubungkan Drive'}
                  </span>
                </span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
          Seluruh berkas <span className="font-semibold">PDF, JPEG, dan PNG</span> tersusun otomatis ke folder terpisah di dalam <span className="font-semibold">Esport Peninjauan</span> (<span className="font-semibold">File SK, Logo Web, Logo Game, Logo Team, Foto Profil, Foto User, Foto Peserta, Berkas Tim,</span> dan <span className="font-semibold">Pengumuman &amp; Poster</span>) bila Drive aktif (<span className="font-mono-tabular">gdrive_*</span>). Jika belum ditautkan, file sementara disimpan di Cloud Web (<span className="font-mono-tabular">doc_*</span>).
        </p>

        {/* Audit Lokasi Penyimpanan Foto Profil & Logo Web + Daftar File Asli di Google Drive */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B]">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Status Penyimpanan Foto &amp; Logo Saat Ini
              </p>
              <span className="text-[11px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
                {assetLocationChecks.filter((a) => isGoogleDriveFileId(a.fileId)).length} di Drive
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {assetLocationChecks.map((item) => {
                const inDrive = isGoogleDriveFileId(item.fileId);
                const inCloud = Boolean(item.fileId) && !inDrive;
                return (
                  <div
                    key={item.label}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate">
                      {item.label}
                    </span>
                    <span
                      className={`font-bold shrink-0 ${
                        inDrive
                          ? 'text-[#008C5B] dark:text-[#4ADE80]'
                          : inCloud
                            ? 'text-amber-600 dark:text-amber-300'
                            : 'text-[#94A3B8]'
                      }`}
                    >
                      {inDrive ? 'Google Drive' : inCloud ? 'Cloud Web' : 'Kosong'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 lg:border-l lg:border-[#E6EAF2] lg:dark:border-[#1F273B] lg:pl-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Isi Folder Google Drive (&quot;Esport Peninjauan&quot;)
              </p>
              {driveAuth.connected && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={organizingDrive}
                    onClick={() => void handleOrganizeDriveFolders()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-semibold text-[#008C5B] dark:text-[#4ADE80] cursor-pointer disabled:opacity-60"
                  >
                    <FolderTree className={`w-3 h-3 ${organizingDrive ? 'animate-pulse' : ''}`} />
                    Rapikan Folder
                  </button>
                  <button
                    type="button"
                    disabled={loadingDriveFiles}
                    onClick={() => void refreshDriveFiles()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-semibold text-[#8652F0] dark:text-[#C4B5FD] cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingDriveFiles ? 'animate-spin' : ''}`} />
                    Cek Drive
                  </button>
                </div>
              )}
            </div>

            {!driveAuth.connected ? (
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                Hubungkan Google Drive agar seluruh berkas tersusun otomatis ke folder File SK, Logo Web, Logo Game, Logo Team, Foto Profil, Foto User, Foto Peserta, Berkas Tim, dan Pengumuman &amp; Poster.
              </p>
            ) : driveFiles.length === 0 ? (
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                {loadingDriveFiles
                  ? 'Memeriksa isi folder Esport Peninjauan...'
                  : 'Folder Esport Peninjauan masih kosong. Unggah berkas baru atau pindahkan berkas dari penyimpanan sementara.'}
              </p>
            ) : (
              <div className="max-h-[140px] overflow-y-auto space-y-1.5 pr-1">
                {driveFiles.map((f) => (
                  <a
                    key={f.id}
                    href={f.webViewLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] hover:border-[#00B878] text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate">
                        {f.name}
                      </p>
                      {f.folderPath && (
                        <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {f.folderPath}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 font-bold text-[#008C5B] dark:text-[#4ADE80] shrink-0">
                      {(f.sizeBytes / 1024).toFixed(0)} KB
                      <ExternalLink className="w-3 h-3" />
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        {driveAuth.connected && pendingCloudItemsCount > 0 && (
          <div className="p-4 rounded-2xl bg-[#8652F0]/10 dark:bg-[#8652F0]/15 border border-[#8652F0]/30 dark:border-[#8652F0]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[#5B21B6] dark:text-[#DDD6FE]">
                Ditemukan {pendingCloudItemsCount} foto/logo yang masih tersimpan di Cloud Web (bukan Google Drive)
              </p>
              <p className="text-[11px] text-[#6D28D9] dark:text-[#C4B5FD]">
                Klik tombol di samping untuk memindahkan foto profil / logo tersebut ke folder Esport Peninjauan di Google Drive Anda.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingDrive}
              onClick={() => void handleMigrateCloudAssetsToDrive()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full ep-btn-gradient text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60 shadow-sm"
            >
              {syncingDrive ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {syncingDrive ? 'Memindahkan...' : 'Pindahkan ke Drive'}
            </button>
          </div>
        )}

        {/* 2-Column Drive Token & Firebase Authorized Domains Guide */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-xs">
          <div className="space-y-1.5">
            <p className="font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Model Akun Drive: 1 Akun Panitia vs. 1 User 1 Akun
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              Demi keamanan OAuth, token Google Drive hanya disimpan di memori sesi browser masing-masing pengguna (tidak disimpan di database Supabase). Anda dapat memakai{' '}
              <strong className="text-[#12161F] dark:text-[#F1F5F9]">1 Akun Bersama Panitia</strong> atau tiap panitia menautkan akun Google masing-masing.
            </p>
          </div>

          <div className="space-y-2.5 lg:border-l lg:border-[#E6EAF2] lg:dark:border-[#1F273B] lg:pl-4">
            <p className="font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Jika Koneksi Google Drive Gagal (auth/unauthorized-domain atau Popup Diblokir)
            </p>
            <ol className="text-[11px] text-[#64748B] dark:text-[#94A3B8] space-y-1 leading-relaxed list-decimal pl-4">
              <li>
                Tambahkan domain aktif ini ke{' '}
                <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                  Firebase Console (gen-lang-client-0298937241) → Authentication → Settings → Authorized domains
                </strong>.
              </li>
              <li>
                Jika membuka dari frame pratinjau, buka di tab baru dan izinkan popup browser.
              </li>
              <li>
                Pastikan email Google terdaftar sebagai Test User bila OAuth Consent Screen berstatus Testing.
              </li>
            </ol>

            <div className="flex items-center gap-2 flex-wrap pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-mono-tabular text-[#12161F] dark:text-[#F1F5F9]">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Domain Aktif:</span>
                <strong>{activeHostname}</strong>
              </span>

              <button
                type="button"
                onClick={() => void copyText(activeHostname, 'domain')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#121826] hover:bg-[#8652F0]/10 dark:hover:bg-[#1F273B] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-bold text-[#8652F0] dark:text-[#C4B5FD] cursor-pointer"
              >
                {copiedDomain ? (
                  <Check className="w-3 h-3 text-[#00B878]" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedDomain ? 'Domain Tersalin' : 'Salin Domain'}
              </button>

              <a
                href="https://console.firebase.google.com/project/gen-lang-client-0298937241/authentication/settings"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#121826] hover:bg-[#8652F0]/10 dark:hover:bg-[#1F273B] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-bold text-[#8652F0] dark:text-[#C4B5FD]"
              >
                <ExternalLink className="w-3 h-3" />
                Buka Authorized Domains Firebase
              </a>
            </div>
          </div>
        </div>

      </div>

      {/* PART A: BRANDING, LOGO WEB/FALCON & LOGO GAME ORIGINAL */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#8652F0]/12 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Identitas Web &amp; Logo
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Atur nama situs, logo utama, ikon peramban, dan logo cabang gim.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full ep-btn-gradient text-white text-xs font-bold disabled:opacity-60 cursor-pointer shrink-0 shadow-sm"
          >
            {savingSettings ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{savingSettings ? 'Menyimpan...' : 'Simpan Logo'}</span>
          </button>
        </div>

        {/* Web Name + Logo Web + Logo Favicon / Falcon */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <WebBrandLogo
                  size="xl"
                  overrideUrl={webLogoFileId ? null : webLogoUrl.trim() || null}
                  overrideFileId={webLogoFileId}
                />
                <div>
                  <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Logo Web Utama
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    Tampil di navbar atas, login &amp; poster
                  </p>
                </div>
              </div>

              {(webLogoFileId || webLogoUrl.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setWebLogoUrl('');
                    setWebLogoFileId(null);
                    setWebLogoFileName(null);
                    setWebLogoMime(null);
                    void persistSettingsPayload(
                      { webLogoFileId: null, webLogoUrl: null },
                      'Logo Web utama berhasil direset.',
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  title="Reset logo web"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                Nama Platform / Web
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-sm font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
              />
            </div>

            <FileUploader
              label="Unggah Logo Web Utama (.jpg / .jpeg / .png)"
              category="brand_logo"
              folderType="web_logo"
              game="all"
              seasonId={seasonId}
              imageOnly
              allowPng
              currentFileId={webLogoFileId}
              currentFileName={webLogoFileName ?? (webLogoFileId ? 'logo-web.png' : null)}
              currentMimeType={webLogoMime ?? 'image/png'}
              onUploaded={(meta) => {
                setWebLogoFileId(meta.fileId);
                setWebLogoFileName(meta.fileName);
                setWebLogoMime(meta.mimeType);
                setWebLogoUrl('');
                void persistSettingsPayload(
                  { webLogoFileId: meta.fileId, webLogoUrl: null },
                  'Logo Web Utama berhasil disimpan & diperbarui!',
                );
              }}
              onClear={() => {
                setWebLogoFileId(null);
                setWebLogoFileName(null);
                setWebLogoMime(null);
                void persistSettingsPayload(
                  { webLogoFileId: null, webLogoUrl: null },
                  'Logo Web Utama berhasil dihapus.',
                );
              }}
            />

            <input
              type="url"
              value={webLogoUrl}
              onChange={(e) => {
                setWebLogoUrl(e.target.value);
                if (e.target.value.trim()) {
                  setWebLogoFileId(null);
                  setWebLogoFileName(null);
                }
              }}
              placeholder="Atau tempel URL gambar Logo Web (lalu klik Simpan)..."
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
            />
          </div>

          {/* Logo Falcon / Favicon Tab Browser */}
          <div className="p-5 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <WebBrandLogo
                  size="xl"
                  overrideUrl={
                    faviconFileId
                      ? null
                      : faviconUrl.trim() || (webLogoFileId ? null : webLogoUrl.trim() || null)
                  }
                  overrideFileId={faviconFileId ?? webLogoFileId}
                />
                <div>
                  <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9]">
                    Logo Falcon / Favicon Tab Browser
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {faviconFileId || faviconUrl.trim()
                      ? 'Menggunakan Logo Falcon/Favicon Kustom'
                      : 'Kosong = Mengikuti Logo Web / Inisial'}
                  </p>
                </div>
              </div>

              {(faviconFileId || faviconUrl.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setFaviconUrl('');
                    setFaviconFileId(null);
                    setFaviconFileName(null);
                    setFaviconMime(null);
                    void persistSettingsPayload(
                      { faviconFileId: null, faviconUrl: null },
                      'Logo Falcon / Favicon berhasil direset.',
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  title="Reset logo favicon / falcon"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            <FileUploader
              label="Unggah Logo Falcon / Favicon (.png / .jpg / .jpeg)"
              category="brand_logo"
              folderType="web_logo"
              game="all"
              seasonId={seasonId}
              imageOnly
              allowPng
              currentFileId={faviconFileId}
              currentFileName={faviconFileName ?? (faviconFileId ? 'favicon-falcon.png' : null)}
              currentMimeType={faviconMime ?? 'image/png'}
              onUploaded={(meta) => {
                setFaviconFileId(meta.fileId);
                setFaviconFileName(meta.fileName);
                setFaviconMime(meta.mimeType);
                setFaviconUrl('');
                void persistSettingsPayload(
                  { faviconFileId: meta.fileId, faviconUrl: null },
                  'Logo Falcon / Favicon berhasil disimpan & diterapkan di tab browser!',
                );
              }}
              onClear={() => {
                setFaviconFileId(null);
                setFaviconFileName(null);
                setFaviconMime(null);
                void persistSettingsPayload(
                  { faviconFileId: null, faviconUrl: null },
                  'Logo Falcon / Favicon berhasil dihapus.',
                );
              }}
            />

            <input
              type="url"
              value={faviconUrl}
              onChange={(e) => {
                setFaviconUrl(e.target.value);
                if (e.target.value.trim()) {
                  setFaviconFileId(null);
                  setFaviconFileName(null);
                }
              }}
              placeholder="Atau tempel URL gambar Logo Falcon / Favicon..."
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121826] border border-[#E6EAF2] dark:border-[#1F273B] text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none focus:border-[#8652F0]"
            />
          </div>

          {/* Logo PUBGM */}
          {renderGameLogoConfig(
            'pubgm',
            pubgmLogoUrl,
            setPubgmLogoUrl,
            pubgmLogoFileId,
            setPubgmLogoFileId,
            pubgmLogoFileName,
            setPubgmLogoFileName,
            pubgmLogoMime,
            setPubgmLogoMime,
          )}

          {/* Logo Mobile Legends */}
          {renderGameLogoConfig(
            'ml',
            mlLogoUrl,
            setMlLogoUrl,
            mlLogoFileId,
            setMlLogoFileId,
            mlLogoFileName,
            setMlLogoFileName,
            mlLogoMime,
            setMlLogoMime,
          )}

          {/* Logo Free Fire */}
          {renderGameLogoConfig(
            'ff',
            ffLogoUrl,
            setFfLogoUrl,
            ffLogoFileId,
            setFfLogoFileId,
            ffLogoFileName,
            setFfLogoFileName,
            ffLogoMime,
            setFfLogoMime,
          )}
        </div>
      </form>

      {/* PART B: PENGATURAN DATABASE SUPABASE */}
      <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isSupabaseActive
                  ? 'bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[#008C5B] dark:text-[#4ADE80]'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              <Database className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#8652F0] dark:text-[#20D8CF]">
                Basis Data &amp; Sinkronisasi Perangkat
              </p>
              <h2 className="text-lg font-display font-extrabold text-[#12161F] dark:text-[#F1F5F9]">
                {isSupabaseActive
                  ? 'Basis Data Supabase Aktif'
                  : 'Mode Memori Sementara'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => void handleExportBackup()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#1B2336] hover:bg-[#F4F5FA] dark:hover:bg-[#1F273B] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              Ekspor Data (.json)
            </button>

            <button
              type="button"
              disabled={backupBusy}
              onClick={() => importInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#1B2336] hover:bg-[#F4F5FA] dark:hover:bg-[#1F273B] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              Impor Data (.json)
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleImportBackup(e.target.files?.[0])}
            />

            <span
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border ${
                isSupabaseActive
                  ? 'bg-[#00B878]/12 dark:bg-[#00B878]/18 text-[#008C5B] dark:text-[#4ADE80] border-[#00B878]/30'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
              }`}
            >
              {isSupabaseActive ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              {isSupabaseActive ? 'Terhubung ke Supabase' : 'Belum Terhubung'}
            </span>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="p-4 rounded-2xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Ringkasan Data ({isSupabaseActive ? 'Supabase' : 'Memori Lokal'})
            </p>
            <p className="text-xs font-mono-tabular font-bold text-[#12161F] dark:text-[#F1F5F9]">
              {dbSummary
                ? `${dbSummary.counts.seasons} Season · ${dbSummary.counts.teams} Tim · ${dbSummary.counts.players} Pemain · ${dbSummary.counts.matchResults} Match BR · ${dbSummary.counts.mlBrackets} Bracket ML · ${dbSummary.counts.posts} Pengumuman · ${dbSummary.counts.committeeAccounts} Akun Panitia`
                : 'Memuat ringkasan data...'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void refetchSummary()}
            disabled={loadingSummary}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#121826] hover:bg-[#8652F0]/10 dark:hover:bg-[#1F273B] border border-[#E6EAF2] dark:border-[#1F273B] text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
            Cek Isi Cloud
          </button>
        </div>

        <div
          className={`p-3.5 rounded-2xl border text-xs font-medium flex items-center gap-2 ${
            isSupabaseActive
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
          }`}
        >
          {isSupabaseActive ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Sinkronisasi aktif: seluruh perangkat langsung membaca dan menyimpan data turnamen ke Supabase.
              </span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                Hosting memakai memori sementara. Tambahkan <span className="font-mono-tabular font-bold">SUPABASE_URL</span> dan <span className="font-mono-tabular font-bold">SUPABASE_SERVICE_ROLE_KEY</span> di Vercel lalu Deploy Ulang.
              </span>
            </>
          )}
        </div>
      </div>

      {/* 2-COLUMN LOWER CARDS: KREDENSIAL & PANDUAN 3 MENIT */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Kredensial Koneksi API & Status Environment */}
        <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4">
          <div>
            <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Konfigurasi Server &amp; API
            </h3>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Status variabel server yang terpasang aman.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B]">
              <span className="font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                SUPABASE_URL / VITE_SUPABASE_URL
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  dbSummary?.envStatus.hasSupabaseUrl ||
                  dbSummary?.envStatus.hasViteSupabaseUrl
                    ? 'bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008C5B] dark:text-[#4ADE80]'
                    : 'bg-red-50 dark:bg-red-500/20 text-red-700 dark:text-red-300'
                }`}
              >
                {dbSummary?.envStatus.hasSupabaseUrl ||
                dbSummary?.envStatus.hasViteSupabaseUrl
                  ? 'Terpasang'
                  : 'Belum Ada'}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B]">
              <span className="font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                SUPABASE_SERVICE_ROLE_KEY
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  dbSummary?.envStatus.hasServiceRoleKey
                    ? 'bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008C5B] dark:text-[#4ADE80]'
                    : 'bg-red-50 dark:bg-red-500/20 text-red-700 dark:text-red-300'
                }`}
              >
                {dbSummary?.envStatus.hasServiceRoleKey ? 'Terpasang' : 'Wajib Diisi'}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B]">
              <span className="font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                VITE_SUPABASE_ANON_KEY (Realtime)
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  dbSummary?.envStatus.hasViteAnonKey
                    ? 'bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008C5B] dark:text-[#4ADE80]'
                    : 'bg-amber-50 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                }`}
              >
                {dbSummary?.envStatus.hasViteAnonKey ? 'Terpasang' : 'Opsional'}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B]">
              <span className="font-mono-tabular font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                ADMIN_USERNAME & ADMIN_PASSWORD
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  dbSummary?.envStatus.hasAdminPasswordEnv
                    ? 'bg-[#00B878]/15 dark:bg-[#00B878]/20 text-[#008C5B] dark:text-[#4ADE80]'
                    : 'bg-[#8652F0]/12 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD]'
                }`}
              >
                {dbSummary?.envStatus.hasAdminPasswordEnv
                  ? 'Aktif (Env)'
                  : 'Via DB / Bootstrap'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void handleTestSupabase()}
              disabled={testingDb}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer disabled:opacity-60 shadow-sm"
            >
              {testingDb ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Database className="w-3.5 h-3.5" />
              )}
              Uji Koneksi
            </button>

            <button
              type="button"
              onClick={() => void copyText(VERCEL_ENV_TEMPLATE, 'env')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#1F273B] text-[#12161F] dark:text-[#F1F5F9] text-xs font-bold cursor-pointer"
            >
              {copiedEnv ? (
                <Check className="w-3.5 h-3.5 text-[#00B878]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedEnv ? 'Template .env Tersalin' : 'Salin Template .env Vercel'}
            </button>
          </div>

          {dbTestResult && (
            <div
              className={`p-4 rounded-2xl border space-y-3 text-xs ${
                dbTestResult.connected
                  ? 'bg-[#00B878]/10 dark:bg-[#00B878]/15 border-[#00B878]/30 text-[#065F46] dark:text-[#A7F3D0]'
                  : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
              }`}
            >
              <p className="font-bold">{dbTestResult.message}</p>

              {dbTestResult.diagnosticHint && (
                <div className="p-3 rounded-xl bg-white/90 dark:bg-[#121826] border border-amber-200 dark:border-amber-500/30 text-[#12161F] dark:text-[#F1F5F9] leading-relaxed space-y-2">
                  <p className="font-semibold">{dbTestResult.diagnosticHint}</p>
                  {!dbTestResult.connected && (
                    <button
                      type="button"
                      onClick={() => void copyText(SUPABASE_SCHEMA_SQL, 'sql')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full ep-btn-gradient text-white text-[11px] font-bold cursor-pointer"
                    >
                      {copiedSql ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedSql ? 'Kode SQL Tersalin!' : 'Salin Skema SQL Anti-Error'}
                    </button>
                  )}
                </div>
              )}

              {dbTestResult.sampleError && (
                <p className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 font-mono-tabular text-[11px] text-red-800 dark:text-red-300 break-words">
                  Detail Error Supabase: {dbTestResult.sampleError}
                </p>
              )}

              {dbTestResult.tables.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {dbTestResult.tables.map((t) => (
                    <span
                      key={t.name}
                      title={t.error ?? 'Tabel siap'}
                      className={`px-2 py-1 rounded-lg font-mono-tabular text-[11px] font-semibold ${
                        t.ok
                          ? 'bg-white/80 dark:bg-[#121826] text-[#008C5B] dark:text-[#4ADE80]'
                          : 'bg-red-100 dark:bg-red-500/20 text-red-800 dark:text-red-300'
                      }`}
                    >
                      {t.ok ? 'OK' : 'ERR'} · {t.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="p-3.5 rounded-2xl bg-[#8652F0]/10 dark:bg-[#8652F0]/15 border border-[#8652F0]/25 dark:border-[#8652F0]/40 text-[11px] text-[#5B21B6] dark:text-[#DDD6FE] leading-relaxed space-y-1.5">
            <p className="font-bold">Penting untuk Vercel / Hosting:</p>
            <p>
              Tambahkan variabel berikut di <strong>Vercel → Settings → Environment Variables</strong>, lalu klik <strong>Redeploy</strong>:
            </p>
            <pre className="p-2.5 rounded-xl bg-white/85 dark:bg-[#0B0F1A] text-[10px] font-mono-tabular overflow-x-auto text-[#12161F] dark:text-[#E2E8F0]">
              {VERCEL_ENV_TEMPLATE}
            </pre>
          </div>
        </div>

        {/* Right: Panduan Setup 3 Menit & Kode SQL Anti Error */}
        <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                Panduan Setup Supabase
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Langkah singkat menghubungkan basis data Supabase.
              </p>
            </div>

            <ol className="space-y-3 text-xs text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
              <li>
                <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                  1. Buat Project Gratis
                </strong>
                <br />
                Daftar atau login di supabase.com, klik <strong>New Project</strong> (contoh nama: <span className="font-mono-tabular">esport-peninjauan</span>).
              </li>
              <li>
                <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                  2. Jalankan Skema SQL Anti-Error
                </strong>
                <br />
                Buka menu <strong>SQL Editor → New Query</strong> di Supabase, klik tombol <strong>Salin Kode Skema SQL</strong> di bawah, tempel, lalu klik <strong>Run</strong>.
              </li>
              <li>
                <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                  3. Salin Kunci API Project Settings
                </strong>
                <br />
                Masuk ke <strong>Project Settings → API</strong>, salin <strong>Project URL</strong>, <strong>service_role key</strong>, dan <strong>anon public key</strong> ke Vercel Environment Variables.
              </li>
              <li>
                <strong className="text-[#12161F] dark:text-[#F1F5F9]">
                  4. Redeploy & Uji Koneksi
                </strong>
                <br />
                Setelah Redeploy di Vercel, klik <strong>Uji Koneksi Supabase</strong> di panel sebelah kiri hingga seluruh 11 tabel berstatus OK.
              </li>
            </ol>
          </div>

          <div className="space-y-2.5 pt-2">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => void copyText(SUPABASE_SCHEMA_SQL, 'sql')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full ep-btn-gradient text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                {copiedSql ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedSql ? 'Kode SQL Tersalin!' : 'Salin Kode Skema SQL'}
              </button>

              <button
                type="button"
                onClick={() => setShowSqlModal((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] hover:bg-[#E6EAF2] dark:hover:bg-[#1F273B] text-[#12161F] dark:text-[#F1F5F9] text-xs font-bold cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5" />
                {showSqlModal ? 'Tutup SQL' : 'Lihat Skema SQL'}
              </button>

              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#FEF3C7] dark:bg-amber-500/20 hover:bg-[#FDE68A] dark:hover:bg-amber-500/30 text-[#92400E] dark:text-amber-300 text-xs font-bold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka Supabase
              </a>
            </div>

            {showSqlModal && (
              <pre className="max-h-72 overflow-auto p-3.5 rounded-2xl bg-[#121826] dark:bg-[#0B0F1A] border border-transparent dark:border-[#1F273B] text-[#E2E8F0] text-[11px] font-mono-tabular leading-relaxed">
                {SUPABASE_SCHEMA_SQL}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

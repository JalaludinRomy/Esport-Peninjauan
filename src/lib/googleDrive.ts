import { useEffect, useState } from 'react';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { DriveFileMetadata } from '../types/database.ts';

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const ALLOWED_DRIVE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export type AllowedDriveMimeType = (typeof ALLOWED_DRIVE_MIME_TYPES)[number];

export const MAX_DRIVE_FILE_BYTES = 1 * 1024 * 1024; // 1 MB

export interface GoogleDriveAuthState {
  configured: boolean;
  connected: boolean;
  needsReconnect: boolean;
  loading: boolean;
  userEmail: string | null;
  userName: string | null;
  userPhotoUrl: string | null;
  folderId: string | null;
  folderUrl: string | null;
  error: string | null;
}

// Keep Google OAuth access token strictly in JS module memory (never localStorage/sessionStorage)
let memoryAccessToken: string | null = null;
let memoryTokenExpiresAt = 0;
let cachedDriveFolderId: string | null = null;
let firebaseAppInstance: FirebaseApp | null = null;
let firebaseAuthInstance: Auth | null = null;
let currentFirebaseUser: User | null = null;
let lastAuthError: string | null = null;
let authConnecting = false;
let authListenerInitialized = false;

const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function getFirebaseConfigSafe() {
  const hasApiKey = Boolean(firebaseConfig?.apiKey && firebaseConfig?.authDomain);
  return { hasApiKey, config: firebaseConfig };
}

function ensureFirebaseAuth(): Auth | null {
  const { hasApiKey, config } = getFirebaseConfigSafe();
  if (!hasApiKey) return null;

  if (!firebaseAppInstance) {
    firebaseAppInstance =
      getApps().length > 0 ? getApps()[0] : initializeApp(config);
  }
  if (!firebaseAuthInstance) {
    firebaseAuthInstance = getAuth(firebaseAppInstance);
  }
  if (!authListenerInitialized) {
    authListenerInitialized = true;
    onAuthStateChanged(firebaseAuthInstance, (user) => {
      currentFirebaseUser = user;
      if (!user) {
        memoryAccessToken = null;
        memoryTokenExpiresAt = 0;
        cachedDriveFolderId = null;
      }
      notifyListeners();
    });
  }
  return firebaseAuthInstance;
}

export function getGoogleDriveFolderUrl(folderId?: string | null): string {
  const target = folderId ?? cachedDriveFolderId;
  return target
    ? `https://drive.google.com/drive/folders/${encodeURIComponent(target)}`
    : 'https://drive.google.com/drive/my-drive';
}

export function getGoogleDriveAuthState(): GoogleDriveAuthState {
  const { hasApiKey } = getFirebaseConfigSafe();
  if (typeof window !== 'undefined' && hasApiKey) {
    ensureFirebaseAuth();
  }
  const tokenValid =
    Boolean(memoryAccessToken) && Date.now() < memoryTokenExpiresAt;
  const connected = Boolean(currentFirebaseUser && tokenValid);
  return {
    configured: hasApiKey,
    connected,
    needsReconnect: Boolean(currentFirebaseUser && !tokenValid),
    loading: authConnecting,
    userEmail: currentFirebaseUser?.email ?? null,
    userName: currentFirebaseUser?.displayName ?? null,
    userPhotoUrl: currentFirebaseUser?.photoURL ?? null,
    folderId: connected ? cachedDriveFolderId : null,
    folderUrl: connected ? getGoogleDriveFolderUrl(cachedDriveFolderId) : null,
    error: lastAuthError,
  };
}

export function subscribeGoogleDriveAuth(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useGoogleDriveAuth(): GoogleDriveAuthState {
  const [state, setState] = useState<GoogleDriveAuthState>(() =>
    getGoogleDriveAuthState(),
  );

  useEffect(() => {
    setState(getGoogleDriveAuthState());
    return subscribeGoogleDriveAuth(() => {
      setState(getGoogleDriveAuthState());
    });
  }, []);

  return state;
}

export function hasActiveGoogleDriveToken(): boolean {
  return Boolean(memoryAccessToken) && Date.now() < memoryTokenExpiresAt;
}

async function verifyDriveScopeGranted(accessToken: string): Promise<boolean> {
  let hasScope = false;
  try {
    const infoRes = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    );
    if (infoRes.ok) {
      const info = (await infoRes.json()) as { scope?: string };
      const scopes = String(info.scope ?? '').split(/\s+/);
      hasScope = scopes.includes('https://www.googleapis.com/auth/drive.file');
      if (!hasScope) return false;
    }
  } catch {
    // Continue to live Drive API probe
  }

  const probeRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id)',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!probeRes.ok) {
    let detail = '';
    try {
      const errJson = (await probeRes.json()) as { error?: { message?: string } };
      detail = errJson?.error?.message ?? '';
    } catch {
      detail = '';
    }
    throw new Error(
      detail
        ? `Akses Google Drive API ditolak (${probeRes.status}): ${detail}`
        : `Akses Google Drive API gagal (HTTP ${probeRes.status}). Pastikan Google Drive API aktif & izin Drive dicentang.`,
    );
  }
  return true;
}

export async function signInWithGoogleDrive(): Promise<GoogleDriveAuthState> {
  const auth = ensureFirebaseAuth();
  if (!auth) {
    lastAuthError =
      'Konfigurasi OAuth Google Drive belum tersedia pada firebase-applet-config.json.';
    notifyListeners();
    throw new Error(lastAuthError);
  }

  authConnecting = true;
  lastAuthError = null;
  notifyListeners();

  try {
    const provider = new GoogleAuthProvider();
    for (const scope of GOOGLE_DRIVE_SCOPES) {
      provider.addScope(scope);
    }
    provider.setCustomParameters({
      prompt: 'consent',
      include_granted_scopes: 'true',
    });

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken ?? null;

    if (!token) {
      throw new Error(
        'Izin akses Google Drive tidak diberikan. Pastikan Anda mencentang akses Google Drive saat login.',
      );
    }

    const scopeOk = await verifyDriveScopeGranted(token);
    if (!scopeOk) {
      throw new Error(
        'Izin Google Drive belum dicentang pada layar persetujuan Google. Silakan hubungkan ulang dan centang izin akses file Google Drive.',
      );
    }

    currentFirebaseUser = result.user;
    memoryAccessToken = token;
    memoryTokenExpiresAt = Date.now() + 50 * 60 * 1000;
    cachedDriveFolderId = null;
    await ensureGoogleDriveFolderTree(token, true);
    lastAuthError = null;
    notifyListeners();
    return getGoogleDriveAuthState();
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';

    if (code === 'auth/unauthorized-domain') {
      lastAuthError = `Domain "${window.location.hostname}" belum terdaftar di Firebase Authorized Domains. Buka Firebase Console (gen-lang-client-0298937241) → Authentication → Settings → Authorized domains lalu tambahkan "${window.location.hostname}".`;
    } else if (code === 'auth/popup-blocked') {
      lastAuthError =
        'Popup login Google diblokir browser. Izinkan popup untuk situs ini lalu coba kembali.';
    } else if (code === 'auth/popup-closed-by-user') {
      lastAuthError = 'Login Google Drive dibatalkan.';
    } else {
      lastAuthError =
        err instanceof Error
          ? err.message
          : 'Gagal menghubungkan akun Google Drive.';
    }
    notifyListeners();
    throw new Error(lastAuthError);
  } finally {
    authConnecting = false;
    notifyListeners();
  }
}

export async function signOutGoogleDrive(): Promise<void> {
  memoryAccessToken = null;
  memoryTokenExpiresAt = 0;
  cachedDriveFolderId = null;
  currentFirebaseUser = null;
  lastAuthError = null;
  const auth = ensureFirebaseAuth();
  if (auth) {
    try {
      await signOut(auth);
    } catch {
      // Ignore signOut errors
    }
  }
  notifyListeners();
}

export function validateGoogleDriveFile(
  file: File,
  options?: { imageOnly?: boolean },
): {
  valid: boolean;
  mimeType?: AllowedDriveMimeType;
  error?: string;
} {
  const lower = file.name.toLowerCase();
  const isJpg =
    file.type === 'image/jpeg' ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg');
  const isPng = file.type === 'image/png' || lower.endsWith('.png');
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');

  if (options?.imageOnly) {
    if (!isJpg && !isPng) {
      return {
        valid: false,
        error: 'Hanya menerima gambar format .jpg, .jpeg, atau .png.',
      };
    }
  } else if (!isJpg && !isPng && !isPdf) {
    return {
      valid: false,
      error:
        'Format file tidak didukung. Hanya menerima file .pdf, .jpg/.jpeg, atau .png.',
    };
  }

  if (file.size <= 0 || file.size > MAX_DRIVE_FILE_BYTES) {
    return {
      valid: false,
      error: 'Ukuran file/foto maksimal 1 MB.',
    };
  }

  const mimeType: AllowedDriveMimeType = isPdf
    ? 'application/pdf'
    : isPng
      ? 'image/png'
      : 'image/jpeg';

  return { valid: true, mimeType };
}

/**
 * Verifies binary magic bytes so renamed non-PDF/non-image files cannot bypass MIME/extension checks.
 */
export async function validateDriveFileMagicBytes(
  file: File,
  expectedMime: AllowedDriveMimeType,
): Promise<{ valid: boolean; error?: string }> {
  try {
    const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    if (expectedMime === 'application/pdf') {
      // %PDF-
      const isPdfSig =
        header.length >= 5 &&
        header[0] === 0x25 &&
        header[1] === 0x50 &&
        header[2] === 0x44 &&
        header[3] === 0x46 &&
        header[4] === 0x2d;
      return isPdfSig
        ? { valid: true }
        : { valid: false, error: 'Isi berkas bukan dokumen PDF yang valid.' };
    }
    if (expectedMime === 'image/png') {
      // 89 50 4E 47 0D 0A 1A 0A
      const isPngSig =
        header.length >= 8 &&
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47 &&
        header[4] === 0x0d &&
        header[5] === 0x0a &&
        header[6] === 0x1a &&
        header[7] === 0x0a;
      return isPngSig
        ? { valid: true }
        : { valid: false, error: 'Isi berkas bukan gambar PNG yang valid.' };
    }
    // JPEG: FF D8 FF
    const isJpgSig =
      header.length >= 3 &&
      header[0] === 0xff &&
      header[1] === 0xd8 &&
      header[2] === 0xff;
    return isJpgSig
      ? { valid: true }
      : { valid: false, error: 'Isi berkas bukan gambar JPEG yang valid.' };
  } catch {
    return { valid: false, error: 'Gagal memverifikasi header berkas.' };
  }
}

export function isGoogleDriveFileId(fileId: string | null | undefined): boolean {
  return Boolean(fileId && fileId.startsWith('gdrive_'));
}

export function extractGoogleDriveId(fileId: string): string {
  return fileId.startsWith('gdrive_') ? fileId.slice('gdrive_'.length) : fileId;
}

export function getGoogleDriveWebViewUrl(fileIdOrDriveId: string): string {
  const driveId = extractGoogleDriveId(fileIdOrDriveId);
  return `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`;
}

export function getGoogleDriveEmbedUrl(fileIdOrDriveId: string): string {
  const driveId = extractGoogleDriveId(fileIdOrDriveId);
  return `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`;
}

export function getGoogleDriveThumbnailUrl(fileIdOrDriveId: string): string {
  const driveId = extractGoogleDriveId(fileIdOrDriveId);
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w1000`;
}

export function getGoogleDriveLegacyThumbnailUrl(fileIdOrDriveId: string): string {
  const driveId = extractGoogleDriveId(fileIdOrDriveId);
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1200`;
}

async function handleDriveApiResponse(res: Response): Promise<Response> {
  if (res.status === 401) {
    memoryAccessToken = null;
    memoryTokenExpiresAt = 0;
    cachedDriveFolderId = null;
    notifyListeners();
    throw new Error(
      'Sesi Google Drive kedaluwarsa (401). Silakan hubungkan Google Drive kembali di menu Pengaturan.',
    );
  }
  if (!res.ok) {
    let detail = '';
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      detail = json?.error?.message ?? '';
    } catch {
      detail = '';
    }
    throw new Error(
      detail || `Permintaan Google Drive gagal (HTTP ${res.status}).`,
    );
  }
  return res;
}

const DRIVE_ROOT_FOLDER_NAME = 'Esport Peninjauan';
const subfolderCache = new Map<string, string>();

export type DriveFolderType =
  | 'sk'
  | 'web_logo'
  | 'game_logo'
  | 'team_logo'
  | 'profile_photo'
  | 'user_photo'
  | 'player_photo'
  | 'team_doc'
  | 'post_image';

const FOLDER_TYPE_NAMES: Record<DriveFolderType, string> = {
  sk: '01 - File SK',
  web_logo: '02 - Logo Web',
  game_logo: '03 - Logo Game',
  team_logo: '04 - Logo Team',
  profile_photo: '05 - Foto Profil',
  user_photo: '06 - Foto User',
  player_photo: '07 - Foto Peserta',
  team_doc: '08 - Berkas Tim',
  post_image: '09 - Pengumuman & Poster',
};

const LEGACY_FOLDER_NAMES = new Set<string>([
  '01 - SK Kepanitiaan',
  '02 - Logo Web & Game',
  '03 - Foto Profil Akun',
  '04 - Berkas Tim',
  '05 - Foto Pemain',
  '06 - Pengumuman & Poster',
]);

const GAME_SUBFOLDER_NAMES: Record<string, string> = {
  pubgm: 'PUBG Mobile',
  ml: 'Mobile Legends',
  ff: 'Free Fire',
};

function resolveFolderType(options?: {
  folderType?: DriveFolderType;
  category?: string;
  game?: string;
  fileName?: string;
}): DriveFolderType {
  if (options?.folderType && options.folderType in FOLDER_TYPE_NAMES) {
    return options.folderType;
  }
  const cat = options?.category ?? 'team_doc';
  if (cat === 'brand_logo') {
    if (options?.game && options.game in GAME_SUBFOLDER_NAMES) {
      return 'game_logo';
    }
    return 'web_logo';
  }
  if (cat === 'user_avatar') {
    return 'profile_photo';
  }
  if (cat in FOLDER_TYPE_NAMES) {
    return cat as DriveFolderType;
  }
  const lower = (options?.fileName ?? '').toLowerCase();
  if (lower.includes('sk')) return 'sk';
  if (lower.includes('favicon') || lower.includes('logo-web')) return 'web_logo';
  return 'team_doc';
}

function resolveSubfolderSegments(options?: {
  folderType?: DriveFolderType;
  category?: string;
  game?: string;
  fileName?: string;
}): string[] {
  const folderKey = resolveFolderType(options);
  const primary = FOLDER_TYPE_NAMES[folderKey];
  const segments = [primary];

  if (
    (folderKey === 'team_logo' ||
      folderKey === 'player_photo' ||
      folderKey === 'team_doc') &&
    options?.game &&
    GAME_SUBFOLDER_NAMES[options.game]
  ) {
    segments.push(GAME_SUBFOLDER_NAMES[options.game]);
  }
  return segments;
}

async function resolveOrCreateChildFolder(
  accessToken: string,
  parentId: string,
  folderName: string,
  forceRefresh = false,
): Promise<string> {
  const cacheKey = `${parentId}::${folderName}`;
  if (!forceRefresh) {
    const cached = subfolderCache.get(cacheKey);
    if (cached) return cached;
  }

  const escapedName = folderName.replace(/'/g, "\\'");
  const query = encodeURIComponent(
    `'${parentId}' in parents and name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=1`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (searchRes.status === 401 || searchRes.status === 403) {
    await handleDriveApiResponse(searchRes);
  }
  if (searchRes.ok) {
    const data = (await searchRes.json()) as { files?: { id: string }[] };
    const foundId = data.files?.[0]?.id;
    if (foundId) {
      subfolderCache.set(cacheKey, foundId);
      return foundId;
    }
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId],
      }),
    },
  );
  await handleDriveApiResponse(createRes);
  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error(`Gagal membuat folder "${folderName}" di Google Drive.`);
  }
  subfolderCache.set(cacheKey, created.id);
  return created.id;
}

async function resolveTargetDriveFolderId(
  accessToken: string,
  forceRefresh = false,
): Promise<string | null> {
  const configuredFolderId = (import.meta.env.VITE_GOOGLE_DRIVE_FOLDER_ID ?? '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '');
  if (configuredFolderId) {
    cachedDriveFolderId = configuredFolderId;
    return configuredFolderId;
  }
  if (!forceRefresh && cachedDriveFolderId) return cachedDriveFolderId;

  const query = encodeURIComponent(
    `name = '${DRIVE_ROOT_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=1`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  );
  if (searchRes.status === 401 || searchRes.status === 403) {
    await handleDriveApiResponse(searchRes);
  }
  if (searchRes.ok) {
    const data = (await searchRes.json()) as { files?: { id: string }[] };
    const foundId = data.files?.[0]?.id;
    if (foundId) {
      cachedDriveFolderId = foundId;
      return foundId;
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: DRIVE_ROOT_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  await handleDriveApiResponse(createRes);
  const created = (await createRes.json()) as { id?: string };
  if (created.id) {
    cachedDriveFolderId = created.id;
    return created.id;
  }
  return null;
}

async function resolveCategorizedDriveFolderId(
  accessToken: string,
  options?: {
    folderType?: DriveFolderType;
    category?: string;
    game?: string;
    fileName?: string;
  },
  forceRefresh = false,
): Promise<string | null> {
  if (forceRefresh) {
    subfolderCache.clear();
  }
  const rootId = await resolveTargetDriveFolderId(accessToken, forceRefresh);
  if (!rootId) return null;

  const segments = resolveSubfolderSegments(options);
  let currentParentId = rootId;
  for (const segment of segments) {
    currentParentId = await resolveOrCreateChildFolder(
      accessToken,
      currentParentId,
      segment,
      forceRefresh,
    );
  }
  return currentParentId;
}

export async function ensureGoogleDriveFolderTree(
  accessToken: string,
  forceRefresh = false,
): Promise<string | null> {
  if (forceRefresh) {
    subfolderCache.clear();
  }
  const rootId = await resolveTargetDriveFolderId(accessToken, forceRefresh);
  if (!rootId) return null;

  // Fetch existing level-1 folders in a single API call to minimize latency
  const q = encodeURIComponent(
    `'${rootId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const existingRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=100`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (existingRes.ok) {
    const json = (await existingRes.json()) as {
      files?: Array<{ id: string; name: string }>;
    };
    for (const f of json.files ?? []) {
      subfolderCache.set(`${rootId}::${f.name}`, f.id);
    }
  }

  const folderEntries = Object.entries(FOLDER_TYPE_NAMES) as Array<
    [DriveFolderType, string]
  >;
  const resolvedTopIds = new Map<DriveFolderType, string>();

  await Promise.all(
    folderEntries.map(async ([key, name]) => {
      const id = await resolveOrCreateChildFolder(accessToken, rootId, name, false);
      resolvedTopIds.set(key, id);
    }),
  );

  // Pre-create PUBG Mobile / Mobile Legends / Free Fire subfolders inside team_logo, player_photo, team_doc
  const gameSubParents: DriveFolderType[] = [
    'team_logo',
    'player_photo',
    'team_doc',
  ];
  await Promise.all(
    gameSubParents.flatMap((key) => {
      const parentId = resolvedTopIds.get(key);
      if (!parentId) return [];
      return Object.values(GAME_SUBFOLDER_NAMES).map((gameLabel) =>
        resolveOrCreateChildFolder(accessToken, parentId, gameLabel, false),
      );
    }),
  );

  return rootId;
}

export interface GoogleDriveListedFile {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  modifiedTime?: string;
  webViewLink: string;
  folderPath?: string;
}

export async function listGoogleDriveFolderFiles(): Promise<{
  folderId: string | null;
  folderUrl: string;
  files: GoogleDriveListedFile[];
}> {
  if (!hasActiveGoogleDriveToken() || !memoryAccessToken) {
    throw new Error('Hubungkan Google Drive terlebih dahulu untuk memeriksa isi folder.');
  }
  const token = memoryAccessToken;
  const rootId = await resolveTargetDriveFolderId(token);
  if (!rootId) {
    return {
      folderId: null,
      folderUrl: getGoogleDriveFolderUrl(null),
      files: [],
    };
  }

  // Collect folder map up to depth 2 inside Esport Peninjauan
  const folderPathMap = new Map<string, string>();
  folderPathMap.set(rootId, DRIVE_ROOT_FOLDER_NAME);

  const listChildren = async (parentIds: string[]) => {
    if (parentIds.length === 0) return [];
    const parentExpr = parentIds.map((id) => `'${id}' in parents`).join(' or ');
    const q = encodeURIComponent(`(${parentExpr}) and trashed = false`);
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=100&fields=files(id,name,mimeType,size,modifiedTime,webViewLink,parents)`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    await handleDriveApiResponse(res);
    const json = (await res.json()) as {
      files?: Array<{
        id: string;
        name?: string;
        mimeType?: string;
        size?: string;
        modifiedTime?: string;
        webViewLink?: string;
        parents?: string[];
      }>;
    };
    return json.files ?? [];
  };

  const level1Items = await listChildren([rootId]);
  const level1FolderIds: string[] = [];
  const rawFiles: Array<{
    id: string;
    name?: string;
    mimeType?: string;
    size?: string;
    modifiedTime?: string;
    webViewLink?: string;
    parents?: string[];
  }> = [];

  for (const item of level1Items) {
    if (item.mimeType === 'application/vnd.google-apps.folder') {
      const label = item.name ?? 'Folder';
      folderPathMap.set(item.id, label);
      level1FolderIds.push(item.id);
    } else {
      rawFiles.push(item);
    }
  }

  if (level1FolderIds.length > 0) {
    const level2Items = await listChildren(level1FolderIds);
    const level2FolderIds: string[] = [];
    for (const item of level2Items) {
      if (item.mimeType === 'application/vnd.google-apps.folder') {
        const parentLabel =
          folderPathMap.get(item.parents?.[0] ?? '') ?? '';
        folderPathMap.set(
          item.id,
          parentLabel ? `${parentLabel} / ${item.name ?? 'Subfolder'}` : (item.name ?? 'Subfolder'),
        );
        level2FolderIds.push(item.id);
      } else {
        rawFiles.push(item);
      }
    }

    if (level2FolderIds.length > 0) {
      const level3Items = await listChildren(level2FolderIds);
      for (const item of level3Items) {
        if (item.mimeType !== 'application/vnd.google-apps.folder') {
          rawFiles.push(item);
        }
      }
    }
  }

  const files: GoogleDriveListedFile[] = rawFiles
    .map((f) => ({
      id: f.id,
      name: f.name ?? `file-${f.id}`,
      mimeType: f.mimeType ?? 'application/octet-stream',
      sizeBytes: Number(f.size ?? 0),
      modifiedTime: f.modifiedTime,
      webViewLink: f.webViewLink ?? getGoogleDriveWebViewUrl(f.id),
      folderPath: folderPathMap.get(f.parents?.[0] ?? '') ?? DRIVE_ROOT_FOLDER_NAME,
    }))
    .sort((a, b) =>
      (b.modifiedTime ?? '').localeCompare(a.modifiedTime ?? ''),
    );

  return {
    folderId: rootId,
    folderUrl: getGoogleDriveFolderUrl(rootId),
    files,
  };
}

export async function organizeLegacyDriveFiles(): Promise<number> {
  if (!hasActiveGoogleDriveToken() || !memoryAccessToken) {
    throw new Error('Hubungkan Google Drive terlebih dahulu.');
  }
  const token = memoryAccessToken;
  const rootId = await ensureGoogleDriveFolderTree(token, true);
  if (!rootId) return 0;

  // Check root files + legacy folder names to migrate into the 9 neat folders
  const rootQ = encodeURIComponent(
    `'${rootId}' in parents and trashed = false`,
  );
  const rootRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${rootQ}&pageSize=100&fields=files(id,name,mimeType,description,parents)`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  await handleDriveApiResponse(rootRes);
  const rootJson = (await rootRes.json()) as {
    files?: Array<{
      id: string;
      name?: string;
      mimeType?: string;
      description?: string;
      parents?: string[];
    }>;
  };

  const candidates: Array<{
    id: string;
    name?: string;
    description?: string;
    currentParentId: string;
  }> = [];
  const legacyFoldersToCheck: Array<{ id: string; name: string }> = [];

  for (const item of rootJson.files ?? []) {
    if (item.mimeType === 'application/vnd.google-apps.folder') {
      if (item.name && LEGACY_FOLDER_NAMES.has(item.name)) {
        legacyFoldersToCheck.push({ id: item.id, name: item.name });
      }
    } else {
      candidates.push({
        id: item.id,
        name: item.name,
        description: item.description,
        currentParentId: rootId,
      });
    }
  }

  for (const legacyFolder of legacyFoldersToCheck) {
    const legQ = encodeURIComponent(
      `'${legacyFolder.id}' in parents and trashed = false`,
    );
    const legRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${legQ}&pageSize=100&fields=files(id,name,mimeType,description,parents)`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!legRes.ok) continue;
    const legJson = (await legRes.json()) as {
      files?: Array<{
        id: string;
        name?: string;
        mimeType?: string;
        description?: string;
      }>;
    };
    for (const child of legJson.files ?? []) {
      if (child.mimeType !== 'application/vnd.google-apps.folder') {
        candidates.push({
          id: child.id,
          name: child.name,
          description: child.description,
          currentParentId: legacyFolder.id,
        });
      }
    }
  }

  let moved = 0;
  for (const file of candidates) {
    const desc = file.description ?? '';
    const folderMatch = desc.match(/folder=([a-z_]+)/i);
    const catMatch = desc.match(/category=([a-z_]+)/i);
    const gameMatch = desc.match(/game=([a-z_]+)/i);
    const folderType = folderMatch?.[1] as DriveFolderType | undefined;
    const category = catMatch?.[1];
    const game = gameMatch?.[1] ?? 'all';

    const targetFolderId = await resolveCategorizedDriveFolderId(token, {
      folderType,
      category,
      game,
      fileName: file.name,
    });
    if (!targetFolderId || targetFolderId === file.currentParentId) continue;

    const moveRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?addParents=${encodeURIComponent(targetFolderId)}&removeParents=${encodeURIComponent(file.currentParentId)}&fields=id`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (moveRes.ok) moved += 1;
  }

  return moved;
}

async function uploadMultipartPayload(params: {
  accessToken: string;
  fileName: string;
  mimeType: AllowedDriveMimeType;
  bytes: ArrayBuffer;
  folderId: string | null;
  folderType?: DriveFolderType;
  category?: string;
  game?: string;
  seasonId?: string;
}): Promise<Response> {
  const resolvedFolder = resolveFolderType({
    folderType: params.folderType,
    category: params.category,
    game: params.game,
    fileName: params.fileName,
  });
  const metadata: Record<string, unknown> = {
    name: params.fileName,
    mimeType: params.mimeType,
    description: `Esport Peninjauan | folder=${resolvedFolder} | category=${params.category ?? 'doc'} | game=${params.game ?? 'all'} | season=${params.seasonId ?? 'active'}`,
    ...(params.folderId ? { parents: [params.folderId] } : {}),
  };

  const boundary = `ep_drive_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${params.mimeType}\r\n\r\n`;
  const closingPart = `\r\n--${boundary}--`;

  const bodyBlob = new Blob([metadataPart, params.bytes, closingPart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  return fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,webContentLink,thumbnailLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBlob,
    },
  );
}

export async function uploadFileToGoogleDrive(
  file: File,
  options?: {
    folderType?: DriveFolderType;
    category?: string;
    game?: string;
    seasonId?: string;
    imageOnly?: boolean;
    makePublicReadable?: boolean;
  },
): Promise<DriveFileMetadata> {
  const validation = validateGoogleDriveFile(file, {
    imageOnly: options?.imageOnly,
  });
  if (!validation.valid || !validation.mimeType) {
    throw new Error(validation.error ?? 'Berkas tidak valid.');
  }

  const magicCheck = await validateDriveFileMagicBytes(file, validation.mimeType);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error ?? 'Header berkas tidak valid.');
  }

  if (!hasActiveGoogleDriveToken() || !memoryAccessToken) {
    throw new Error(
      'Akun Google Drive belum terhubung. Hubungkan Google Drive di menu Pengaturan terlebih dahulu.',
    );
  }

  const fileBytes = await file.arrayBuffer();
  const safeName = file.name.slice(0, 180);
  let folderId = await resolveCategorizedDriveFolderId(memoryAccessToken, {
    folderType: options?.folderType,
    category: options?.category,
    game: options?.game,
    fileName: safeName,
  });

  let uploadRes = await uploadMultipartPayload({
    accessToken: memoryAccessToken,
    fileName: safeName,
    mimeType: validation.mimeType,
    bytes: fileBytes,
    folderId,
    folderType: options?.folderType,
    category: options?.category,
    game: options?.game,
    seasonId: options?.seasonId,
  });

  // If cached folder was deleted externally, refresh folder hierarchy and retry once
  if (uploadRes.status === 404 && folderId) {
    cachedDriveFolderId = null;
    folderId = await resolveCategorizedDriveFolderId(
      memoryAccessToken,
      {
        folderType: options?.folderType,
        category: options?.category,
        game: options?.game,
        fileName: safeName,
      },
      true,
    );
    uploadRes = await uploadMultipartPayload({
      accessToken: memoryAccessToken,
      fileName: safeName,
      mimeType: validation.mimeType,
      bytes: fileBytes,
      folderId,
      folderType: options?.folderType,
      category: options?.category,
      game: options?.game,
      seasonId: options?.seasonId,
    });
  }

  await handleDriveApiResponse(uploadRes);
  const uploaded = (await uploadRes.json()) as {
    id: string;
    name?: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
    thumbnailLink?: string;
  };

  if (options?.makePublicReadable !== false) {
    try {
      await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploaded.id)}/permissions`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${memoryAccessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            role: 'reader',
            type: 'anyone',
          }),
        },
      );
    } catch {
      // Best-effort public read permission; authenticated preview still works via Bearer token
    }
  }

  notifyListeners();
  const storedFileId = `gdrive_${uploaded.id}`;
  const resolvedMime =
    (uploaded.mimeType as AllowedDriveMimeType | undefined) ?? validation.mimeType;

  return {
    driveFileId: uploaded.id,
    storedFileId,
    fileName: uploaded.name ?? safeName,
    mimeType: resolvedMime,
    sizeBytes: Number(uploaded.size ?? file.size),
    webViewLink: uploaded.webViewLink ?? getGoogleDriveWebViewUrl(uploaded.id),
    previewUrl:
      resolvedMime === 'application/pdf'
        ? getGoogleDriveEmbedUrl(uploaded.id)
        : getGoogleDriveThumbnailUrl(uploaded.id),
    source: 'google_drive',
  };
}

export async function uploadBlobToGoogleDrive(
  blob: Blob,
  fileName: string,
  mimeType: AllowedDriveMimeType,
  options?: {
    folderType?: DriveFolderType;
    category?: string;
    game?: string;
    seasonId?: string;
    imageOnly?: boolean;
    makePublicReadable?: boolean;
  },
): Promise<DriveFileMetadata> {
  const file = new File([blob], fileName, { type: mimeType });
  return uploadFileToGoogleDrive(file, options);
}

export async function fetchGoogleDrivePreview(fileId: string): Promise<{
  driveFileId: string;
  fileName: string;
  mimeType: AllowedDriveMimeType;
  fileSize: number;
  webViewLink: string;
  objectUrl: string | null;
  embedUrl: string;
  thumbnailUrl: string;
}> {
  const driveId = extractGoogleDriveId(fileId);
  const webViewLink = getGoogleDriveWebViewUrl(driveId);
  const embedUrl = getGoogleDriveEmbedUrl(driveId);
  const thumbnailUrl = getGoogleDriveThumbnailUrl(driveId);

  if (!hasActiveGoogleDriveToken() || !memoryAccessToken) {
    return {
      driveFileId: driveId,
      fileName: `Berkas Google Drive (${driveId.slice(0, 8)}...)`,
      mimeType: 'application/pdf',
      fileSize: 0,
      webViewLink,
      objectUrl: null,
      embedUrl,
      thumbnailUrl,
    };
  }

  const metaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveId)}?fields=id,name,mimeType,size,webViewLink`,
    {
      headers: {
        Authorization: `Bearer ${memoryAccessToken}`,
      },
    },
  );
  await handleDriveApiResponse(metaRes);
  const metaJson = (await metaRes.json()) as {
    id: string;
    name?: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
  };

  const mediaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${memoryAccessToken}`,
      },
    },
  );
  await handleDriveApiResponse(mediaRes);
  const blob = await mediaRes.blob();
  const objectUrl = URL.createObjectURL(blob);

  const mimeType: AllowedDriveMimeType =
    metaJson.mimeType === 'image/png'
      ? 'image/png'
      : metaJson.mimeType === 'image/jpeg'
        ? 'image/jpeg'
        : 'application/pdf';

  return {
    driveFileId: driveId,
    fileName: metaJson.name ?? `gdrive-${driveId}`,
    mimeType,
    fileSize: Number(metaJson.size ?? blob.size),
    webViewLink: metaJson.webViewLink ?? webViewLink,
    objectUrl,
    embedUrl,
    thumbnailUrl,
  };
}

/**
 * Deletes a file on Google Drive. UI MUST request explicit user confirmation before calling this!
 */
export async function deleteGoogleDriveFile(fileId: string): Promise<void> {
  if (!hasActiveGoogleDriveToken() || !memoryAccessToken) {
    throw new Error('Hubungkan Google Drive untuk menghapus berkas di Drive.');
  }
  const driveId = extractGoogleDriveId(fileId);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${memoryAccessToken}`,
      },
    },
  );
  if (res.status === 404) return;
  await handleDriveApiResponse(res);
}

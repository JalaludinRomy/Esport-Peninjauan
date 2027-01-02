import type { DocumentMimeType, GameSlug, StoredDocumentMeta } from '../types/database.ts';
import { apiGet, apiPost } from './api.ts';
import {
  fetchGoogleDrivePreview,
  getGoogleDriveThumbnailUrl,
  getGoogleDriveWebViewUrl,
  hasActiveGoogleDriveToken,
  isGoogleDriveFileId,
  uploadBlobToGoogleDrive,
  uploadFileToGoogleDrive,
  validateGoogleDriveFile,
  type DriveFolderType,
} from './googleDrive.ts';

const MAX_SERVER_FALLBACK_BYTES = 1 * 1024 * 1024; // 1 MB

const previewCache = new Map<string, string>();
const inFlightImageRequests = new Map<string, Promise<string>>();

export function invalidateCachedImageUrl(fileId: string): void {
  const existing = previewCache.get(fileId);
  if (existing && existing.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(existing);
    } catch {
      // Ignore revoke errors
    }
  }
  previewCache.delete(fileId);
  inFlightImageRequests.delete(fileId);
}

export function validateDocumentFile(
  file: File,
  imageOnly = false,
  _allowPng = true,
): {
  valid: boolean;
  mimeType?: DocumentMimeType;
  error?: string;
} {
  const driveCheck = validateGoogleDriveFile(file, { imageOnly });
  if (!driveCheck.valid) {
    return {
      valid: false,
      error: driveCheck.error,
    };
  }

  if (file.size <= 0 || file.size > MAX_SERVER_FALLBACK_BYTES) {
    return {
      valid: false,
      error: 'Ukuran file/foto maksimal 1 MB.',
    };
  }

  return {
    valid: true,
    mimeType: driveCheck.mimeType,
  };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const blockSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += blockSize) {
    const slice = bytes.subarray(i, i + blockSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

const SAFE_PREVIEW_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function base64ToBlob(base64: string, mimeType: string): Blob {
  if (!SAFE_PREVIEW_MIME_TYPES.has(mimeType)) {
    throw new Error('Tipe berkas tidak diizinkan untuk pratinjau.');
  }
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function uploadTournamentDocument(params: {
  file: File;
  category:
    | 'sk'
    | 'team_doc'
    | 'post_image'
    | 'player_photo'
    | 'brand_logo'
    | 'team_logo'
    | 'user_avatar';
  folderType?: DriveFolderType;
  game: GameSlug | 'all';
  seasonId: string;
  imageOnly?: boolean;
  allowPng?: boolean;
  preferGoogleDrive?: boolean;
}): Promise<{
  fileId: string;
  fileName: string;
  mimeType: DocumentMimeType;
  fileSize: number;
  webViewLink?: string;
  source: 'google_drive' | 'supabase_storage';
}> {
  const validation = validateDocumentFile(
    params.file,
    params.imageOnly,
    params.allowPng ?? true,
  );
  if (!validation.valid || !validation.mimeType) {
    throw new Error(validation.error ?? 'File tidak valid.');
  }

  // Primary cloud upload: Google Drive when OAuth session is active
  if (hasActiveGoogleDriveToken() && params.preferGoogleDrive !== false) {
    const driveResult = await uploadFileToGoogleDrive(params.file, {
      folderType: params.folderType,
      category: params.category,
      game: params.game,
      seasonId: params.seasonId,
      imageOnly: params.imageOnly,
      makePublicReadable: params.category !== 'team_doc',
    });

    return {
      fileId: driveResult.storedFileId,
      fileName: driveResult.fileName,
      mimeType: driveResult.mimeType,
      fileSize: driveResult.sizeBytes,
      webViewLink: driveResult.webViewLink,
      source: 'google_drive',
    };
  }

  // Safe fallback mode when Google Drive credentials/login are not connected yet
  const buffer = await params.file.arrayBuffer();
  const dataBase64 = arrayBufferToBase64(buffer);

  const serverRes = await apiPost<{
    fileId: string;
    fileName: string;
    mimeType: DocumentMimeType;
    fileSize: number;
  }>('/api/documents', {
    category: params.category,
    game: params.game,
    seasonId: params.seasonId,
    fileName: params.file.name.slice(0, 200),
    mimeType: validation.mimeType,
    dataBase64,
  });

  return {
    ...serverRes,
    source: 'supabase_storage',
  };
}

export async function fetchDocumentPreviewBlob(fileId: string): Promise<{
  meta: StoredDocumentMeta;
  objectUrl: string;
  isExternalEmbed?: boolean;
  embedUrl?: string;
  webViewLink?: string;
  thumbnailUrl?: string;
}> {
  if (isGoogleDriveFileId(fileId)) {
    const drive = await fetchGoogleDrivePreview(fileId);
    const meta: StoredDocumentMeta = {
      id: fileId,
      category: 'team_doc',
      game: 'all',
      seasonId: 'drive',
      fileName: drive.fileName,
      mimeType: drive.mimeType,
      fileSize: drive.fileSize,
      uploadedBy: 'google_drive',
    };

    if (drive.objectUrl) {
      return {
        meta,
        objectUrl: drive.objectUrl,
        webViewLink: drive.webViewLink,
        embedUrl: drive.embedUrl,
        thumbnailUrl: drive.thumbnailUrl,
      };
    }

    return {
      meta,
      objectUrl: drive.embedUrl,
      isExternalEmbed: true,
      embedUrl: drive.embedUrl,
      webViewLink: drive.webViewLink,
      thumbnailUrl: drive.thumbnailUrl,
    };
  }

  const res = await apiGet<{ meta: StoredDocumentMeta; dataBase64: string }>(
    `/api/documents/${encodeURIComponent(fileId)}`,
  );
  const blob = base64ToBlob(res.dataBase64, res.meta.mimeType);
  const objectUrl = URL.createObjectURL(blob);
  return { meta: res.meta, objectUrl };
}

export async function fetchCachedImageUrl(fileId: string): Promise<string> {
  const existing = previewCache.get(fileId);
  if (existing) return existing;

  const inflight = inFlightImageRequests.get(fileId);
  if (inflight) return inflight;

  const task = (async () => {
    try {
      if (isGoogleDriveFileId(fileId)) {
        if (hasActiveGoogleDriveToken()) {
          try {
            const { objectUrl, isExternalEmbed, thumbnailUrl } =
              await fetchDocumentPreviewBlob(fileId);
            const resolved = isExternalEmbed
              ? thumbnailUrl ?? getGoogleDriveThumbnailUrl(fileId)
              : objectUrl;
            previewCache.set(fileId, resolved);
            return resolved;
          } catch {
            // Fall through to thumbnail URL
          }
        }
        const thumb = getGoogleDriveThumbnailUrl(fileId);
        previewCache.set(fileId, thumb);
        return thumb;
      }

      const { objectUrl } = await fetchDocumentPreviewBlob(fileId);
      previewCache.set(fileId, objectUrl);
      return objectUrl;
    } finally {
      inFlightImageRequests.delete(fileId);
    }
  })();

  inFlightImageRequests.set(fileId, task);
  return task;
}

export function getDocumentExternalLink(fileId: string | null | undefined): string | null {
  if (!fileId || !isGoogleDriveFileId(fileId)) return null;
  return getGoogleDriveWebViewUrl(fileId);
}

export async function migrateCloudDocToGoogleDrive(params: {
  fileId: string;
  category:
    | 'sk'
    | 'team_doc'
    | 'post_image'
    | 'player_photo'
    | 'brand_logo'
    | 'team_logo'
    | 'user_avatar';
  folderType?: DriveFolderType;
  game: GameSlug | 'all';
  seasonId: string;
}): Promise<{
  fileId: string;
  fileName: string;
  mimeType: DocumentMimeType;
  webViewLink?: string;
}> {
  if (!hasActiveGoogleDriveToken()) {
    throw new Error('Hubungkan Google Drive terlebih dahulu sebelum sinkronisasi.');
  }
  const res = await apiGet<{ meta: StoredDocumentMeta; dataBase64: string }>(
    `/api/documents/${encodeURIComponent(params.fileId)}`,
  );
  const blob = base64ToBlob(res.dataBase64, res.meta.mimeType);
  const driveMime =
    res.meta.mimeType === 'application/pdf' ||
    res.meta.mimeType === 'image/png' ||
    res.meta.mimeType === 'image/jpeg'
      ? res.meta.mimeType
      : 'image/png';
  const uploaded = await uploadBlobToGoogleDrive(
    blob,
    res.meta.fileName,
    driveMime,
    {
      folderType: params.folderType,
      category: params.category,
      game: params.game,
      seasonId: params.seasonId,
      imageOnly: driveMime !== 'application/pdf',
      makePublicReadable: params.category !== 'team_doc',
    },
  );
  return {
    fileId: uploaded.storedFileId,
    fileName: uploaded.fileName,
    mimeType: uploaded.mimeType,
    webViewLink: uploaded.webViewLink,
  };
}

import type { DocumentMimeType, GameSlug, StoredDocumentMeta } from '../types/database.ts';
import { apiGet, apiPost } from './api.ts';
import {
  fetchGoogleDrivePreview,
  getGoogleDriveThumbnailUrl,
  getGoogleDriveWebViewUrl,
  hasActiveGoogleDriveToken,
  isGoogleDriveFileId,
  uploadFileToGoogleDrive,
  validateGoogleDriveFile,
} from './googleDrive.ts';

const MAX_SERVER_FALLBACK_BYTES = 5 * 1024 * 1024; // 5 MB

const previewCache = new Map<string, string>();

export function validateDocumentFile(
  file: File,
  imageOnly = false,
  _allowPng = true,
): {
  valid: boolean;
  mimeType?: DocumentMimeType;
  error?: string;
} {
  // Enforce strict PDF / JPEG / PNG validation aligned with Google Drive requirements
  const driveCheck = validateGoogleDriveFile(file, { imageOnly });
  if (!driveCheck.valid) {
    return {
      valid: false,
      error: driveCheck.error,
    };
  }

  if (!hasActiveGoogleDriveToken() && file.size > MAX_SERVER_FALLBACK_BYTES) {
    return {
      valid: false,
      error:
        'Ukuran file maksimal 5 MB saat mengunggah tanpa Google Drive (atau hubungkan Google Drive untuk batas 10 MB).',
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

function base64ToBlob(base64: string, mimeType: string): Blob {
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
    | 'user_avatar';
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
}

export function getDocumentExternalLink(fileId: string | null | undefined): string | null {
  if (!fileId || !isGoogleDriveFileId(fileId)) return null;
  return getGoogleDriveWebViewUrl(fileId);
}

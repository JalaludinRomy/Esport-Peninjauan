import type { GameSlug, StoredDocumentMeta } from '../types/database.ts';
import { apiGet, apiPost } from './api.ts';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const previewCache = new Map<string, string>();

export function validateDocumentFile(
  file: File,
  imageOnly = false,
): {
  valid: boolean;
  mimeType?: 'image/jpeg' | 'application/pdf';
  error?: string;
} {
  const lower = file.name.toLowerCase();
  const isJpg =
    file.type === 'image/jpeg' ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg');
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');

  if (imageOnly && !isJpg) {
    return {
      valid: false,
      error: 'Format foto tidak didukung. Gunakan file .jpg atau .jpeg.',
    };
  }

  if (!isJpg && !isPdf) {
    return {
      valid: false,
      error: 'Format file tidak didukung. Hanya menerima .jpg, .jpeg, atau .pdf.',
    };
  }

  if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
    return {
      valid: false,
      error: 'Ukuran file maksimal 5 MB.',
    };
  }

  return {
    valid: true,
    mimeType: isPdf ? 'application/pdf' : 'image/jpeg',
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
  category: 'sk' | 'team_doc' | 'post_image' | 'player_photo';
  game: GameSlug | 'all';
  seasonId: string;
  imageOnly?: boolean;
}): Promise<{
  fileId: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'application/pdf';
  fileSize: number;
}> {
  const validation = validateDocumentFile(params.file, params.imageOnly);
  if (!validation.valid || !validation.mimeType) {
    throw new Error(validation.error ?? 'File tidak valid.');
  }

  const buffer = await params.file.arrayBuffer();
  const dataBase64 = arrayBufferToBase64(buffer);

  return apiPost<{
    fileId: string;
    fileName: string;
    mimeType: 'image/jpeg' | 'application/pdf';
    fileSize: number;
  }>('/api/documents', {
    category: params.category,
    game: params.game,
    seasonId: params.seasonId,
    fileName: params.file.name.slice(0, 200),
    mimeType: validation.mimeType,
    dataBase64,
  });
}

export async function fetchDocumentPreviewBlob(fileId: string): Promise<{
  meta: StoredDocumentMeta;
  objectUrl: string;
}> {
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
  const { objectUrl } = await fetchDocumentPreviewBlob(fileId);
  previewCache.set(fileId, objectUrl);
  return objectUrl;
}

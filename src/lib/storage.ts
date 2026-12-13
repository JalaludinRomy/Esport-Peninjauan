import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import type { GameSlug, StoredDocumentMeta } from '../types/database.ts';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const CHUNK_CHAR_SIZE = 450_000;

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
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Autentikasi diperlukan untuk mengunggah dokumen.');
  }

  const validation = validateDocumentFile(params.file, params.imageOnly);
  if (!validation.valid || !validation.mimeType) {
    throw new Error(validation.error ?? 'File tidak valid.');
  }

  const buffer = await params.file.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);

  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += CHUNK_CHAR_SIZE) {
    chunks.push(base64.slice(i, i + CHUNK_CHAR_SIZE));
  }

  if (chunks.length === 0 || chunks.length > 15) {
    throw new Error('Ukuran dokumen terenkode melebihi kapasitas penyimpanan.');
  }

  const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metaRef = doc(db, 'documents', docId);

  try {
    const batch = writeBatch(db);
    batch.set(metaRef, {
      category: params.category,
      game: params.game,
      seasonId: params.seasonId,
      fileName: params.file.name.slice(0, 200),
      mimeType: validation.mimeType,
      fileSize: params.file.size,
      chunkCount: chunks.length,
      uploadedBy: uid,
      createdAt: serverTimestamp(),
    });

    chunks.forEach((chunkData, idx) => {
      const chunkRef = doc(db, 'documents', docId, 'chunks', `chunk_${idx}`);
      batch.set(chunkRef, {
        index: idx,
        data: chunkData,
      });
    });

    await batch.commit();

    return {
      fileId: docId,
      fileName: params.file.name.slice(0, 200),
      mimeType: validation.mimeType,
      fileSize: params.file.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `documents/${docId}`);
  }
}

export async function fetchDocumentPreviewBlob(fileId: string): Promise<{
  meta: StoredDocumentMeta;
  objectUrl: string;
}> {
  const metaPath = `documents/${fileId}`;
  try {
    const metaSnap = await getDoc(doc(db, 'documents', fileId));
    if (!metaSnap.exists()) {
      throw new Error('Dokumen tidak ditemukan.');
    }
    const metaData = metaSnap.data() as Omit<StoredDocumentMeta, 'id'>;
    const meta: StoredDocumentMeta = { id: metaSnap.id, ...metaData };

    const chunksQuery = query(
      collection(db, 'documents', fileId, 'chunks'),
      orderBy('index', 'asc'),
    );
    const chunkSnaps = await getDocs(chunksQuery);
    const fullBase64 = chunkSnaps.docs
      .map((d) => String(d.data().data ?? ''))
      .join('');

    const blob = base64ToBlob(fullBase64, meta.mimeType);
    const objectUrl = URL.createObjectURL(blob);
    return { meta, objectUrl };
  } catch (error) {
    if (error instanceof Error && error.message === 'Dokumen tidak ditemukan.') {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, metaPath);
  }
}

export async function fetchCachedImageUrl(fileId: string): Promise<string> {
  const existing = previewCache.get(fileId);
  if (existing) return existing;
  const { objectUrl } = await fetchDocumentPreviewBlob(fileId);
  previewCache.set(fileId, objectUrl);
  return objectUrl;
}

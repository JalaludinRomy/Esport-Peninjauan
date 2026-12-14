import type { DriveFileMetadata } from '../types/database.ts';
import { supabaseBrowserClient } from './supabaseClient.ts';

export const supabase = supabaseBrowserClient;

export function isSupabaseRealtimeAvailable(): boolean {
  return Boolean(supabaseBrowserClient);
}

/**
 * Saves Google Drive SK document reference into the existing `seasons` table
 * (`sk_file_id`, `sk_file_name`, `sk_mime_type`) without altering SQL schema.
 */
export async function syncSeasonSkMetadataToSupabase(
  seasonId: string,
  meta: Pick<DriveFileMetadata, 'storedFileId' | 'fileName' | 'mimeType'>,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabaseBrowserClient) {
    return {
      ok: false,
      error: 'Klien browser Supabase belum dikonfigurasi (mode server API aktif).',
    };
  }
  const { error } = await supabaseBrowserClient
    .from('seasons')
    .update({
      sk_file_id: meta.storedFileId,
      sk_file_name: meta.fileName,
      sk_mime_type: meta.mimeType,
      updated_at: new Date().toISOString(),
    })
    .eq('id', seasonId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * Saves Google Drive team document reference into the existing `teams` table
 * (`doc_file_id`, `doc_file_name`, `doc_mime_type`).
 */
export async function syncTeamDocMetadataToSupabase(
  teamId: string,
  meta: Pick<DriveFileMetadata, 'storedFileId' | 'fileName' | 'mimeType'>,
): Promise<{ ok: boolean; error?: string }> {
  if (!supabaseBrowserClient) {
    return {
      ok: false,
      error: 'Klien browser Supabase belum dikonfigurasi (mode server API aktif).',
    };
  }
  const { error } = await supabaseBrowserClient
    .from('teams')
    .update({
      doc_file_id: meta.storedFileId,
      doc_file_name: meta.fileName,
      doc_mime_type: meta.mimeType,
      updated_at: new Date().toISOString(),
    })
    .eq('id', teamId);

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

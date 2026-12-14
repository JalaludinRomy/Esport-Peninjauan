import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const cleanEnv = (val: string | undefined): string =>
  (val ?? '').trim().replace(/^['"]+|['"]+$/g, '');

const url = cleanEnv(import.meta.env.VITE_SUPABASE_URL);
const anonKey = cleanEnv(import.meta.env.VITE_SUPABASE_ANON_KEY);

const isValidSupabaseApiUrl =
  /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(url) &&
  !url.includes('supabase.com/dashboard');

function createSafeBrowserClient(): SupabaseClient | null {
  if (!isValidSupabaseApiUrl || !anonKey) return null;
  try {
    return createClient(url, anonKey, {
      realtime: { params: { eventsPerSecond: 10 } },
    });
  } catch {
    return null;
  }
}

export const supabaseBrowserClient: SupabaseClient | null =
  createSafeBrowserClient();

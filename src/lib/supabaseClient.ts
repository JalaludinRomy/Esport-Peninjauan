import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const cleanEnv = (val: string | undefined): string =>
  (val ?? '').trim().replace(/^['"]+|['"]+$/g, '');

const url = cleanEnv(import.meta.env.VITE_SUPABASE_URL);
const anonKey = cleanEnv(import.meta.env.VITE_SUPABASE_ANON_KEY);

const isValidHttpUrl = /^https?:\/\/.+/i.test(url);

export const supabaseBrowserClient: SupabaseClient | null =
  isValidHttpUrl && anonKey
    ? createClient(url, anonKey, {
        realtime: { params: { eventsPerSecond: 10 } },
      })
    : null;

-- ============================================================================
-- ESPORT PENINJAUAN — SUPABASE POSTGRESQL SCHEMA (ANTI-ERROR / IDEMPOTENT)
-- Aman dijalankan berulang kali di Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.seasons (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL DEFAULT 'pubgm' CHECK (game IN ('pubgm', 'ml', 'ff')),
  name TEXT NOT NULL,
  season_number INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  prize_pool TEXT NOT NULL,
  max_teams_per_game INTEGER NOT NULL DEFAULT 16,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  sk_file_id TEXT,
  sk_file_name TEXT,
  sk_mime_type TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE public.seasons ADD COLUMN IF NOT EXISTS game TEXT NOT NULL DEFAULT 'pubgm';
  ALTER TABLE public.seasons DROP CONSTRAINT IF EXISTS seasons_game_check;
  ALTER TABLE public.seasons ADD CONSTRAINT seasons_game_check CHECK (game IN ('pubgm', 'ml', 'ff'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.committee_accounts (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'panitia_pubgm', 'panitia_ml', 'panitia_ff')),
  sk_reference TEXT NOT NULL DEFAULT 'SK-EP-2026',
  avatar_url TEXT,
  avatar_file_id TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  assigned_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE public.committee_accounts ADD COLUMN IF NOT EXISTS avatar_url TEXT;
  ALTER TABLE public.committee_accounts ADD COLUMN IF NOT EXISTS avatar_file_id TEXT;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.posts (
  id TEXT PRIMARY KEY,
  season_id TEXT NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  game TEXT NOT NULL CHECK (game IN ('all', 'pubgm', 'ml', 'ff')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('PENGUMUMAN', 'JADWAL', 'HASIL', 'ATURAN')),
  cover_image_url TEXT,
  cover_file_id TEXT,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  author_name TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teams (
  id TEXT PRIMARY KEY,
  season_id TEXT NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  game TEXT NOT NULL CHECK (game IN ('pubgm', 'ml', 'ff')),
  name TEXT NOT NULL,
  short_tag TEXT NOT NULL,
  crest_url TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('VERIFIED', 'PENDING')),
  player_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  doc_file_id TEXT,
  doc_file_name TEXT,
  doc_mime_type TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.players (
  id TEXT PRIMARY KEY,
  season_id TEXT NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  team_name TEXT NOT NULL,
  game TEXT NOT NULL CHECK (game IN ('pubgm', 'ml', 'ff')),
  nickname TEXT NOT NULL,
  in_game_id TEXT NOT NULL,
  role_in_team TEXT NOT NULL,
  photo_url TEXT,
  photo_file_id TEXT,
  total_kills INTEGER NOT NULL DEFAULT 0,
  matches_played INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.match_results (
  id TEXT PRIMARY KEY,
  season_id TEXT NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  game TEXT NOT NULL CHECK (game IN ('pubgm', 'ff')),
  match_number INTEGER NOT NULL,
  map_name TEXT NOT NULL,
  team_id TEXT NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  team_name TEXT NOT NULL,
  placement INTEGER NOT NULL,
  placement_points INTEGER NOT NULL,
  team_kills INTEGER NOT NULL,
  total_points INTEGER NOT NULL,
  is_winner BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN ('DONE', 'LIVE', 'WAITING')),
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.match_player_logs (
  id TEXT PRIMARY KEY,
  match_result_id TEXT NOT NULL REFERENCES public.match_results(id) ON DELETE CASCADE,
  season_id TEXT NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  game TEXT NOT NULL CHECK (game IN ('pubgm', 'ff')),
  match_number INTEGER NOT NULL,
  team_id TEXT NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  kills INTEGER NOT NULL DEFAULT 0,
  recorded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ml_brackets (
  id TEXT PRIMARY KEY,
  season_id TEXT NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('GROUP', 'QUARTERFINAL', 'SEMIFINAL', 'FINAL', 'THIRD_PLACE')),
  round_order INTEGER NOT NULL,
  slot_index INTEGER NOT NULL,
  match_label TEXT NOT NULL,
  best_of INTEGER NOT NULL CHECK (best_of IN (1, 3, 5, 7)),
  schedule_time TEXT NOT NULL,
  team_a_id TEXT,
  team_a_name TEXT NOT NULL,
  team_b_id TEXT,
  team_b_name TEXT NOT NULL,
  score_a INTEGER NOT NULL DEFAULT 0,
  score_b INTEGER NOT NULL DEFAULT 0,
  winner_id TEXT,
  winner_name TEXT,
  next_match_id TEXT,
  next_slot TEXT CHECK (next_slot IN ('A', 'B') OR next_slot IS NULL),
  status TEXT NOT NULL CHECK (status IN ('DONE', 'LIVE', 'WAITING')),
  mvp_player_name TEXT,
  updated_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.activity_feed (
  id TEXT PRIMARY KEY,
  season_id TEXT NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
  game TEXT NOT NULL CHECK (game IN ('all', 'pubgm', 'ml', 'ff')),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  team_name TEXT NOT NULL,
  crest_url TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DONE', 'LIVE', 'WAITING')),
  actor_role_label TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.stored_documents (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('sk', 'team_doc', 'post_image', 'player_photo', 'brand_logo', 'user_avatar')),
  game TEXT NOT NULL CHECK (game IN ('all', 'pubgm', 'ml', 'ff')),
  season_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  file_size INTEGER NOT NULL,
  data_base64 TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Update constraint safely jika stored_documents sudah dibuat dari versi sebelumnya
DO $$
BEGIN
  ALTER TABLE public.stored_documents DROP CONSTRAINT IF EXISTS stored_documents_category_check;
  ALTER TABLE public.stored_documents ADD CONSTRAINT stored_documents_category_check
    CHECK (category IN ('sk', 'team_doc', 'post_image', 'player_photo', 'brand_logo', 'user_avatar'));
  ALTER TABLE public.stored_documents DROP CONSTRAINT IF EXISTS stored_documents_mime_type_check;
  ALTER TABLE public.stored_documents ADD CONSTRAINT stored_documents_mime_type_check
    CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf'));
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.site_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  site_name TEXT NOT NULL DEFAULT 'Esport Peninjauan',
  web_logo_url TEXT,
  web_logo_file_id TEXT,
  favicon_url TEXT,
  favicon_file_id TEXT,
  pubgm_logo_url TEXT,
  pubgm_logo_file_id TEXT,
  ml_logo_url TEXT,
  ml_logo_file_id TEXT,
  ff_logo_url TEXT,
  ff_logo_file_id TEXT,
  updated_by TEXT NOT NULL DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS favicon_url TEXT;
  ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS favicon_file_id TEXT;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

INSERT INTO public.site_settings (id, site_name, updated_by)
VALUES ('default', 'Esport Peninjauan', 'system')
ON CONFLICT (id) DO NOTHING;

-- Indexes (idempotent)
CREATE INDEX IF NOT EXISTS idx_seasons_game_status ON public.seasons(game, status);
CREATE INDEX IF NOT EXISTS idx_posts_season ON public.posts(season_id);
CREATE INDEX IF NOT EXISTS idx_teams_season_game ON public.teams(season_id, game);
CREATE INDEX IF NOT EXISTS idx_players_season_game ON public.players(season_id, game);
CREATE INDEX IF NOT EXISTS idx_results_season_game ON public.match_results(season_id, game);
CREATE INDEX IF NOT EXISTS idx_logs_season_game ON public.match_player_logs(season_id, game);
CREATE INDEX IF NOT EXISTS idx_ml_brackets_season ON public.ml_brackets(season_id);
CREATE INDEX IF NOT EXISTS idx_activity_feed_season ON public.activity_feed(season_id);

-- Row Level Security
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_player_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ml_brackets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_feed ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stored_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- Public Read Policies
DROP POLICY IF EXISTS "Public read seasons" ON public.seasons;
CREATE POLICY "Public read seasons" ON public.seasons FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read posts" ON public.posts;
CREATE POLICY "Public read posts" ON public.posts FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read teams" ON public.teams;
CREATE POLICY "Public read teams" ON public.teams FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read players" ON public.players;
CREATE POLICY "Public read players" ON public.players FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read match_results" ON public.match_results;
CREATE POLICY "Public read match_results" ON public.match_results FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read match_player_logs" ON public.match_player_logs;
CREATE POLICY "Public read match_player_logs" ON public.match_player_logs FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read ml_brackets" ON public.ml_brackets;
CREATE POLICY "Public read ml_brackets" ON public.ml_brackets FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read activity_feed" ON public.activity_feed;
CREATE POLICY "Public read activity_feed" ON public.activity_feed FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read site_settings" ON public.site_settings;
CREATE POLICY "Public read site_settings" ON public.site_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read public documents" ON public.stored_documents;
CREATE POLICY "Public read public documents" ON public.stored_documents
  FOR SELECT USING (category IN ('sk', 'post_image', 'player_photo', 'brand_logo', 'user_avatar'));

-- Supabase Realtime Publication (Anti-Error: abaikan jika FOR ALL TABLES atau sudah terdaftar)
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.seasons; EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.posts; EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.teams; EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.players; EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.match_results; EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.ml_brackets; EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_feed; EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings; EXCEPTION WHEN OTHERS THEN NULL; END $$;

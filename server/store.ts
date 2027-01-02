import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ActivityFeedItem,
  CommitteeRole,
  CommitteeUser,
  DocumentMimeType,
  GameSlug,
  MatchPlayerLog,
  MatchResult,
  MlBracketMatch,
  Player,
  Post,
  Season,
  SiteSettings,
  StoredDocumentMeta,
  Team,
} from '../src/types/database.ts';

export interface StoredCommitteeRecord extends CommitteeUser {
  passwordHash: string;
}

export interface StoredDocumentRecord extends StoredDocumentMeta {
  dataBase64: string;
}

function stripQuotes(val: string | undefined): string {
  const s = val?.trim() ?? '';
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

const supabaseUrl =
  stripQuotes(process.env.SUPABASE_URL) ||
  stripQuotes(process.env.VITE_SUPABASE_URL);
const supabaseServiceKey = stripQuotes(process.env.SUPABASE_SERVICE_ROLE_KEY);

const isValidSupabaseUrl = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(supabaseUrl);
let supabaseInitError: string | null = null;

if (supabaseUrl && !isValidSupabaseUrl) {
  supabaseInitError =
    'Format SUPABASE_URL tidak valid. Gunakan URL Project API seperti https://xxxx.supabase.co (bukan URL dashboard).';
} else if (supabaseUrl && supabaseUrl.includes('supabase.com/dashboard')) {
  supabaseInitError =
    'SUPABASE_URL berisi URL Dashboard Supabase. Ganti dengan Project URL API (https://PROJECT_REF.supabase.co) dari Project Settings -> API.';
}

let supabase: SupabaseClient | null = null;
if (isValidSupabaseUrl && !supabaseInitError && supabaseServiceKey) {
  try {
    supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch (err) {
    supabaseInitError =
      err instanceof Error ? err.message : 'Gagal menginisialisasi klien Supabase.';
    supabase = null;
  }
}

export const isSupabaseConfigured = Boolean(supabase);

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'default',
  siteName: 'Esport Peninjauan',
  webLogoUrl: null,
  webLogoFileId: null,
  faviconUrl: null,
  faviconFileId: null,
  pubgmLogoUrl: null,
  pubgmLogoFileId: null,
  mlLogoUrl: null,
  mlLogoFileId: null,
  ffLogoUrl: null,
  ffLogoFileId: null,
  pubgmBannerUrl: null,
  pubgmBannerFileId: null,
  mlBannerUrl: null,
  mlBannerFileId: null,
  ffBannerUrl: null,
  ffBannerFileId: null,
  whatsappUrl: null,
  youtubeUrl: null,
  tiktokUrl: null,
  facebookUrl: null,
  updatedBy: 'system',
  updatedAt: null,
};

// In-memory store used seamlessly in preview before Supabase Secrets are set
class MemoryStore {
  seasons = new Map<string, Season>();
  committeeAccounts = new Map<string, StoredCommitteeRecord>();
  posts = new Map<string, Post>();
  teams = new Map<string, Team>();
  players = new Map<string, Player>();
  matchResults = new Map<string, MatchResult>();
  matchPlayerLogs = new Map<string, MatchPlayerLog>();
  mlBrackets = new Map<string, MlBracketMatch>();
  activityFeed = new Map<string, ActivityFeedItem>();
  documents = new Map<string, StoredDocumentRecord>();
  siteSettings: SiteSettings = { ...DEFAULT_SITE_SETTINGS };
}

const mem = new MemoryStore();

interface TimedCache<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 20_000;
const SETTINGS_CACHE_TTL_MS = 30_000;
const COMMITTEE_CACHE_TTL_MS = 30_000;
let siteSettingsHasExtendedColumns: boolean | null = null;
let seasonsCache: TimedCache<Season[]> | null = null;
let siteSettingsCache: TimedCache<SiteSettings> | null = null;
const committeeByIdCache = new Map<string, TimedCache<StoredCommitteeRecord>>();
let notificationsCache: TimedCache<
  {
    id: string;
    kind: 'post' | 'match';
    game: GameSlug | 'all';
    title: string;
    subtitle: string;
    createdAt: string | null;
  }[]
> | null = null;

function invalidateSeasonsCache() {
  seasonsCache = null;
}

function invalidateSiteSettingsCache() {
  siteSettingsCache = null;
}

function invalidateNotificationsCache() {
  notificationsCache = null;
}

function invalidateCommitteeCache(id?: string) {
  if (id) {
    committeeByIdCache.delete(id);
  } else {
    committeeByIdCache.clear();
  }
}

function mapSiteSettings(row: Record<string, unknown>): SiteSettings {
  return {
    id: String(row.id ?? 'default'),
    siteName: String(row.site_name ?? 'Esport Peninjauan'),
    webLogoUrl: (row.web_logo_url as string | null) ?? null,
    webLogoFileId: (row.web_logo_file_id as string | null) ?? null,
    faviconUrl: (row.favicon_url as string | null) ?? null,
    faviconFileId: (row.favicon_file_id as string | null) ?? null,
    pubgmLogoUrl: (row.pubgm_logo_url as string | null) ?? null,
    pubgmLogoFileId: (row.pubgm_logo_file_id as string | null) ?? null,
    mlLogoUrl: (row.ml_logo_url as string | null) ?? null,
    mlLogoFileId: (row.ml_logo_file_id as string | null) ?? null,
    ffLogoUrl: (row.ff_logo_url as string | null) ?? null,
    ffLogoFileId: (row.ff_logo_file_id as string | null) ?? null,
    pubgmBannerUrl: (row.pubgm_banner_url as string | null) ?? null,
    pubgmBannerFileId: (row.pubgm_banner_file_id as string | null) ?? null,
    mlBannerUrl: (row.ml_banner_url as string | null) ?? null,
    mlBannerFileId: (row.ml_banner_file_id as string | null) ?? null,
    ffBannerUrl: (row.ff_banner_url as string | null) ?? null,
    ffBannerFileId: (row.ff_banner_file_id as string | null) ?? null,
    whatsappUrl: (row.whatsapp_url as string | null) ?? null,
    youtubeUrl: (row.youtube_url as string | null) ?? null,
    tiktokUrl: (row.tiktok_url as string | null) ?? null,
    facebookUrl: (row.facebook_url as string | null) ?? null,
    updatedBy: String(row.updated_by ?? 'system'),
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

function mapSeason(row: Record<string, unknown>): Season {
  const explicitGame = typeof row.game === 'string' ? row.game.trim().toLowerCase() : '';
  const idLower = String(row.id ?? '').toLowerCase();
  const nameLower = String(row.name ?? '').toLowerCase();
  const inferred =
    explicitGame === 'pubgm' || explicitGame === 'ml' || explicitGame === 'ff'
      ? explicitGame
      : idLower.includes('season_ml_') || nameLower.includes('mobile legends') || nameLower.includes('mlbb')
        ? 'ml'
        : idLower.includes('season_ff_') || nameLower.includes('free fire')
          ? 'ff'
          : 'pubgm';
  const game: GameSlug = inferred;
  return {
    id: String(row.id),
    game,
    name: String(row.name),
    seasonNumber: Number(row.season_number),
    status: row.status as Season['status'],
    prizePool: String(row.prize_pool),
    maxTeamsPerGame: Number(row.max_teams_per_game),
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    skFileId: (row.sk_file_id as string | null) ?? null,
    skFileName: (row.sk_file_name as string | null) ?? null,
    skMimeType: (row.sk_mime_type as Season['skMimeType']) ?? null,
    createdBy: String(row.created_by),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

function mapCommittee(row: Record<string, unknown>): StoredCommitteeRecord {
  return {
    id: String(row.id),
    username: String(row.username),
    email: String(row.email),
    displayName: String(row.display_name),
    passwordHash: String(row.password_hash ?? ''),
    role: row.role as CommitteeRole,
    skReference: String(row.sk_reference ?? 'SK-EP-2026'),
    avatarUrl: (row.avatar_url as string | null) ?? null,
    avatarFileId: (row.avatar_file_id as string | null) ?? null,
    active: Boolean(row.active),
    assignedBy: String(row.assigned_by ?? 'system'),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

function mapPost(row: Record<string, unknown>): Post {
  return {
    id: String(row.id),
    seasonId: String(row.season_id),
    game: row.game as Post['game'],
    title: String(row.title),
    content: String(row.content),
    category: row.category as Post['category'],
    coverImageUrl: (row.cover_image_url as string | null) ?? null,
    coverFileId: (row.cover_file_id as string | null) ?? null,
    pinned: Boolean(row.pinned),
    authorName: String(row.author_name),
    createdBy: String(row.created_by),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

function mapTeam(row: Record<string, unknown>): Team {
  return {
    id: String(row.id),
    seasonId: String(row.season_id),
    game: row.game as GameSlug,
    name: String(row.name),
    shortTag: String(row.short_tag),
    crestUrl: String(row.crest_url),
    status: row.status as Team['status'],
    playerNames: Array.isArray(row.player_names)
      ? (row.player_names as string[])
      : [],
    docFileId: (row.doc_file_id as string | null) ?? null,
    docFileName: (row.doc_file_name as string | null) ?? null,
    docMimeType: (row.doc_mime_type as Team['docMimeType']) ?? null,
    createdBy: String(row.created_by),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

function mapPlayer(row: Record<string, unknown>): Player {
  return {
    id: String(row.id),
    seasonId: String(row.season_id),
    teamId: String(row.team_id),
    teamName: String(row.team_name),
    game: row.game as GameSlug,
    nickname: String(row.nickname),
    inGameId: String(row.in_game_id),
    roleInTeam: String(row.role_in_team),
    photoUrl: (row.photo_url as string | null) ?? null,
    photoFileId: (row.photo_file_id as string | null) ?? null,
    totalKills: Number(row.total_kills ?? 0),
    matchesPlayed: Number(row.matches_played ?? 0),
    createdBy: String(row.created_by),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

function mapMatchResult(row: Record<string, unknown>): MatchResult {
  return {
    id: String(row.id),
    seasonId: String(row.season_id),
    game: row.game as 'pubgm' | 'ff',
    matchNumber: Number(row.match_number),
    mapName: String(row.map_name),
    teamId: String(row.team_id),
    teamName: String(row.team_name),
    placement: Number(row.placement),
    placementPoints: Number(row.placement_points),
    teamKills: Number(row.team_kills),
    totalPoints: Number(row.total_points),
    isWinner: Boolean(row.is_winner),
    status: row.status as MatchResult['status'],
    recordedBy: String(row.recorded_by),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

function mapPlayerLog(row: Record<string, unknown>): MatchPlayerLog {
  return {
    id: String(row.id),
    matchResultId: String(row.match_result_id),
    seasonId: String(row.season_id),
    game: row.game as 'pubgm' | 'ff',
    matchNumber: Number(row.match_number),
    teamId: String(row.team_id),
    playerId: String(row.player_id),
    nickname: String(row.nickname),
    kills: Number(row.kills),
    recordedBy: String(row.recorded_by),
    createdAt: (row.created_at as string | null) ?? null,
  };
}

function mapMlBracket(row: Record<string, unknown>): MlBracketMatch {
  return {
    id: String(row.id),
    seasonId: String(row.season_id),
    stage: row.stage as MlBracketMatch['stage'],
    roundOrder: Number(row.round_order),
    slotIndex: Number(row.slot_index),
    matchLabel: String(row.match_label),
    bestOf: Number(row.best_of) as 1 | 3 | 5 | 7,
    scheduleTime: String(row.schedule_time),
    teamAId: (row.team_a_id as string | null) ?? null,
    teamAName: String(row.team_a_name),
    teamBId: (row.team_b_id as string | null) ?? null,
    teamBName: String(row.team_b_name),
    scoreA: Number(row.score_a ?? 0),
    scoreB: Number(row.score_b ?? 0),
    winnerId: (row.winner_id as string | null) ?? null,
    winnerName: (row.winner_name as string | null) ?? null,
    nextMatchId: (row.next_match_id as string | null) ?? null,
    nextSlot: (row.next_slot as 'A' | 'B' | null) ?? null,
    status: row.status as MlBracketMatch['status'],
    mvpPlayerName: (row.mvp_player_name as string | null) ?? null,
    updatedBy: String(row.updated_by),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.updated_at as string | null) ?? null,
  };
}

function mapFeed(row: Record<string, unknown>): ActivityFeedItem {
  return {
    id: String(row.id),
    seasonId: String(row.season_id),
    game: row.game as ActivityFeedItem['game'],
    title: String(row.title),
    subtitle: String(row.subtitle),
    teamName: String(row.team_name),
    crestUrl: String(row.crest_url),
    status: row.status as ActivityFeedItem['status'],
    actorRoleLabel: String(row.actor_role_label),
    createdBy: String(row.created_by),
    createdAt: (row.created_at as string | null) ?? null,
  };
}

function mapDocument(row: Record<string, unknown>): StoredDocumentRecord {
  return {
    id: String(row.id),
    category: row.category as StoredDocumentMeta['category'],
    game: row.game as StoredDocumentMeta['game'],
    seasonId: String(row.season_id),
    fileName: String(row.file_name),
    mimeType: row.mime_type as DocumentMimeType,
    fileSize: Number(row.file_size),
    dataBase64: String(row.data_base64),
    uploadedBy: String(row.uploaded_by),
    createdAt: (row.created_at as string | null) ?? null,
  };
}

function assertOk(error: { message: string } | null, context: string) {
  if (error) {
    console.error(`[Supabase Error:${context}]`, error.message);
    throw new Error(`Operasi basis data (${context}) gagal.`, { cause: error });
  }
}

export const dbStore = {
  // ---- COMMITTEE AUTH ACCOUNTS ----
  async hasAnySuperAdmin(): Promise<boolean> {
    if (supabase) {
      const { count, error } = await supabase
        .from('committee_accounts')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'super_admin');
      assertOk(error, 'committee_accounts.count');
      return (count ?? 0) > 0;
    }
    return Array.from(mem.committeeAccounts.values()).some(
      (a) => a.role === 'super_admin',
    );
  },

  async findCommitteeByIdentifier(
    identifier: string,
  ): Promise<StoredCommitteeRecord | null> {
    const clean = identifier.trim().toLowerCase();
    if (!clean || !/^[a-z0-9._@+-]{1,160}$/.test(clean)) return null;
    if (supabase) {
      const { data, error } = await supabase
        .from('committee_accounts')
        .select('*')
        .or(`username.eq.${clean},email.eq.${clean}`)
        .limit(1)
        .maybeSingle();
      assertOk(error, 'committee_accounts.findByIdentifier');
      return data ? mapCommittee(data as Record<string, unknown>) : null;
    }
    for (const acc of mem.committeeAccounts.values()) {
      if (acc.username === clean || acc.email === clean) {
        return acc;
      }
    }
    return null;
  },

  async getCommitteeById(id: string): Promise<StoredCommitteeRecord | null> {
    const now = Date.now();
    const cached = committeeByIdCache.get(id);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
    if (supabase) {
      const { data, error } = await supabase
        .from('committee_accounts')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      assertOk(error, 'committee_accounts.get');
      const mapped = data ? mapCommittee(data as Record<string, unknown>) : null;
      if (mapped) {
        committeeByIdCache.set(id, {
          value: mapped,
          expiresAt: now + COMMITTEE_CACHE_TTL_MS,
        });
      }
      return mapped;
    }
    return mem.committeeAccounts.get(id) ?? null;
  },

  async listCommitteeUsers(): Promise<CommitteeUser[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('committee_accounts')
        .select('*')
        .order('created_at', { ascending: false });
      assertOk(error, 'committee_accounts.list');
      return (data ?? []).map((r) => {
        const mapped = mapCommittee(r as Record<string, unknown>);
        const { passwordHash: _ignored, ...pub } = mapped;
        return pub;
      });
    }
    return Array.from(mem.committeeAccounts.values())
      .map(({ passwordHash: _ignored, ...pub }) => pub)
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  },

  async upsertCommitteeAccount(record: StoredCommitteeRecord): Promise<void> {
    const now = new Date().toISOString();
    invalidateCommitteeCache(record.id);
    const full: StoredCommitteeRecord = {
      ...record,
      createdAt: record.createdAt ?? now,
      updatedAt: now,
    };
    if (supabase) {
      const baseRow = {
        id: full.id,
        username: full.username,
        email: full.email,
        display_name: full.displayName,
        password_hash: full.passwordHash,
        role: full.role,
        sk_reference: full.skReference,
        active: full.active,
        assigned_by: full.assignedBy,
        created_at: full.createdAt,
        updated_at: full.updatedAt,
      };
      const { error } = await supabase.from('committee_accounts').upsert({
        ...baseRow,
        avatar_url: full.avatarUrl ?? null,
        avatar_file_id: full.avatarFileId ?? null,
      });
      if (error && error.message.toLowerCase().includes('avatar_')) {
        const { error: fallbackErr } = await supabase
          .from('committee_accounts')
          .upsert(baseRow);
        assertOk(fallbackErr, 'committee_accounts.upsert');
        return;
      }
      assertOk(error, 'committee_accounts.upsert');
      return;
    }
    mem.committeeAccounts.set(full.id, full);
  },

  async updateCommitteeProfile(
    id: string,
    patch: Partial<{
      username: string;
      email: string;
      displayName: string;
      passwordHash: string;
      role: CommitteeRole;
      skReference: string;
      active: boolean;
      assignedBy: string;
      avatarUrl: string | null;
      avatarFileId: string | null;
    }>,
  ): Promise<StoredCommitteeRecord | null> {
    const now = new Date().toISOString();
    invalidateCommitteeCache(id);
    if (supabase) {
      const dbPatch: Record<string, unknown> = { updated_at: now };
      if (patch.username !== undefined) dbPatch.username = patch.username;
      if (patch.email !== undefined) dbPatch.email = patch.email;
      if (patch.displayName !== undefined) dbPatch.display_name = patch.displayName;
      if (patch.passwordHash !== undefined) dbPatch.password_hash = patch.passwordHash;
      if (patch.role !== undefined) dbPatch.role = patch.role;
      if (patch.skReference !== undefined) dbPatch.sk_reference = patch.skReference;
      if (patch.active !== undefined) dbPatch.active = patch.active;
      if (patch.assignedBy !== undefined) dbPatch.assigned_by = patch.assignedBy;
      if (patch.avatarUrl !== undefined) dbPatch.avatar_url = patch.avatarUrl;
      if (patch.avatarFileId !== undefined) dbPatch.avatar_file_id = patch.avatarFileId;

      const { data, error } = await supabase
        .from('committee_accounts')
        .update(dbPatch)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error && error.message.toLowerCase().includes('avatar_')) {
        const safePatch = { ...dbPatch };
        delete safePatch.avatar_url;
        delete safePatch.avatar_file_id;
        if (Object.keys(safePatch).length > 1) {
          const { data: fbData, error: fbErr } = await supabase
            .from('committee_accounts')
            .update(safePatch)
            .eq('id', id)
            .select('*')
            .maybeSingle();
          assertOk(fbErr, 'committee_accounts.updateProfile');
          return fbData ? mapCommittee(fbData as Record<string, unknown>) : null;
        }
        return this.getCommitteeById(id);
      }

      assertOk(error, 'committee_accounts.updateProfile');
      return data ? mapCommittee(data as Record<string, unknown>) : null;
    }

    const existing = mem.committeeAccounts.get(id);
    if (!existing) return null;
    const updated: StoredCommitteeRecord = {
      ...existing,
      ...patch,
      updatedAt: now,
    };
    mem.committeeAccounts.set(id, updated);
    return updated;
  },

  async toggleCommitteeActive(
    id: string,
    active: boolean,
    assignedBy: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    invalidateCommitteeCache(id);
    if (supabase) {
      const { error } = await supabase
        .from('committee_accounts')
        .update({ active, assigned_by: assignedBy, updated_at: now })
        .eq('id', id);
      assertOk(error, 'committee_accounts.toggle');
      return;
    }
    const existing = mem.committeeAccounts.get(id);
    if (existing) {
      mem.committeeAccounts.set(id, {
        ...existing,
        active,
        assignedBy,
        updatedAt: now,
      });
    }
  },

  // ---- SEASONS ----
  async listSeasons(): Promise<Season[]> {
    const now = Date.now();
    if (seasonsCache && seasonsCache.expiresAt > now) {
      return seasonsCache.value;
    }
    const sortSeasons = (list: Season[]): Season[] =>
      [...list].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'ACTIVE' ? -1 : 1;
        const aTime = a.updatedAt ?? a.createdAt ?? '';
        const bTime = b.updatedAt ?? b.createdAt ?? '';
        if (bTime !== aTime) return bTime.localeCompare(aTime);
        return b.seasonNumber - a.seasonNumber;
      });
    if (supabase) {
      const { data, error } = await supabase
        .from('seasons')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(40);
      assertOk(error, 'seasons.list');
      const result = sortSeasons(
        (data ?? []).map((r) => mapSeason(r as Record<string, unknown>)),
      );
      seasonsCache = { value: result, expiresAt: now + CACHE_TTL_MS };
      return result;
    }
    const result = sortSeasons(Array.from(mem.seasons.values()));
    seasonsCache = { value: result, expiresAt: now + CACHE_TTL_MS };
    return result;
  },

  async getSeason(id: string): Promise<Season | null> {
    if (supabase) {
      const { data, error } = await supabase
        .from('seasons')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      assertOk(error, 'seasons.get');
      return data ? mapSeason(data as Record<string, unknown>) : null;
    }
    return mem.seasons.get(id) ?? null;
  },

  async createSeason(season: Season): Promise<Season> {
    const now = new Date().toISOString();
    invalidateSeasonsCache();
    const targetGame: GameSlug =
      season.game === 'pubgm' || season.game === 'ml' || season.game === 'ff'
        ? season.game
        : 'pubgm';
    const created: Season = {
      ...season,
      game: targetGame,
      createdAt: now,
      updatedAt: now,
    };

    if (supabase) {
      if (season.status === 'ACTIVE') {
        const { error: archErr } = await supabase
          .from('seasons')
          .update({ status: 'ARCHIVED', updated_at: now })
          .eq('status', 'ACTIVE')
          .eq('game', targetGame);
        if (archErr && archErr.message.toLowerCase().includes('game')) {
          console.warn('[seasons.archive fallback] Kolom game belum dimigrasi di Supabase.');
          const { error: fbArchErr } = await supabase
            .from('seasons')
            .update({ status: 'ARCHIVED', updated_at: now })
            .eq('status', 'ACTIVE');
          assertOk(fbArchErr, 'seasons.archive');
        } else {
          assertOk(archErr, 'seasons.archive');
        }
      }
      const baseRow = {
        id: season.id,
        name: season.name,
        season_number: season.seasonNumber,
        status: season.status,
        prize_pool: season.prizePool,
        max_teams_per_game: season.maxTeamsPerGame,
        start_date: season.startDate,
        end_date: season.endDate,
        sk_file_id: season.skFileId ?? null,
        sk_file_name: season.skFileName ?? null,
        sk_mime_type: season.skMimeType ?? null,
        created_by: season.createdBy,
        created_at: now,
        updated_at: now,
      };
      const { error } = await supabase.from('seasons').insert({
        ...baseRow,
        game: targetGame,
      });
      if (error && error.message.toLowerCase().includes('game')) {
        console.warn('[seasons.insert fallback] Kolom game belum dimigrasi di Supabase.');
        const { error: fbErr } = await supabase.from('seasons').insert(baseRow);
        assertOk(fbErr, 'seasons.insert');
        return created;
      }
      assertOk(error, 'seasons.insert');
      return created;
    }
    if (season.status === 'ACTIVE') {
      for (const [key, s] of mem.seasons.entries()) {
        if (s.status === 'ACTIVE' && (s.game ?? 'pubgm') === targetGame) {
          mem.seasons.set(key, { ...s, status: 'ARCHIVED', updatedAt: now });
        }
      }
    }
    mem.seasons.set(season.id, created);
    return created;
  },

  async updateSeason(
    id: string,
    patch: Partial<{
      game: GameSlug;
      name: string;
      seasonNumber: number;
      prizePool: string;
      maxTeamsPerGame: number;
      startDate: string;
      endDate: string;
      status: 'ACTIVE' | 'ARCHIVED';
      skFileId: string | null;
      skFileName: string | null;
      skMimeType: 'image/jpeg' | 'image/png' | 'application/pdf' | null;
    }>,
  ): Promise<Season | null> {
    const now = new Date().toISOString();
    invalidateSeasonsCache();
    if (supabase) {
      const targetSeason = await this.getSeason(id);
      if (!targetSeason) return null;
      const targetGame: GameSlug = patch.game ?? targetSeason.game ?? 'pubgm';

      if (patch.status === 'ACTIVE') {
        const { error: archErr } = await supabase
          .from('seasons')
          .update({ status: 'ARCHIVED', updated_at: now })
          .eq('status', 'ACTIVE')
          .eq('game', targetGame)
          .neq('id', id);
        if (archErr && archErr.message.toLowerCase().includes('game')) {
          const { error: fbArchErr } = await supabase
            .from('seasons')
            .update({ status: 'ARCHIVED', updated_at: now })
            .eq('status', 'ACTIVE')
            .neq('id', id);
          assertOk(fbArchErr, 'seasons.archiveOthers');
        } else {
          assertOk(archErr, 'seasons.archiveOthers');
        }
      }
      const dbPatch: Record<string, unknown> = { updated_at: now };
      if (patch.game !== undefined) dbPatch.game = patch.game;
      if (patch.name !== undefined) dbPatch.name = patch.name;
      if (patch.seasonNumber !== undefined) dbPatch.season_number = patch.seasonNumber;
      if (patch.prizePool !== undefined) dbPatch.prize_pool = patch.prizePool;
      if (patch.maxTeamsPerGame !== undefined) dbPatch.max_teams_per_game = patch.maxTeamsPerGame;
      if (patch.startDate !== undefined) dbPatch.start_date = patch.startDate;
      if (patch.endDate !== undefined) dbPatch.end_date = patch.endDate;
      if (patch.status !== undefined) dbPatch.status = patch.status;
      if (patch.skFileId !== undefined) dbPatch.sk_file_id = patch.skFileId;
      if (patch.skFileName !== undefined) dbPatch.sk_file_name = patch.skFileName;
      if (patch.skMimeType !== undefined) dbPatch.sk_mime_type = patch.skMimeType;

      const { data, error } = await supabase
        .from('seasons')
        .update(dbPatch)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error && error.message.toLowerCase().includes('game')) {
        const fbPatch = { ...dbPatch };
        delete fbPatch.game;
        const { data: fbData, error: fbErr } = await supabase
          .from('seasons')
          .update(fbPatch)
          .eq('id', id)
          .select('*')
          .maybeSingle();
        assertOk(fbErr, 'seasons.update');
        return fbData ? mapSeason(fbData as Record<string, unknown>) : null;
      }
      assertOk(error, 'seasons.update');
      return data ? mapSeason(data as Record<string, unknown>) : null;
    }

    const existing = mem.seasons.get(id);
    if (!existing) return null;
    const targetGame: GameSlug = patch.game ?? existing.game ?? 'pubgm';
    if (patch.status === 'ACTIVE') {
      for (const [key, s] of mem.seasons.entries()) {
        if (key !== id && s.status === 'ACTIVE' && (s.game ?? 'pubgm') === targetGame) {
          mem.seasons.set(key, { ...s, status: 'ARCHIVED', updatedAt: now });
        }
      }
    }
    const updated: Season = { ...existing, ...patch, updatedAt: now };
    mem.seasons.set(id, updated);
    return updated;
  },

  async deleteSeason(id: string): Promise<void> {
    invalidateSeasonsCache();
    if (supabase) {
      const { error } = await supabase.from('seasons').delete().eq('id', id);
      assertOk(error, 'seasons.delete');
      return;
    }
    mem.seasons.delete(id);
  },

  // ---- POSTS ----
  async listPosts(seasonId: string): Promise<Post[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .eq('season_id', seasonId)
        .limit(40);
      assertOk(error, 'posts.list');
      return (data ?? [])
        .map((r) => mapPost(r as Record<string, unknown>))
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
        });
    }
    return Array.from(mem.posts.values())
      .filter((p) => p.seasonId === seasonId)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.createdAt ?? '').localeCompare(a.createdAt ?? '');
      });
  },

  async createPost(post: Post): Promise<void> {
    const now = new Date().toISOString();
    invalidateNotificationsCache();
    if (supabase) {
      const { error } = await supabase.from('posts').insert({
        id: post.id,
        season_id: post.seasonId,
        game: post.game,
        title: post.title,
        content: post.content,
        category: post.category,
        cover_image_url: post.coverImageUrl ?? null,
        cover_file_id: post.coverFileId ?? null,
        pinned: post.pinned,
        author_name: post.authorName,
        created_by: post.createdBy,
        created_at: now,
        updated_at: now,
      });
      assertOk(error, 'posts.insert');
      return;
    }
    mem.posts.set(post.id, { ...post, createdAt: now, updatedAt: now });
  },

  async updatePostPinned(id: string, pinned: boolean): Promise<void> {
    const now = new Date().toISOString();
    invalidateNotificationsCache();
    if (supabase) {
      const { error } = await supabase
        .from('posts')
        .update({ pinned, updated_at: now })
        .eq('id', id);
      assertOk(error, 'posts.update');
      return;
    }
    const existing = mem.posts.get(id);
    if (existing) {
      mem.posts.set(id, { ...existing, pinned, updatedAt: now });
    }
  },

  async deletePost(id: string): Promise<void> {
    invalidateNotificationsCache();
    if (supabase) {
      const { error } = await supabase.from('posts').delete().eq('id', id);
      assertOk(error, 'posts.delete');
      return;
    }
    mem.posts.delete(id);
  },

  // ---- TEAMS & PLAYERS ----
  async listTeams(seasonId: string, game?: GameSlug): Promise<Team[]> {
    if (supabase) {
      let query = supabase.from('teams').select('*').eq('season_id', seasonId);
      if (game) query = query.eq('game', game);
      const { data, error } = await query.limit(128);
      assertOk(error, 'teams.list');
      return (data ?? []).map((r) => mapTeam(r as Record<string, unknown>));
    }
    return Array.from(mem.teams.values()).filter(
      (t) => t.seasonId === seasonId && (!game || t.game === game),
    );
  },

  async getTeam(id: string): Promise<Team | null> {
    if (supabase) {
      const { data, error } = await supabase
        .from('teams')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      assertOk(error, 'teams.get');
      return data ? mapTeam(data as Record<string, unknown>) : null;
    }
    return mem.teams.get(id) ?? null;
  },

  async createTeamWithPlayers(
    team: Team,
    rosterPlayers: Player[],
    feedItem: ActivityFeedItem,
  ): Promise<{ team: Team; players: Player[]; feedItem: ActivityFeedItem }> {
    const now = new Date().toISOString();
    const createdTeam: Team = { ...team, createdAt: now, updatedAt: now };
    const createdPlayers: Player[] = rosterPlayers.map((p) => ({
      ...p,
      createdAt: now,
      updatedAt: now,
    }));
    const createdFeed: ActivityFeedItem = { ...feedItem, createdAt: now };

    if (supabase) {
      const feedPromise = this.addActivityFeed(feedItem);
      const { error: tErr } = await supabase.from('teams').insert({
        id: team.id,
        season_id: team.seasonId,
        game: team.game,
        name: team.name,
        short_tag: team.shortTag,
        crest_url: team.crestUrl,
        status: team.status,
        player_names: team.playerNames,
        doc_file_id: team.docFileId ?? null,
        doc_file_name: team.docFileName ?? null,
        doc_mime_type: team.docMimeType ?? null,
        created_by: team.createdBy,
        created_at: now,
        updated_at: now,
      });
      assertOk(tErr, 'teams.insert');

      const followUps: Promise<unknown>[] = [feedPromise];
      if (rosterPlayers.length > 0) {
        followUps.push(
          (async () => {
            const { error: pErr } = await supabase.from('players').insert(
              rosterPlayers.map((p) => ({
                id: p.id,
                season_id: p.seasonId,
                team_id: p.teamId,
                team_name: p.teamName,
                game: p.game,
                nickname: p.nickname,
                in_game_id: p.inGameId,
                role_in_team: p.roleInTeam,
                photo_url: p.photoUrl ?? null,
                photo_file_id: p.photoFileId ?? null,
                total_kills: p.totalKills,
                matches_played: p.matchesPlayed,
                created_by: p.createdBy,
                created_at: now,
                updated_at: now,
              })),
            );
            assertOk(pErr, 'players.insert');
          })(),
        );
      }
      await Promise.all(followUps);
      return { team: createdTeam, players: createdPlayers, feedItem: createdFeed };
    }

    mem.teams.set(team.id, createdTeam);
    for (const p of createdPlayers) {
      mem.players.set(p.id, p);
    }
    mem.activityFeed.set(feedItem.id, createdFeed);
    return { team: createdTeam, players: createdPlayers, feedItem: createdFeed };
  },

  async updateTeam(
    teamId: string,
    patch: {
      status?: 'VERIFIED' | 'PENDING';
      crestUrl?: string;
      docFileId?: string | null;
      docFileName?: string | null;
      docMimeType?: 'application/pdf' | 'image/jpeg' | 'image/png' | null;
    },
  ): Promise<Team | null> {
    const now = new Date().toISOString();
    if (supabase) {
      const updates: Record<string, unknown> = { updated_at: now };
      if (patch.status !== undefined) updates.status = patch.status;
      if (patch.crestUrl !== undefined) updates.crest_url = patch.crestUrl;
      if (patch.docFileId !== undefined) updates.doc_file_id = patch.docFileId;
      if (patch.docFileName !== undefined) updates.doc_file_name = patch.docFileName;
      if (patch.docMimeType !== undefined) updates.doc_mime_type = patch.docMimeType;

      const { data, error } = await supabase
        .from('teams')
        .update(updates)
        .eq('id', teamId)
        .select('*')
        .maybeSingle();
      assertOk(error, 'teams.update');
      return data ? mapTeam(data as Record<string, unknown>) : null;
    }

    const existing = mem.teams.get(teamId);
    if (!existing) return null;
    const next: Team = {
      ...existing,
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.crestUrl !== undefined ? { crestUrl: patch.crestUrl } : {}),
      ...(patch.docFileId !== undefined ? { docFileId: patch.docFileId } : {}),
      ...(patch.docFileName !== undefined ? { docFileName: patch.docFileName } : {}),
      ...(patch.docMimeType !== undefined ? { docMimeType: patch.docMimeType } : {}),
      updatedAt: now,
    };
    mem.teams.set(teamId, next);
    return next;
  },

  async bulkVerifyTeams(teamIds: string[]): Promise<string[]> {
    const uniqueIds = Array.from(new Set(teamIds.filter(Boolean)));
    if (uniqueIds.length === 0) return [];
    const now = new Date().toISOString();

    if (supabase) {
      const { data, error } = await supabase
        .from('teams')
        .update({ status: 'VERIFIED', updated_at: now })
        .in('id', uniqueIds)
        .select('id');
      assertOk(error, 'teams.bulkVerify');
      return (data ?? []).map((row) => String((row as { id: unknown }).id));
    }

    const updated: string[] = [];
    for (const id of uniqueIds) {
      const existing = mem.teams.get(id);
      if (existing) {
        mem.teams.set(id, { ...existing, status: 'VERIFIED', updatedAt: now });
        updated.push(id);
      }
    }
    return updated;
  },

  async deleteTeam(teamId: string): Promise<void> {
    if (supabase) {
      const { error } = await supabase.from('teams').delete().eq('id', teamId);
      assertOk(error, 'teams.delete');
      return;
    }
    mem.teams.delete(teamId);
    for (const [id, pl] of mem.players.entries()) {
      if (pl.teamId === teamId) mem.players.delete(id);
    }
  },

  async listPlayers(seasonId: string, game?: GameSlug): Promise<Player[]> {
    if (supabase) {
      let query = supabase.from('players').select('*').eq('season_id', seasonId);
      if (game) query = query.eq('game', game);
      const { data, error } = await query.limit(300);
      assertOk(error, 'players.list');
      return (data ?? []).map((r) => mapPlayer(r as Record<string, unknown>));
    }
    return Array.from(mem.players.values()).filter(
      (p) => p.seasonId === seasonId && (!game || p.game === game),
    );
  },

  async listTeamPlayers(teamId: string): Promise<Player[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('players')
        .select('*')
        .eq('team_id', teamId)
        .limit(12);
      assertOk(error, 'players.listByTeam');
      return (data ?? []).map((r) => mapPlayer(r as Record<string, unknown>));
    }
    return Array.from(mem.players.values()).filter((p) => p.teamId === teamId);
  },

  async getPlayer(id: string): Promise<Player | null> {
    if (supabase) {
      const { data, error } = await supabase
        .from('players')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      assertOk(error, 'players.get');
      return data ? mapPlayer(data as Record<string, unknown>) : null;
    }
    return mem.players.get(id) ?? null;
  },

  async updatePlayerPhoto(
    playerId: string,
    photoUrl: string | null,
    photoFileId: string | null,
  ): Promise<void> {
    const now = new Date().toISOString();
    if (supabase) {
      const { error } = await supabase
        .from('players')
        .update({
          photo_url: photoUrl,
          photo_file_id: photoFileId,
          updated_at: now,
        })
        .eq('id', playerId);
      assertOk(error, 'players.updatePhoto');
      return;
    }
    const existing = mem.players.get(playerId);
    if (existing) {
      mem.players.set(playerId, {
        ...existing,
        photoUrl,
        photoFileId,
        updatedAt: now,
      });
    }
  },

  async createPlayer(player: Player): Promise<{ player: Player; team: Team | null }> {
    const now = new Date().toISOString();
    const created: Player = { ...player, createdAt: now, updatedAt: now };

    if (supabase) {
      const { data: teamRow, error: tReadErr } = await supabase
        .from('teams')
        .select('*')
        .eq('id', player.teamId)
        .maybeSingle();
      assertOk(tReadErr, 'teams.readForNewPlayer');

      const { error: pErr } = await supabase.from('players').insert({
        id: created.id,
        season_id: created.seasonId,
        team_id: created.teamId,
        team_name: created.teamName,
        game: created.game,
        nickname: created.nickname,
        in_game_id: created.inGameId,
        role_in_team: created.roleInTeam,
        photo_url: created.photoUrl ?? null,
        photo_file_id: created.photoFileId ?? null,
        total_kills: created.totalKills,
        matches_played: created.matchesPlayed,
        created_by: created.createdBy,
        created_at: now,
        updated_at: now,
      });
      assertOk(pErr, 'players.insertSingle');

      let updatedTeam: Team | null = null;
      if (teamRow) {
        const mapped = mapTeam(teamRow as Record<string, unknown>);
        const nextNames = mapped.playerNames.includes(created.nickname)
          ? mapped.playerNames
          : [...mapped.playerNames, created.nickname];
        const { data: tUpd, error: tUpdErr } = await supabase
          .from('teams')
          .update({ player_names: nextNames, updated_at: now })
          .eq('id', mapped.id)
          .select('*')
          .maybeSingle();
        assertOk(tUpdErr, 'teams.syncNamesOnAdd');
        updatedTeam = tUpd ? mapTeam(tUpd as Record<string, unknown>) : { ...mapped, playerNames: nextNames };
      }
      return { player: created, team: updatedTeam };
    }

    mem.players.set(created.id, created);
    const parentTeam = mem.teams.get(created.teamId) ?? null;
    let updatedTeam: Team | null = null;
    if (parentTeam) {
      const nextNames = parentTeam.playerNames.includes(created.nickname)
        ? parentTeam.playerNames
        : [...parentTeam.playerNames, created.nickname];
      updatedTeam = { ...parentTeam, playerNames: nextNames, updatedAt: now };
      mem.teams.set(parentTeam.id, updatedTeam);
    }
    return { player: created, team: updatedTeam };
  },

  async updatePlayer(
    playerId: string,
    patch: {
      teamId?: string;
      teamName?: string;
      nickname?: string;
      inGameId?: string;
      roleInTeam?: string;
    },
  ): Promise<{ player: Player; oldTeam?: Team | null; newTeam?: Team | null } | null> {
    const now = new Date().toISOString();
    if (supabase) {
      const existing = await this.getPlayer(playerId);
      if (!existing) return null;

      const dbPatch: Record<string, unknown> = { updated_at: now };
      if (patch.teamId !== undefined) dbPatch.team_id = patch.teamId;
      if (patch.teamName !== undefined) dbPatch.team_name = patch.teamName;
      if (patch.nickname !== undefined) dbPatch.nickname = patch.nickname;
      if (patch.inGameId !== undefined) dbPatch.in_game_id = patch.inGameId;
      if (patch.roleInTeam !== undefined) dbPatch.role_in_team = patch.roleInTeam;

      const { data, error } = await supabase
        .from('players')
        .update(dbPatch)
        .eq('id', playerId)
        .select('*')
        .maybeSingle();
      assertOk(error, 'players.update');
      if (!data) return null;
      const updatedPlayer = mapPlayer(data as Record<string, unknown>);

      let oldTeam: Team | null | undefined;
      let newTeam: Team | null | undefined;

      const teamChanged = patch.teamId !== undefined && patch.teamId !== existing.teamId;
      const nameChanged = patch.nickname !== undefined && patch.nickname !== existing.nickname;

      if (teamChanged) {
        const [oldTeamRow, newTeamRow] = await Promise.all([
          this.getTeam(existing.teamId),
          this.getTeam(patch.teamId!),
        ]);
        if (oldTeamRow) {
          const nextOldNames = oldTeamRow.playerNames.filter((n) => n !== existing.nickname);
          const { data: oUpd } = await supabase
            .from('teams')
            .update({ player_names: nextOldNames, updated_at: now })
            .eq('id', oldTeamRow.id)
            .select('*')
            .maybeSingle();
          oldTeam = oUpd ? mapTeam(oUpd as Record<string, unknown>) : { ...oldTeamRow, playerNames: nextOldNames };
        }
        if (newTeamRow) {
          const nextNewNames = newTeamRow.playerNames.includes(updatedPlayer.nickname)
            ? newTeamRow.playerNames
            : [...newTeamRow.playerNames, updatedPlayer.nickname];
          const { data: nUpd } = await supabase
            .from('teams')
            .update({ player_names: nextNewNames, updated_at: now })
            .eq('id', newTeamRow.id)
            .select('*')
            .maybeSingle();
          newTeam = nUpd ? mapTeam(nUpd as Record<string, unknown>) : { ...newTeamRow, playerNames: nextNewNames };
        }
      } else if (nameChanged) {
        const currTeam = await this.getTeam(existing.teamId);
        if (currTeam) {
          const nextNames = currTeam.playerNames.map((n) =>
            n === existing.nickname ? updatedPlayer.nickname : n,
          );
          const { data: cUpd } = await supabase
            .from('teams')
            .update({ player_names: nextNames, updated_at: now })
            .eq('id', currTeam.id)
            .select('*')
            .maybeSingle();
          newTeam = cUpd ? mapTeam(cUpd as Record<string, unknown>) : { ...currTeam, playerNames: nextNames };
        }
      }

      return { player: updatedPlayer, oldTeam, newTeam };
    }

    const existing = mem.players.get(playerId);
    if (!existing) return null;
    const updatedPlayer: Player = {
      ...existing,
      ...(patch.teamId !== undefined ? { teamId: patch.teamId } : {}),
      ...(patch.teamName !== undefined ? { teamName: patch.teamName } : {}),
      ...(patch.nickname !== undefined ? { nickname: patch.nickname } : {}),
      ...(patch.inGameId !== undefined ? { inGameId: patch.inGameId } : {}),
      ...(patch.roleInTeam !== undefined ? { roleInTeam: patch.roleInTeam } : {}),
      updatedAt: now,
    };
    mem.players.set(playerId, updatedPlayer);

    let oldTeam: Team | null | undefined;
    let newTeam: Team | null | undefined;
    if (patch.teamId !== undefined && patch.teamId !== existing.teamId) {
      const ot = mem.teams.get(existing.teamId);
      if (ot) {
        oldTeam = { ...ot, playerNames: ot.playerNames.filter((n) => n !== existing.nickname), updatedAt: now };
        mem.teams.set(ot.id, oldTeam);
      }
      const nt = mem.teams.get(patch.teamId);
      if (nt) {
        const nextNames = nt.playerNames.includes(updatedPlayer.nickname)
          ? nt.playerNames
          : [...nt.playerNames, updatedPlayer.nickname];
        newTeam = { ...nt, playerNames: nextNames, updatedAt: now };
        mem.teams.set(nt.id, newTeam);
      }
    }
    return { player: updatedPlayer, oldTeam, newTeam };
  },

  // ---- MATCH RESULTS & LOGS ----
  async listMatchResults(
    seasonId: string,
    game: 'pubgm' | 'ff',
  ): Promise<MatchResult[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('match_results')
        .select('*')
        .eq('season_id', seasonId)
        .eq('game', game)
        .limit(300);
      assertOk(error, 'match_results.list');
      return (data ?? []).map((r) =>
        mapMatchResult(r as Record<string, unknown>),
      );
    }
    return Array.from(mem.matchResults.values()).filter(
      (r) => r.seasonId === seasonId && r.game === game,
    );
  },

  async listMatchPlayerLogs(
    seasonId: string,
    game: 'pubgm' | 'ff',
  ): Promise<MatchPlayerLog[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('match_player_logs')
        .select('*')
        .eq('season_id', seasonId)
        .eq('game', game)
        .limit(500);
      assertOk(error, 'match_player_logs.list');
      return (data ?? []).map((r) => mapPlayerLog(r as Record<string, unknown>));
    }
    return Array.from(mem.matchPlayerLogs.values()).filter(
      (l) => l.seasonId === seasonId && l.game === game,
    );
  },

  async getMatchResult(id: string): Promise<MatchResult | null> {
    if (supabase) {
      const { data, error } = await supabase
        .from('match_results')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      assertOk(error, 'match_results.get');
      return data ? mapMatchResult(data as Record<string, unknown>) : null;
    }
    return mem.matchResults.get(id) ?? null;
  },

  async findDuplicateMatchResult(
    seasonId: string,
    game: 'pubgm' | 'ff',
    matchNumber: number,
    teamId: string,
  ): Promise<MatchResult | null> {
    if (supabase) {
      const { data, error } = await supabase
        .from('match_results')
        .select('*')
        .eq('season_id', seasonId)
        .eq('game', game)
        .eq('match_number', matchNumber)
        .eq('team_id', teamId)
        .limit(1)
        .maybeSingle();
      assertOk(error, 'match_results.findDuplicate');
      return data ? mapMatchResult(data as Record<string, unknown>) : null;
    }
    for (const r of mem.matchResults.values()) {
      if (
        r.seasonId === seasonId &&
        r.game === game &&
        r.matchNumber === matchNumber &&
        r.teamId === teamId
      ) {
        return r;
      }
    }
    return null;
  },

  async findDuplicateMatchPlacement(
    seasonId: string,
    game: 'pubgm' | 'ff',
    matchNumber: number,
    placement: number,
  ): Promise<MatchResult | null> {
    if (supabase) {
      const { data, error } = await supabase
        .from('match_results')
        .select('*')
        .eq('season_id', seasonId)
        .eq('game', game)
        .eq('match_number', matchNumber)
        .eq('placement', placement)
        .limit(1)
        .maybeSingle();
      assertOk(error, 'match_results.findDuplicatePlacement');
      return data ? mapMatchResult(data as Record<string, unknown>) : null;
    }
    for (const r of mem.matchResults.values()) {
      if (
        r.seasonId === seasonId &&
        r.game === game &&
        r.matchNumber === matchNumber &&
        r.placement === placement
      ) {
        return r;
      }
    }
    return null;
  },

  async createMatchResultWithLogs(
    result: MatchResult,
    logs: MatchPlayerLog[],
    feedItem: ActivityFeedItem,
  ): Promise<{
    result: MatchResult;
    logs: MatchPlayerLog[];
    feedItem: ActivityFeedItem;
  }> {
    const now = new Date().toISOString();
    const createdResult: MatchResult = { ...result, createdAt: now, updatedAt: now };
    const createdLogs: MatchPlayerLog[] = logs.map((l) => ({ ...l, createdAt: now }));
    const createdFeed: ActivityFeedItem = { ...feedItem, createdAt: now };

    if (supabase) {
      const playerIds = logs.map((l) => l.playerId);

      const [{ error: rErr }, playersReadRes] = await Promise.all([
        supabase.from('match_results').insert({
          id: result.id,
          season_id: result.seasonId,
          game: result.game,
          match_number: result.matchNumber,
          map_name: result.mapName,
          team_id: result.teamId,
          team_name: result.teamName,
          placement: result.placement,
          placement_points: result.placementPoints,
          team_kills: result.teamKills,
          total_points: result.totalPoints,
          is_winner: result.isWinner,
          status: result.status,
          recorded_by: result.recordedBy,
          created_at: now,
          updated_at: now,
        }),
        playerIds.length > 0
          ? supabase
              .from('players')
              .select('id, total_kills, matches_played')
              .in('id', playerIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      assertOk(rErr, 'match_results.insert');
      assertOk(playersReadRes.error, 'players.batchReadForKills');

      const playerMap = new Map<string, { totalKills: number; matchesPlayed: number }>();
      for (const row of playersReadRes.data ?? []) {
        const r = row as Record<string, unknown>;
        playerMap.set(String(r.id), {
          totalKills: Number(r.total_kills ?? 0),
          matchesPlayed: Number(r.matches_played ?? 0),
        });
      }

      const parallelWrites: Promise<unknown>[] = [this.addActivityFeed(feedItem)];

      if (logs.length > 0) {
        parallelWrites.push(
          (async () => {
            const { error: lErr } = await supabase.from('match_player_logs').insert(
              logs.map((l) => ({
                id: l.id,
                match_result_id: l.matchResultId,
                season_id: l.seasonId,
                game: l.game,
                match_number: l.matchNumber,
                team_id: l.teamId,
                player_id: l.playerId,
                nickname: l.nickname,
                kills: l.kills,
                recorded_by: l.recordedBy,
                created_at: now,
              })),
            );
            assertOk(lErr, 'match_player_logs.insert');
          })(),
        );

        for (const l of logs) {
          const current = playerMap.get(l.playerId);
          if (!current) continue;
          parallelWrites.push(
            (async () => {
              const { error: pErr } = await supabase
                .from('players')
                .update({
                  total_kills: current.totalKills + l.kills,
                  matches_played: current.matchesPlayed + 1,
                  updated_at: now,
                })
                .eq('id', l.playerId);
              assertOk(pErr, 'players.incrementKills');
            })(),
          );
        }
      }

      await Promise.all(parallelWrites);
      return { result: createdResult, logs: createdLogs, feedItem: createdFeed };
    }

    mem.matchResults.set(result.id, createdResult);
    for (const l of createdLogs) {
      mem.matchPlayerLogs.set(l.id, l);
      const pl = mem.players.get(l.playerId);
      if (pl) {
        mem.players.set(pl.id, {
          ...pl,
          totalKills: pl.totalKills + l.kills,
          matchesPlayed: pl.matchesPlayed + 1,
          updatedAt: now,
        });
      }
    }
    mem.activityFeed.set(feedItem.id, createdFeed);
    return { result: createdResult, logs: createdLogs, feedItem: createdFeed };
  },

  async deleteMatchResult(resultId: string): Promise<void> {
    const now = new Date().toISOString();
    invalidateNotificationsCache();
    if (supabase) {
      const { data: logRows, error: logReadErr } = await supabase
        .from('match_player_logs')
        .select('*')
        .eq('match_result_id', resultId);
      assertOk(logReadErr, 'match_player_logs.readForDelete');

      const parsedLogs = (logRows ?? []).map((raw) =>
        mapPlayerLog(raw as Record<string, unknown>),
      );

      let playerMap = new Map<string, { totalKills: number; matchesPlayed: number }>();
      if (parsedLogs.length > 0) {
        const playerIds = parsedLogs.map((l) => l.playerId);
        const { data: playerRows } = await supabase
          .from('players')
          .select('id, total_kills, matches_played')
          .in('id', playerIds);
        for (const row of playerRows ?? []) {
          const r = row as Record<string, unknown>;
          playerMap.set(String(r.id), {
            totalKills: Number(r.total_kills ?? 0),
            matchesPlayed: Number(r.matches_played ?? 0),
          });
        }
      }

      const deleteTasks: Promise<unknown>[] = [
        (async () => {
          const { error } = await supabase
            .from('match_results')
            .delete()
            .eq('id', resultId);
          assertOk(error, 'match_results.delete');
        })(),
      ];

      for (const log of parsedLogs) {
        const current = playerMap.get(log.playerId);
        if (!current) continue;
        deleteTasks.push(
          (async () => {
            await supabase
              .from('players')
              .update({
                total_kills: Math.max(0, current.totalKills - log.kills),
                matches_played: Math.max(0, current.matchesPlayed - 1),
                updated_at: now,
              })
              .eq('id', log.playerId);
          })(),
        );
      }

      await Promise.all(deleteTasks);
      return;
    }

    mem.matchResults.delete(resultId);
    for (const [id, log] of mem.matchPlayerLogs.entries()) {
      if (log.matchResultId === resultId) {
        mem.matchPlayerLogs.delete(id);
        const pl = mem.players.get(log.playerId);
        if (pl) {
          mem.players.set(pl.id, {
            ...pl,
            totalKills: Math.max(0, pl.totalKills - log.kills),
            matchesPlayed: Math.max(0, pl.matchesPlayed - 1),
            updatedAt: now,
          });
        }
      }
    }
  },

  // ---- ML BRACKETS ----
  async listMlBrackets(seasonId: string): Promise<MlBracketMatch[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('ml_brackets')
        .select('*')
        .eq('season_id', seasonId)
        .limit(64);
      assertOk(error, 'ml_brackets.list');
      return (data ?? [])
        .map((r) => mapMlBracket(r as Record<string, unknown>))
        .sort((a, b) =>
          a.roundOrder !== b.roundOrder
            ? a.roundOrder - b.roundOrder
            : a.slotIndex - b.slotIndex,
        );
    }
    return Array.from(mem.mlBrackets.values())
      .filter((m) => m.seasonId === seasonId)
      .sort((a, b) =>
        a.roundOrder !== b.roundOrder
          ? a.roundOrder - b.roundOrder
          : a.slotIndex - b.slotIndex,
      );
  },

  async getMlBracket(id: string): Promise<MlBracketMatch | null> {
    if (supabase) {
      const { data, error } = await supabase
        .from('ml_brackets')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      assertOk(error, 'ml_brackets.get');
      return data ? mapMlBracket(data as Record<string, unknown>) : null;
    }
    return mem.mlBrackets.get(id) ?? null;
  },

  async insertMlBrackets(matches: MlBracketMatch[]): Promise<void> {
    const now = new Date().toISOString();
    if (supabase) {
      const { error } = await supabase.from('ml_brackets').insert(
        matches.map((m) => ({
          id: m.id,
          season_id: m.seasonId,
          stage: m.stage,
          round_order: m.roundOrder,
          slot_index: m.slotIndex,
          match_label: m.matchLabel,
          best_of: m.bestOf,
          schedule_time: m.scheduleTime,
          team_a_id: m.teamAId ?? null,
          team_a_name: m.teamAName,
          team_b_id: m.teamBId ?? null,
          team_b_name: m.teamBName,
          score_a: m.scoreA,
          score_b: m.scoreB,
          winner_id: m.winnerId ?? null,
          winner_name: m.winnerName ?? null,
          next_match_id: m.nextMatchId ?? null,
          next_slot: m.nextSlot ?? null,
          status: m.status,
          mvp_player_name: m.mvpPlayerName ?? null,
          updated_by: m.updatedBy,
          created_at: now,
          updated_at: now,
        })),
      );
      assertOk(error, 'ml_brackets.insert');
      return;
    }
    for (const m of matches) {
      mem.mlBrackets.set(m.id, { ...m, createdAt: now, updatedAt: now });
    }
  },

  async updateMlBracketWithAdvance(
    matchId: string,
    patch: Partial<MlBracketMatch>,
    advance?: {
      nextMatchId: string;
      nextSlot: 'A' | 'B';
      winnerId: string | null;
      winnerName: string;
      updatedBy: string;
    },
    feedItem?: ActivityFeedItem,
  ): Promise<void> {
    const now = new Date().toISOString();
    if (supabase) {
      const dbPatch: Record<string, unknown> = { updated_at: now };
      if (patch.teamAId !== undefined) dbPatch.team_a_id = patch.teamAId;
      if (patch.teamAName !== undefined) dbPatch.team_a_name = patch.teamAName;
      if (patch.teamBId !== undefined) dbPatch.team_b_id = patch.teamBId;
      if (patch.teamBName !== undefined) dbPatch.team_b_name = patch.teamBName;
      if (patch.scoreA !== undefined) dbPatch.score_a = patch.scoreA;
      if (patch.scoreB !== undefined) dbPatch.score_b = patch.scoreB;
      if (patch.winnerId !== undefined) dbPatch.winner_id = patch.winnerId;
      if (patch.winnerName !== undefined) dbPatch.winner_name = patch.winnerName;
      if (patch.status !== undefined) dbPatch.status = patch.status;
      if (patch.mvpPlayerName !== undefined) dbPatch.mvp_player_name = patch.mvpPlayerName;
      if (patch.updatedBy !== undefined) dbPatch.updated_by = patch.updatedBy;

      const { error } = await supabase
        .from('ml_brackets')
        .update(dbPatch)
        .eq('id', matchId);
      assertOk(error, 'ml_brackets.update');

      const parallelFollowUps: Promise<unknown>[] = [];
      if (advance) {
        const nextPatch =
          advance.nextSlot === 'A'
            ? {
                team_a_id: advance.winnerId,
                team_a_name: advance.winnerName,
                updated_by: advance.updatedBy,
                updated_at: now,
              }
            : {
                team_b_id: advance.winnerId,
                team_b_name: advance.winnerName,
                updated_by: advance.updatedBy,
                updated_at: now,
              };
        parallelFollowUps.push(
          (async () => {
            const { error: advErr } = await supabase
              .from('ml_brackets')
              .update(nextPatch)
              .eq('id', advance.nextMatchId);
            assertOk(advErr, 'ml_brackets.advance');
          })(),
        );
      }
      if (feedItem) {
        parallelFollowUps.push(this.addActivityFeed(feedItem));
      }
      if (parallelFollowUps.length > 0) {
        await Promise.all(parallelFollowUps);
      }
      return;
    }

    const curr = mem.mlBrackets.get(matchId);
    if (curr) {
      mem.mlBrackets.set(matchId, { ...curr, ...patch, updatedAt: now });
    }
    if (advance) {
      const next = mem.mlBrackets.get(advance.nextMatchId);
      if (next) {
        mem.mlBrackets.set(
          next.id,
          advance.nextSlot === 'A'
            ? {
                ...next,
                teamAId: advance.winnerId,
                teamAName: advance.winnerName,
                updatedBy: advance.updatedBy,
                updatedAt: now,
              }
            : {
                ...next,
                teamBId: advance.winnerId,
                teamBName: advance.winnerName,
                updatedBy: advance.updatedBy,
                updatedAt: now,
              },
        );
      }
    }
    if (feedItem) {
      mem.activityFeed.set(feedItem.id, { ...feedItem, createdAt: now });
    }
  },

  async deleteMlBracket(id: string): Promise<void> {
    if (supabase) {
      const { error } = await supabase.from('ml_brackets').delete().eq('id', id);
      assertOk(error, 'ml_brackets.delete');
      return;
    }
    mem.mlBrackets.delete(id);
  },

  // ---- ACTIVITY FEED ----
  async listActivityFeed(seasonId: string): Promise<ActivityFeedItem[]> {
    if (supabase) {
      const { data, error } = await supabase
        .from('activity_feed')
        .select('*')
        .eq('season_id', seasonId)
        .order('created_at', { ascending: false })
        .limit(40);
      assertOk(error, 'activity_feed.list');
      return (data ?? []).map((r) => mapFeed(r as Record<string, unknown>));
    }
    return Array.from(mem.activityFeed.values())
      .filter((f) => f.seasonId === seasonId)
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  },

  async addActivityFeed(item: ActivityFeedItem): Promise<void> {
    const now = new Date().toISOString();
    invalidateNotificationsCache();
    if (supabase) {
      const { error } = await supabase.from('activity_feed').insert({
        id: item.id,
        season_id: item.seasonId,
        game: item.game,
        title: item.title,
        subtitle: item.subtitle,
        team_name: item.teamName,
        crest_url: item.crestUrl,
        status: item.status,
        actor_role_label: item.actorRoleLabel,
        created_by: item.createdBy,
        created_at: now,
      });
      assertOk(error, 'activity_feed.insert');
      return;
    }
    mem.activityFeed.set(item.id, { ...item, createdAt: now });
  },

  // ---- DOCUMENTS ----
  async saveDocument(docRecord: StoredDocumentRecord): Promise<void> {
    const now = new Date().toISOString();
    if (supabase) {
      // Existing Supabase CHECK constraint allows brand_logo (publicly readable) without requiring SQL migration
      const dbCategory =
        docRecord.category === 'team_logo' ? 'brand_logo' : docRecord.category;
      const { error } = await supabase.from('stored_documents').insert({
        id: docRecord.id,
        category: dbCategory,
        game: docRecord.game,
        season_id: docRecord.seasonId,
        file_name: docRecord.fileName,
        mime_type: docRecord.mimeType,
        file_size: docRecord.fileSize,
        data_base64: docRecord.dataBase64,
        uploaded_by: docRecord.uploadedBy,
        created_at: now,
      });
      assertOk(error, 'stored_documents.insert');
      return;
    }
    mem.documents.set(docRecord.id, { ...docRecord, createdAt: now });
  },

  async getDocument(id: string): Promise<StoredDocumentRecord | null> {
    if (supabase) {
      const { data, error } = await supabase
        .from('stored_documents')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      assertOk(error, 'stored_documents.get');
      return data ? mapDocument(data as Record<string, unknown>) : null;
    }
    return mem.documents.get(id) ?? null;
  },

  // ---- SITE SETTINGS & LOGOS ----
  async getSiteSettings(): Promise<SiteSettings> {
    const now = Date.now();
    if (siteSettingsCache && siteSettingsCache.expiresAt > now) {
      return siteSettingsCache.value;
    }
    if (supabase) {
      // Fetch site_settings and JSON fallback docs in a single parallel round-trip
      const [settingsRes, metaDocsRes] = await Promise.all([
        supabase
          .from('site_settings')
          .select('*')
          .eq('id', 'default')
          .maybeSingle(),
        supabase
          .from('stored_documents')
          .select('id, data_base64')
          .in('id', ['site_social_links_default', 'site_game_banners_default']),
      ]);

      if (settingsRes.error) {
        console.warn('[site_settings.get fallback]', settingsRes.error.message);
        return mem.siteSettings;
      }
      if (!settingsRes.data) {
        siteSettingsCache = { value: mem.siteSettings, expiresAt: now + SETTINGS_CACHE_TTL_MS };
        return mem.siteSettings;
      }
      const row = settingsRes.data as Record<string, unknown>;
      const mapped = mapSiteSettings(row);
      if ('favicon_url' in row && 'whatsapp_url' in row && 'facebook_url' in row) {
        siteSettingsHasExtendedColumns = true;
      }
      if (!('favicon_url' in row) && mem.siteSettings.faviconUrl) {
        mapped.faviconUrl = mem.siteSettings.faviconUrl;
      }
      if (!('favicon_file_id' in row) && mem.siteSettings.faviconFileId) {
        mapped.faviconFileId = mem.siteSettings.faviconFileId;
      }

      if (!metaDocsRes.error && Array.isArray(metaDocsRes.data)) {
        for (const doc of metaDocsRes.data) {
          const docId = String((doc as Record<string, unknown>).id ?? '');
          const b64 = (doc as Record<string, unknown>).data_base64;
          if (!b64) continue;
          try {
            const parsed = JSON.parse(
              Buffer.from(String(b64), 'base64').toString('utf8'),
            ) as Partial<SiteSettings>;
            if (docId === 'site_social_links_default') {
              if (mapped.whatsappUrl === null && parsed.whatsappUrl !== undefined) {
                mapped.whatsappUrl = parsed.whatsappUrl ?? null;
              }
              if (mapped.youtubeUrl === null && parsed.youtubeUrl !== undefined) {
                mapped.youtubeUrl = parsed.youtubeUrl ?? null;
              }
              if (mapped.tiktokUrl === null && parsed.tiktokUrl !== undefined) {
                mapped.tiktokUrl = parsed.tiktokUrl ?? null;
              }
              if (mapped.facebookUrl === null && parsed.facebookUrl !== undefined) {
                mapped.facebookUrl = parsed.facebookUrl ?? null;
              }
            } else if (docId === 'site_game_banners_default') {
              if (mapped.pubgmBannerUrl === null && parsed.pubgmBannerUrl !== undefined) {
                mapped.pubgmBannerUrl = parsed.pubgmBannerUrl ?? null;
              }
              if (mapped.pubgmBannerFileId === null && parsed.pubgmBannerFileId !== undefined) {
                mapped.pubgmBannerFileId = parsed.pubgmBannerFileId ?? null;
              }
              if (mapped.mlBannerUrl === null && parsed.mlBannerUrl !== undefined) {
                mapped.mlBannerUrl = parsed.mlBannerUrl ?? null;
              }
              if (mapped.mlBannerFileId === null && parsed.mlBannerFileId !== undefined) {
                mapped.mlBannerFileId = parsed.mlBannerFileId ?? null;
              }
              if (mapped.ffBannerUrl === null && parsed.ffBannerUrl !== undefined) {
                mapped.ffBannerUrl = parsed.ffBannerUrl ?? null;
              }
              if (mapped.ffBannerFileId === null && parsed.ffBannerFileId !== undefined) {
                mapped.ffBannerFileId = parsed.ffBannerFileId ?? null;
              }
            }
          } catch {
            // Ignore malformed fallback doc
          }
        }
      }

      mem.siteSettings = mapped;
      siteSettingsCache = { value: mapped, expiresAt: now + SETTINGS_CACHE_TTL_MS };
      return mapped;
    }
    siteSettingsCache = { value: mem.siteSettings, expiresAt: now + SETTINGS_CACHE_TTL_MS };
    return mem.siteSettings;
  },

  async updateSiteSettings(
    patch: Omit<SiteSettings, 'id' | 'updatedAt'>,
  ): Promise<SiteSettings> {
    const now = new Date().toISOString();
    invalidateSiteSettingsCache();
    const full: SiteSettings = {
      id: 'default',
      ...patch,
      updatedAt: now,
    };
    mem.siteSettings = full;
    if (supabase) {
      const basePayload = {
        id: 'default',
        site_name: full.siteName,
        web_logo_url: full.webLogoUrl ?? null,
        web_logo_file_id: full.webLogoFileId ?? null,
        pubgm_logo_url: full.pubgmLogoUrl ?? null,
        pubgm_logo_file_id: full.pubgmLogoFileId ?? null,
        ml_logo_url: full.mlLogoUrl ?? null,
        ml_logo_file_id: full.mlLogoFileId ?? null,
        ff_logo_url: full.ffLogoUrl ?? null,
        ff_logo_file_id: full.ffLogoFileId ?? null,
        updated_by: full.updatedBy,
        updated_at: now,
      };
      const extendedPayload = {
        ...basePayload,
        favicon_url: full.faviconUrl ?? null,
        favicon_file_id: full.faviconFileId ?? null,
        whatsapp_url: full.whatsappUrl ?? null,
        youtube_url: full.youtubeUrl ?? null,
        tiktok_url: full.tiktokUrl ?? null,
        facebook_url: full.facebookUrl ?? null,
      };

      const socialJson = JSON.stringify({
        whatsappUrl: full.whatsappUrl ?? null,
        youtubeUrl: full.youtubeUrl ?? null,
        tiktokUrl: full.tiktokUrl ?? null,
        facebookUrl: full.facebookUrl ?? null,
      });
      const bannersJson = JSON.stringify({
        pubgmBannerUrl: full.pubgmBannerUrl ?? null,
        pubgmBannerFileId: full.pubgmBannerFileId ?? null,
        mlBannerUrl: full.mlBannerUrl ?? null,
        mlBannerFileId: full.mlBannerFileId ?? null,
        ffBannerUrl: full.ffBannerUrl ?? null,
        ffBannerFileId: full.ffBannerFileId ?? null,
      });

      // Run all 3 upserts in parallel (cuts save time by ~3x)
      const upsertSettingsTask = async () => {
        if (siteSettingsHasExtendedColumns === false) {
          const { error: fbErr } = await supabase!
            .from('site_settings')
            .upsert(basePayload);
          assertOk(fbErr, 'site_settings.upsert');
          return;
        }
        const { error } = await supabase!.from('site_settings').upsert(extendedPayload);
        if (error) {
          const errLow = error.message.toLowerCase();
          if (
            errLow.includes('favicon') ||
            errLow.includes('whatsapp_url') ||
            errLow.includes('youtube_url') ||
            errLow.includes('tiktok_url') ||
            errLow.includes('facebook_url') ||
            errLow.includes('column')
          ) {
            siteSettingsHasExtendedColumns = false;
            const { error: fallbackErr } = await supabase!
              .from('site_settings')
              .upsert(basePayload);
            assertOk(fallbackErr, 'site_settings.upsert');
            return;
          }
          assertOk(error, 'site_settings.upsert');
        } else {
          siteSettingsHasExtendedColumns = true;
        }
      };

      const upsertDocsTask = async () => {
        try {
          await supabase!.from('stored_documents').upsert([
            {
              id: 'site_social_links_default',
              category: 'brand_logo',
              game: 'all',
              season_id: 'default',
              file_name: 'social-links.json',
              mime_type: 'application/pdf',
              file_size: Buffer.byteLength(socialJson, 'utf8'),
              data_base64: Buffer.from(socialJson, 'utf8').toString('base64'),
              uploaded_by: full.updatedBy,
              created_at: now,
            },
            {
              id: 'site_game_banners_default',
              category: 'brand_logo',
              game: 'all',
              season_id: 'default',
              file_name: 'game-banners.json',
              mime_type: 'application/pdf',
              file_size: Buffer.byteLength(bannersJson, 'utf8'),
              data_base64: Buffer.from(bannersJson, 'utf8').toString('base64'),
              uploaded_by: full.updatedBy,
              created_at: now,
            },
          ]);
        } catch {
          // Non-fatal fallback
        }
      };

      await Promise.all([upsertSettingsTask(), upsertDocsTask()]);
      siteSettingsCache = { value: full, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
      return full;
    }
    siteSettingsCache = { value: full, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
    return full;
  },

  // ---- ADMIN DB SUMMARY, TEST & BACKUP ----
  async getDbSummary(): Promise<{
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
  }> {
    if (supabase) {
      const tableCount = async (table: string): Promise<number> => {
        const { count, error } = await supabase
          .from(table)
          .select('id', { count: 'exact', head: true });
        if (error) return 0;
        return count ?? 0;
      };
      const [
        seasons,
        committeeAccounts,
        posts,
        teams,
        players,
        matchResults,
        mlBrackets,
        documents,
      ] = await Promise.all([
        tableCount('seasons'),
        tableCount('committee_accounts'),
        tableCount('posts'),
        tableCount('teams'),
        tableCount('players'),
        tableCount('match_results'),
        tableCount('ml_brackets'),
        tableCount('stored_documents'),
      ]);
      return {
        mode: 'supabase',
        counts: {
          seasons,
          committeeAccounts,
          posts,
          teams,
          players,
          matchResults,
          mlBrackets,
          documents,
        },
      };
    }

    return {
      mode: 'memory',
      counts: {
        seasons: mem.seasons.size,
        committeeAccounts: mem.committeeAccounts.size,
        posts: mem.posts.size,
        teams: mem.teams.size,
        players: mem.players.size,
        matchResults: mem.matchResults.size,
        mlBrackets: mem.mlBrackets.size,
        documents: mem.documents.size,
      },
    };
  },

  async listRecentNotifications(): Promise<
    {
      id: string;
      kind: 'post' | 'match';
      game: GameSlug | 'all';
      title: string;
      subtitle: string;
      createdAt: string | null;
    }[]
  > {
    const now = Date.now();
    if (notificationsCache && notificationsCache.expiresAt > now) {
      return notificationsCache.value;
    }
    if (supabase) {
      const [postsRes, feedRes] = await Promise.all([
        supabase
          .from('posts')
          .select('id, game, title, category, author_name, created_at')
          .order('created_at', { ascending: false })
          .limit(8),
        supabase
          .from('activity_feed')
          .select('id, game, title, subtitle, actor_role_label, created_at')
          .order('created_at', { ascending: false })
          .limit(10),
      ]);

      const postItems = (postsRes.data ?? []).map((p: Record<string, unknown>) => ({
        id: `notif_post_${String(p.id)}`,
        kind: 'post' as const,
        game: (p.game as GameSlug | 'all') ?? 'all',
        title: String(p.title ?? 'Pengumuman Turnamen'),
        subtitle: `${String(p.category ?? 'PENGUMUMAN')} · Oleh ${String(p.author_name ?? 'Admin')}`,
        createdAt: (p.created_at as string | null) ?? null,
      }));

      const feedItems = (feedRes.data ?? []).map((f: Record<string, unknown>) => ({
        id: `notif_feed_${String(f.id)}`,
        kind: 'match' as const,
        game: (f.game as GameSlug | 'all') ?? 'all',
        title: String(f.title ?? 'Pembaruan Match'),
        subtitle: String(f.subtitle ?? f.actor_role_label ?? ''),
        createdAt: (f.created_at as string | null) ?? null,
      }));

      const result = [...postItems, ...feedItems]
        .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
        .slice(0, 15);
      notificationsCache = { value: result, expiresAt: now + CACHE_TTL_MS };
      return result;
    }

    const postItems = Array.from(mem.posts.values()).map((p) => ({
      id: `notif_post_${p.id}`,
      kind: 'post' as const,
      game: p.game,
      title: p.title,
      subtitle: `${p.category} · Oleh ${p.authorName}`,
      createdAt: p.createdAt ?? null,
    }));

    const feedItems = Array.from(mem.activityFeed.values()).map((f) => ({
      id: `notif_feed_${f.id}`,
      kind: 'match' as const,
      game: f.game,
      title: f.title,
      subtitle: f.subtitle,
      createdAt: f.createdAt ?? null,
    }));

    const result = [...postItems, ...feedItems]
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .slice(0, 15);
    notificationsCache = { value: result, expiresAt: now + CACHE_TTL_MS };
    return result;
  },

  async testSupabaseConnection(): Promise<{
    configured: boolean;
    connected: boolean;
    message: string;
    sampleError?: string;
    diagnosticHint?: string;
    tables: { name: string; ok: boolean; error?: string }[];
  }> {
    if (supabaseInitError) {
      return {
        configured: false,
        connected: false,
        message: supabaseInitError,
        sampleError: supabaseInitError,
        diagnosticHint:
          'Buka Supabase Dashboard -> Project Settings -> API, salin Project URL (format https://xxxx.supabase.co), perbarui variabel SUPABASE_URL dan VITE_SUPABASE_URL di Vercel, lalu Redeploy.',
        tables: [],
      };
    }

    if (!supabase) {
      return {
        configured: false,
        connected: false,
        message:
          'Variabel SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di environment server.',
        diagnosticHint:
          'Tambahkan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL, dan VITE_SUPABASE_ANON_KEY di Vercel Environment Variables, lalu Redeploy.',
        tables: [],
      };
    }

    const requiredTables = [
      'seasons',
      'committee_accounts',
      'posts',
      'teams',
      'players',
      'match_results',
      'match_player_logs',
      'ml_brackets',
      'activity_feed',
      'stored_documents',
      'site_settings',
    ];

    const checks = await Promise.all(
      requiredTables.map(async (name) => {
        const { error } = await supabase!.from(name).select('id').limit(1);
        return error
          ? { name, ok: false, error: error.message }
          : { name, ok: true };
      }),
    );

    const allOk = checks.every((c) => c.ok);
    const failedCount = checks.filter((c) => !c.ok).length;
    const firstError = checks.find((c) => !c.ok)?.error;

    let diagnosticHint: string | undefined;
    if (firstError) {
      const lower = firstError.toLowerCase();
      if (
        lower.includes('relation') ||
        lower.includes('schema cache') ||
        lower.includes('does not exist') ||
        lower.includes('could not find the table')
      ) {
        diagnosticHint =
          'Tabel belum dibuat di Supabase! Klik "Salin Kode Skema SQL" di sebelah kanan -> buka Supabase SQL Editor -> New Query -> tempel dan klik RUN, lalu uji ulang.';
      } else if (
        lower.includes('invalid api key') ||
        lower.includes('jwt') ||
        lower.includes('unauthorized') ||
        lower.includes('permission denied')
      ) {
        diagnosticHint =
          'Kunci SUPABASE_SERVICE_ROLE_KEY tidak valid atau salah project. Pastikan Anda menyalin key "service_role" (bukan anon key) dari Project Settings -> API pada project Supabase yang sama dengan SUPABASE_URL, lalu Redeploy Vercel.';
      } else if (lower.includes('fetch') || lower.includes('enotfound') || lower.includes('network')) {
        diagnosticHint =
          'Server gagal menghubungi alamat SUPABASE_URL. Periksa apakah Project Supabase sedang aktif (tidak paused) dan URL benar (https://PROJECT_REF.supabase.co).';
      } else {
        diagnosticHint =
          'Jalankan ulang Skema SQL Anti-Error di Supabase SQL Editor dan pastikan SUPABASE_URL serta SUPABASE_SERVICE_ROLE_KEY berasal dari project yang sama.';
      }
    }

    return {
      configured: true,
      connected: allOk,
      message: allOk
        ? 'Koneksi Supabase aktif & seluruh 11 tabel SQL siap digunakan.'
        : `${failedCount} tabel belum siap di Supabase.`,
      sampleError: firstError,
      diagnosticHint,
      tables: checks,
    };
  },

  async exportBackup(): Promise<Record<string, unknown>> {
    if (supabase) {
      const [
        seasons,
        posts,
        teams,
        players,
        matchResults,
        matchPlayerLogs,
        mlBrackets,
        activityFeed,
        siteSettings,
      ] = await Promise.all([
        supabase.from('seasons').select('*'),
        supabase.from('posts').select('*'),
        supabase.from('teams').select('*'),
        supabase.from('players').select('*'),
        supabase.from('match_results').select('*'),
        supabase.from('match_player_logs').select('*'),
        supabase.from('ml_brackets').select('*'),
        supabase.from('activity_feed').select('*'),
        this.getSiteSettings(),
      ]);
      return {
        exportedAt: new Date().toISOString(),
        source: 'supabase',
        seasons: (seasons.data ?? []).map((r) => mapSeason(r as Record<string, unknown>)),
        posts: (posts.data ?? []).map((r) => mapPost(r as Record<string, unknown>)),
        teams: (teams.data ?? []).map((r) => mapTeam(r as Record<string, unknown>)),
        players: (players.data ?? []).map((r) => mapPlayer(r as Record<string, unknown>)),
        matchResults: (matchResults.data ?? []).map((r) =>
          mapMatchResult(r as Record<string, unknown>),
        ),
        matchPlayerLogs: (matchPlayerLogs.data ?? []).map((r) =>
          mapPlayerLog(r as Record<string, unknown>),
        ),
        mlBrackets: (mlBrackets.data ?? []).map((r) =>
          mapMlBracket(r as Record<string, unknown>),
        ),
        activityFeed: (activityFeed.data ?? []).map((r) =>
          mapFeed(r as Record<string, unknown>),
        ),
        siteSettings,
      };
    }

    return {
      exportedAt: new Date().toISOString(),
      source: 'memory',
      seasons: Array.from(mem.seasons.values()),
      posts: Array.from(mem.posts.values()),
      teams: Array.from(mem.teams.values()),
      players: Array.from(mem.players.values()),
      matchResults: Array.from(mem.matchResults.values()),
      matchPlayerLogs: Array.from(mem.matchPlayerLogs.values()),
      mlBrackets: Array.from(mem.mlBrackets.values()),
      activityFeed: Array.from(mem.activityFeed.values()),
      siteSettings: mem.siteSettings,
    };
  },

  async importBackup(payload: {
    seasons?: Season[];
    posts?: Post[];
    teams?: Team[];
    players?: Player[];
    matchResults?: MatchResult[];
    matchPlayerLogs?: MatchPlayerLog[];
    mlBrackets?: MlBracketMatch[];
    activityFeed?: ActivityFeedItem[];
    siteSettings?: SiteSettings;
  }): Promise<{ importedCount: number }> {
    let count = 0;
    const seasons = Array.isArray(payload.seasons) ? payload.seasons : [];
    const posts = Array.isArray(payload.posts) ? payload.posts : [];
    const teams = Array.isArray(payload.teams) ? payload.teams : [];
    const players = Array.isArray(payload.players) ? payload.players : [];
    const matchResults = Array.isArray(payload.matchResults)
      ? payload.matchResults
      : [];
    const matchPlayerLogs = Array.isArray(payload.matchPlayerLogs)
      ? payload.matchPlayerLogs
      : [];
    const mlBrackets = Array.isArray(payload.mlBrackets) ? payload.mlBrackets : [];
    const activityFeed = Array.isArray(payload.activityFeed)
      ? payload.activityFeed
      : [];

    invalidateSeasonsCache();
    invalidateSiteSettingsCache();
    invalidateNotificationsCache();

    if (supabase) {
      const now = new Date().toISOString();
      if (seasons.length > 0) {
        const mappedSeasons = seasons.map((s) => ({
          id: s.id,
          game: s.game === 'pubgm' || s.game === 'ml' || s.game === 'ff' ? s.game : 'pubgm',
          name: s.name,
          season_number: s.seasonNumber,
          status: s.status,
          prize_pool: s.prizePool,
          max_teams_per_game: s.maxTeamsPerGame,
          start_date: s.startDate,
          end_date: s.endDate,
          sk_file_id: s.skFileId ?? null,
          sk_file_name: s.skFileName ?? null,
          sk_mime_type: s.skMimeType ?? null,
          created_by: s.createdBy,
          created_at: s.createdAt ?? now,
          updated_at: now,
        }));
        const { error } = await supabase.from('seasons').upsert(mappedSeasons);
        if (error && error.message.toLowerCase().includes('game')) {
          const { error: fbErr } = await supabase.from('seasons').upsert(
            mappedSeasons.map(({ game: _ignored, ...rest }) => rest),
          );
          assertOk(fbErr, 'backup.seasons');
        } else {
          assertOk(error, 'backup.seasons');
        }
        count += seasons.length;
      }
      if (teams.length > 0) {
        const { error } = await supabase.from('teams').upsert(
          teams.map((t) => ({
            id: t.id,
            season_id: t.seasonId,
            game: t.game,
            name: t.name,
            short_tag: t.shortTag,
            crest_url: t.crestUrl,
            status: t.status,
            player_names: t.playerNames,
            doc_file_id: t.docFileId ?? null,
            doc_file_name: t.docFileName ?? null,
            doc_mime_type: t.docMimeType ?? null,
            created_by: t.createdBy,
            created_at: t.createdAt ?? now,
            updated_at: now,
          })),
        );
        assertOk(error, 'backup.teams');
        count += teams.length;
      }
      if (players.length > 0) {
        const { error } = await supabase.from('players').upsert(
          players.map((p) => ({
            id: p.id,
            season_id: p.seasonId,
            team_id: p.teamId,
            team_name: p.teamName,
            game: p.game,
            nickname: p.nickname,
            in_game_id: p.inGameId,
            role_in_team: p.roleInTeam,
            photo_url: p.photoUrl ?? null,
            photo_file_id: p.photoFileId ?? null,
            total_kills: p.totalKills,
            matches_played: p.matchesPlayed,
            created_by: p.createdBy,
            created_at: p.createdAt ?? now,
            updated_at: now,
          })),
        );
        assertOk(error, 'backup.players');
        count += players.length;
      }
      if (posts.length > 0) {
        const { error } = await supabase.from('posts').upsert(
          posts.map((p) => ({
            id: p.id,
            season_id: p.seasonId,
            game: p.game,
            title: p.title,
            content: p.content,
            category: p.category,
            cover_image_url: p.coverImageUrl ?? null,
            cover_file_id: p.coverFileId ?? null,
            pinned: p.pinned,
            author_name: p.authorName,
            created_by: p.createdBy,
            created_at: p.createdAt ?? now,
            updated_at: now,
          })),
        );
        assertOk(error, 'backup.posts');
        count += posts.length;
      }
      if (matchResults.length > 0) {
        const { error } = await supabase.from('match_results').upsert(
          matchResults.map((r) => ({
            id: r.id,
            season_id: r.seasonId,
            game: r.game,
            match_number: r.matchNumber,
            map_name: r.mapName,
            team_id: r.teamId,
            team_name: r.teamName,
            placement: r.placement,
            placement_points: r.placementPoints,
            team_kills: r.teamKills,
            total_points: r.totalPoints,
            is_winner: r.isWinner,
            status: r.status,
            recorded_by: r.recordedBy,
            created_at: r.createdAt ?? now,
            updated_at: now,
          })),
        );
        assertOk(error, 'backup.match_results');
        count += matchResults.length;
      }
      if (matchPlayerLogs.length > 0) {
        const { error } = await supabase.from('match_player_logs').upsert(
          matchPlayerLogs.map((l) => ({
            id: l.id,
            match_result_id: l.matchResultId,
            season_id: l.seasonId,
            game: l.game,
            match_number: l.matchNumber,
            team_id: l.teamId,
            player_id: l.playerId,
            nickname: l.nickname,
            kills: l.kills,
            recorded_by: l.recordedBy,
            created_at: l.createdAt ?? now,
          })),
        );
        assertOk(error, 'backup.match_player_logs');
        count += matchPlayerLogs.length;
      }
      if (mlBrackets.length > 0) {
        const { error } = await supabase.from('ml_brackets').upsert(
          mlBrackets.map((m) => ({
            id: m.id,
            season_id: m.seasonId,
            stage: m.stage,
            round_order: m.roundOrder,
            slot_index: m.slotIndex,
            match_label: m.matchLabel,
            best_of: m.bestOf,
            schedule_time: m.scheduleTime,
            team_a_id: m.teamAId ?? null,
            team_a_name: m.teamAName,
            team_b_id: m.teamBId ?? null,
            team_b_name: m.teamBName,
            score_a: m.scoreA,
            score_b: m.scoreB,
            winner_id: m.winnerId ?? null,
            winner_name: m.winnerName ?? null,
            next_match_id: m.nextMatchId ?? null,
            next_slot: m.nextSlot ?? null,
            status: m.status,
            mvp_player_name: m.mvpPlayerName ?? null,
            updated_by: m.updatedBy,
            created_at: m.createdAt ?? now,
            updated_at: now,
          })),
        );
        assertOk(error, 'backup.ml_brackets');
        count += mlBrackets.length;
      }
      if (activityFeed.length > 0) {
        const { error } = await supabase.from('activity_feed').upsert(
          activityFeed.map((f) => ({
            id: f.id,
            season_id: f.seasonId,
            game: f.game,
            title: f.title,
            subtitle: f.subtitle,
            team_name: f.teamName,
            crest_url: f.crestUrl,
            status: f.status,
            actor_role_label: f.actorRoleLabel,
            created_by: f.createdBy,
            created_at: f.createdAt ?? now,
          })),
        );
        assertOk(error, 'backup.activity_feed');
        count += activityFeed.length;
      }
      if (payload.siteSettings) {
        await this.updateSiteSettings({
          siteName: payload.siteSettings.siteName || 'Esport Peninjauan',
          webLogoUrl: payload.siteSettings.webLogoUrl ?? null,
          webLogoFileId: payload.siteSettings.webLogoFileId ?? null,
          faviconUrl: payload.siteSettings.faviconUrl ?? null,
          faviconFileId: payload.siteSettings.faviconFileId ?? null,
          pubgmLogoUrl: payload.siteSettings.pubgmLogoUrl ?? null,
          pubgmLogoFileId: payload.siteSettings.pubgmLogoFileId ?? null,
          mlLogoUrl: payload.siteSettings.mlLogoUrl ?? null,
          mlLogoFileId: payload.siteSettings.mlLogoFileId ?? null,
          ffLogoUrl: payload.siteSettings.ffLogoUrl ?? null,
          ffLogoFileId: payload.siteSettings.ffLogoFileId ?? null,
          pubgmBannerUrl: payload.siteSettings.pubgmBannerUrl ?? null,
          pubgmBannerFileId: payload.siteSettings.pubgmBannerFileId ?? null,
          mlBannerUrl: payload.siteSettings.mlBannerUrl ?? null,
          mlBannerFileId: payload.siteSettings.mlBannerFileId ?? null,
          ffBannerUrl: payload.siteSettings.ffBannerUrl ?? null,
          ffBannerFileId: payload.siteSettings.ffBannerFileId ?? null,
          whatsappUrl: payload.siteSettings.whatsappUrl ?? null,
          youtubeUrl: payload.siteSettings.youtubeUrl ?? null,
          tiktokUrl: payload.siteSettings.tiktokUrl ?? null,
          facebookUrl: payload.siteSettings.facebookUrl ?? null,
          updatedBy: payload.siteSettings.updatedBy || 'backup_import',
        });
      }
      return { importedCount: count };
    }

    for (const s of seasons) { mem.seasons.set(s.id, s); count += 1; }
    for (const t of teams) { mem.teams.set(t.id, t); count += 1; }
    for (const p of players) { mem.players.set(p.id, p); count += 1; }
    for (const po of posts) { mem.posts.set(po.id, po); count += 1; }
    for (const r of matchResults) { mem.matchResults.set(r.id, r); count += 1; }
    for (const l of matchPlayerLogs) { mem.matchPlayerLogs.set(l.id, l); count += 1; }
    for (const m of mlBrackets) { mem.mlBrackets.set(m.id, m); count += 1; }
    for (const f of activityFeed) { mem.activityFeed.set(f.id, f); count += 1; }
    if (payload.siteSettings) {
      mem.siteSettings = { ...mem.siteSettings, ...payload.siteSettings };
    }
    return { importedCount: count };
  },
};

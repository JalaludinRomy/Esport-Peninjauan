import type { NextFunction, Request, Response } from 'express';
import type { DocumentMimeType, GameSlug } from '../src/types/database.ts';

interface RateBucket {
  count: number;
  resetAt: number;
}

interface LockoutEntry {
  failures: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const authLockouts = new Map<string, LockoutEntry>();
const globalIdentifierLockouts = new Map<string, LockoutEntry>();

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
const MAX_TRACKED_ENTRIES = 10_000;
let lastCleanupAt = Date.now();

function cleanupExpiredMaps(now: number) {
  if (now - lastCleanupAt < CLEANUP_INTERVAL_MS && rateBuckets.size < MAX_TRACKED_ENTRIES) {
    return;
  }
  lastCleanupAt = now;
  for (const [k, b] of rateBuckets.entries()) {
    if (b.resetAt <= now) rateBuckets.delete(k);
  }
  for (const [k, entry] of authLockouts.entries()) {
    if (entry.lockedUntil <= now && now - entry.lastAttemptAt > 30 * 60 * 1000) {
      authLockouts.delete(k);
    }
  }
  for (const [k, entry] of globalIdentifierLockouts.entries()) {
    if (entry.lockedUntil <= now && now - entry.lastAttemptAt > 30 * 60 * 1000) {
      globalIdentifierLockouts.delete(k);
    }
  }
  // Hard cap against memory exhaustion under botnet floods
  if (rateBuckets.size > MAX_TRACKED_ENTRIES) {
    const excess = rateBuckets.size - MAX_TRACKED_ENTRIES;
    let deleted = 0;
    for (const k of rateBuckets.keys()) {
      rateBuckets.delete(k);
      deleted += 1;
      if (deleted >= excess) break;
    }
  }
  if (authLockouts.size > MAX_TRACKED_ENTRIES) {
    const excess = authLockouts.size - MAX_TRACKED_ENTRIES;
    let deleted = 0;
    for (const k of authLockouts.keys()) {
      authLockouts.delete(k);
      deleted += 1;
      if (deleted >= excess) break;
    }
  }
}

export function getClientIp(req: Request): string {
  // Use Express's trust-proxy-verified req.ip instead of raw client-spoofable X-Forwarded-For[0]
  const trustedIp = req.ip || req.socket?.remoteAddress || 'unknown';
  return trustedIp.replace(/^::ffff:/, '').trim().slice(0, 64) || 'unknown';
}

export function createRateLimiter(options: {
  name: string;
  windowMs: number;
  max: number;
  message: string;
}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    cleanupExpiredMaps(now);

    const ip = getClientIp(req);
    const key = `${options.name}:${ip}`;
    const existing = rateBuckets.get(key);

    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs });
      res.setHeader('X-RateLimit-Limit', String(options.max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.max - 1)));
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, options.max - existing.count);
    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (existing.count > options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `${options.message} Coba lagi dalam ${retryAfterSec} detik.`,
      });
      return;
    }

    next();
  };
}

const MAX_LOGIN_FAILURES = 7;
const MAX_GLOBAL_ID_FAILURES = 20;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const GLOBAL_LOCKOUT_DURATION_MS = 10 * 60 * 1000;

export function getAuthLockoutStatus(
  ip: string,
  identifier: string,
): { locked: boolean; retryAfterSec: number } {
  const now = Date.now();
  cleanupExpiredMaps(now);
  const cleanId = identifier.toLowerCase();
  const key = `${ip}::${cleanId}`;
  const entry = authLockouts.get(key);
  if (entry && entry.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }
  const globalEntry = globalIdentifierLockouts.get(cleanId);
  if (globalEntry && globalEntry.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((globalEntry.lockedUntil - now) / 1000)),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordAuthFailure(ip: string, identifier: string): void {
  const now = Date.now();
  const cleanId = identifier.toLowerCase();
  const key = `${ip}::${cleanId}`;
  const existing = authLockouts.get(key);
  const nextFailures =
    existing && now - existing.lastAttemptAt < 30 * 60 * 1000
      ? existing.failures + 1
      : 1;
  const lockedUntil =
    nextFailures >= MAX_LOGIN_FAILURES ? now + LOCKOUT_DURATION_MS : 0;
  authLockouts.set(key, {
    failures: nextFailures,
    lockedUntil,
    lastAttemptAt: now,
  });

  const gExisting = globalIdentifierLockouts.get(cleanId);
  const gFailures =
    gExisting && now - gExisting.lastAttemptAt < 20 * 60 * 1000
      ? gExisting.failures + 1
      : 1;
  const gLockedUntil =
    gFailures >= MAX_GLOBAL_ID_FAILURES ? now + GLOBAL_LOCKOUT_DURATION_MS : 0;
  globalIdentifierLockouts.set(cleanId, {
    failures: gFailures,
    lockedUntil: gLockedUntil,
    lastAttemptAt: now,
  });
}

export function clearAuthFailure(ip: string, identifier: string): void {
  const cleanId = identifier.toLowerCase();
  authLockouts.delete(`${ip}::${cleanId}`);
  globalIdentifierLockouts.delete(cleanId);
}

const BOT_UA_PATTERN =
  /sqlmap|nikto|nuclei|masscan|nmap|dirbuster|gobuster|wpscan|acunetix|havij|python-requests|aiohttp|httpx|scrapy|libwww-perl|headlesschrome|puppeteer|playwright|selenium|phantomjs|go-http-client|wget/i;

export function isBotLikeAuthRequest(req: Request): boolean {
  const body = req.body as Record<string, unknown> | undefined;
  // Trap field filled by automated form-filling bots
  if (body && typeof body.website === 'string' && body.website.trim().length > 0) {
    return true;
  }
  if (body && typeof body.hpField === 'string' && body.hpField.trim().length > 0) {
    return true;
  }
  const ua = String(req.headers['user-agent'] ?? '').trim();
  if (!ua || ua.length < 8 || BOT_UA_PATTERN.test(ua)) {
    return true;
  }
  return false;
}

export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Content-Security-Policy', "base-uri 'self'; object-src 'none'");
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
  }
  next();
}

const UNSAFE_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function stripPrototypePollution<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripPrototypePollution(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (UNSAFE_JSON_KEYS.has(k)) continue;
      clean[k] = stripPrototypePollution(v);
    }
    return clean as T;
  }
  return value;
}

function isPrivateOrMetadataHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  // IPv4 literal check
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  }
  // IPv6 ULA / link-local
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
    return true;
  }
  return false;
}

export function safeMediaUrl(val: unknown, allowSvgPrefix = false): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim().slice(0, 300);
  if (!trimmed) return null;
  // Block control chars, backslash protocol tricks, and traversal
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (
    allowSvgPrefix &&
    /^(?:svg:[a-z0-9_-]{1,32}|doc_[a-z0-9_-]{4,80}|gdrive_[a-z0-9_-]{4,140})$/i.test(
      trimmed,
    )
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('/\\') ||
      trimmed.includes('\\') ||
      trimmed.includes('..')
    ) {
      return null;
    }
    return trimmed;
  }
  try {
    const u = new URL(trimmed);
    if (u.username || u.password) return null;
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (isPrivateOrMetadataHost(u.hostname)) return null;
    return trimmed;
  } catch {
    return null;
  }
}

export function safeSocialUrl(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  let raw = val.trim();
  if (!raw || /[\u0000-\u001f\u007f]/.test(raw)) return null;
  if (/^(javascript|data|vbscript|file):/i.test(raw)) return null;
  if (!/^https?:\/\//i.test(raw)) {
    if (!/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(raw)) return null;
    raw = `https://${raw}`;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isPrivateOrMetadataHost(parsed.hostname)) return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export function sanitizeFileName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw : '';
  const stripped = s
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[/\\]+/g, '_')
    .replace(/\.\.+/g, '.')
    .trim()
    .slice(0, 200);
  return stripped || 'dokumen';
}

export function verifyBase64FileMagic(
  dataBase64: string,
  mimeType: DocumentMimeType,
): boolean {
  try {
    const buf = Buffer.from(dataBase64.slice(0, 64), 'base64');
    if (buf.length < 4) return false;

    if (mimeType === 'application/pdf') {
      return buf.subarray(0, 4).toString('ascii') === '%PDF';
    }
    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return (
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
      );
    }
    if (mimeType === 'image/webp') {
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  } catch {
    return false;
  }
}

const VALID_GAMES = new Set<GameSlug>(['pubgm', 'ml', 'ff']);
const VALID_POST_GAMES = new Set<string>(['all', 'pubgm', 'ml', 'ff']);
const VALID_CATEGORIES = new Set<string>(['PENGUMUMAN', 'JADWAL', 'HASIL', 'ATURAN']);
const VALID_STATUSES = new Set<string>(['DONE', 'LIVE', 'WAITING']);

export function sanitizeBackupPayload(rawBody: unknown): {
  valid: boolean;
  error?: string;
  data?: Record<string, unknown>;
} {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, error: 'Format berkas cadangan JSON tidak valid.' };
  }
  const clean = stripPrototypePollution(rawBody) as Record<string, unknown>;
  const checkCap = (arr: unknown, max: number) =>
    arr === undefined || (Array.isArray(arr) && arr.length <= max);

  if (
    !checkCap(clean.seasons, 200) ||
    !checkCap(clean.posts, 500) ||
    !checkCap(clean.teams, 1000) ||
    !checkCap(clean.players, 5000) ||
    !checkCap(clean.matchResults, 5000) ||
    !checkCap(clean.matchPlayerLogs, 15000) ||
    !checkCap(clean.mlBrackets, 1000) ||
    !checkCap(clean.activityFeed, 1000)
  ) {
    return {
      valid: false,
      error: 'Jumlah entri cadangan melebihi batas keamanan yang diizinkan.',
    };
  }

  if (Array.isArray(clean.seasons)) {
    clean.seasons = clean.seasons.map((s) => {
      const item = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
      const g = String(item.game ?? 'pubgm');
      return {
        ...item,
        game: VALID_GAMES.has(g as GameSlug) ? g : 'pubgm',
        name: String(item.name ?? 'Season').slice(0, 120),
        status: item.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
      };
    });
  }

  if (Array.isArray(clean.posts)) {
    clean.posts = clean.posts.map((p) => {
      const item = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
      const g = String(item.game ?? 'all');
      const cat = String(item.category ?? 'PENGUMUMAN');
      return {
        ...item,
        game: VALID_POST_GAMES.has(g) ? g : 'all',
        category: VALID_CATEGORIES.has(cat) ? cat : 'PENGUMUMAN',
        title: String(item.title ?? '').slice(0, 140),
        content: String(item.content ?? '').slice(0, 2500),
        coverImageUrl: safeMediaUrl(item.coverImageUrl),
      };
    });
  }

  if (Array.isArray(clean.teams)) {
    clean.teams = clean.teams.map((t) => {
      const item = (t && typeof t === 'object' ? t : {}) as Record<string, unknown>;
      const g = String(item.game ?? 'pubgm');
      return {
        ...item,
        game: VALID_GAMES.has(g as GameSlug) ? g : 'pubgm',
        name: String(item.name ?? '').slice(0, 80),
        shortTag: String(item.shortTag ?? '').slice(0, 12),
        crestUrl: safeMediaUrl(item.crestUrl, true) ?? 'svg:sage',
        status: item.status === 'PENDING' ? 'PENDING' : 'VERIFIED',
      };
    });
  }

  if (Array.isArray(clean.players)) {
    clean.players = clean.players.map((p) => {
      const item = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
      const g = String(item.game ?? 'pubgm');
      return {
        ...item,
        game: VALID_GAMES.has(g as GameSlug) ? g : 'pubgm',
        nickname: String(item.nickname ?? '').slice(0, 60),
        photoUrl: safeMediaUrl(item.photoUrl),
      };
    });
  }

  if (Array.isArray(clean.activityFeed)) {
    clean.activityFeed = clean.activityFeed.map((f) => {
      const item = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
      const g = String(item.game ?? 'all');
      const st = String(item.status ?? 'DONE');
      return {
        ...item,
        game: VALID_POST_GAMES.has(g) ? g : 'all',
        status: VALID_STATUSES.has(st) ? st : 'DONE',
        crestUrl: safeMediaUrl(item.crestUrl, true) ?? 'svg:sage',
      };
    });
  }

  if (clean.siteSettings && typeof clean.siteSettings === 'object' && !Array.isArray(clean.siteSettings)) {
    const ss = clean.siteSettings as Record<string, unknown>;
    clean.siteSettings = {
      ...ss,
      siteName: String(ss.siteName ?? 'Esport Peninjauan').slice(0, 60),
      webLogoUrl: safeMediaUrl(ss.webLogoUrl),
      faviconUrl: safeMediaUrl(ss.faviconUrl),
      pubgmLogoUrl: null,
      pubgmLogoFileId: null,
      mlLogoUrl: null,
      mlLogoFileId: null,
      ffLogoUrl: null,
      ffLogoFileId: null,
      pubgmBannerUrl: safeMediaUrl(ss.pubgmBannerUrl),
      pubgmBannerFileId: typeof ss.pubgmBannerFileId === 'string' && ss.pubgmBannerFileId.trim() ? ss.pubgmBannerFileId.trim().slice(0, 128) : null,
      mlBannerUrl: safeMediaUrl(ss.mlBannerUrl),
      mlBannerFileId: typeof ss.mlBannerFileId === 'string' && ss.mlBannerFileId.trim() ? ss.mlBannerFileId.trim().slice(0, 128) : null,
      ffBannerUrl: safeMediaUrl(ss.ffBannerUrl),
      ffBannerFileId: typeof ss.ffBannerFileId === 'string' && ss.ffBannerFileId.trim() ? ss.ffBannerFileId.trim().slice(0, 128) : null,
      whatsappUrl: safeSocialUrl(ss.whatsappUrl),
      youtubeUrl: safeSocialUrl(ss.youtubeUrl),
      tiktokUrl: safeSocialUrl(ss.tiktokUrl),
      facebookUrl: safeSocialUrl(ss.facebookUrl),
    };
  }

  return { valid: true, data: clean };
}

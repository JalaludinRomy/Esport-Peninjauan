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

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
let lastCleanupAt = Date.now();

function cleanupExpiredMaps(now: number) {
  if (now - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = now;
  for (const [k, b] of rateBuckets.entries()) {
    if (b.resetAt <= now) rateBuckets.delete(k);
  }
  for (const [k, entry] of authLockouts.entries()) {
    if (entry.lockedUntil <= now && now - entry.lastAttemptAt > 30 * 60 * 1000) {
      authLockouts.delete(k);
    }
  }
}

export function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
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
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export function getAuthLockoutStatus(
  ip: string,
  identifier: string,
): { locked: boolean; retryAfterSec: number } {
  const now = Date.now();
  cleanupExpiredMaps(now);
  const key = `${ip}::${identifier.toLowerCase()}`;
  const entry = authLockouts.get(key);
  if (!entry) return { locked: false, retryAfterSec: 0 };
  if (entry.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }
  return { locked: false, retryAfterSec: 0 };
}

export function recordAuthFailure(ip: string, identifier: string): void {
  const now = Date.now();
  const key = `${ip}::${identifier.toLowerCase()}`;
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
}

export function clearAuthFailure(ip: string, identifier: string): void {
  authLockouts.delete(`${ip}::${identifier.toLowerCase()}`);
}

export function isBotLikeAuthRequest(req: Request): boolean {
  const body = req.body as Record<string, unknown> | undefined;
  // Trap field filled by automated form-filling bots
  if (body && typeof body.website === 'string' && body.website.trim().length > 0) {
    return true;
  }
  if (body && typeof body.hpField === 'string' && body.hpField.trim().length > 0) {
    return true;
  }
  const ua = String(req.headers['user-agent'] ?? '').toLowerCase();
  if (!ua || /sqlmap|nikto|nuclei|masscan|nmap|dirbuster|gobuster|wpscan|acunetix|havij/i.test(ua)) {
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
  if (
    allowSvgPrefix &&
    (/^(?:svg:[a-z0-9_-]{1,32}|doc_[a-z0-9_-]{4,80}|gdrive_[a-z0-9_-]{4,140})$/i.test(
      trimmed,
    ))
  ) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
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
      };
    });
  }

  return { valid: true, data: clean };
}

import express, { type NextFunction, type Request, type Response } from 'express';
import {
  computePasswordTag,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifyPasswordTag,
  verifyPlaintextConstantTime,
  verifySessionToken,
  type SessionPayload,
} from './auth.ts';
import {
  clearAuthFailure,
  createRateLimiter,
  getAuthLockoutStatus,
  getClientIp,
  isBotLikeAuthRequest,
  recordAuthFailure,
  safeMediaUrl,
  safeSocialUrl,
  sanitizeBackupPayload,
  sanitizeFileName,
  securityHeadersMiddleware,
  stripPrototypePollution,
  verifyBase64FileMagic,
} from './security.ts';
import { dbStore, isSupabaseConfigured } from './store.ts';
import { GAME_META } from '../src/lib/assets.ts';
import { calculateMatchTotalPoints } from '../src/lib/scoring.ts';
import type {
  BracketStage,
  CommitteeRole,
  DocumentMimeType,
  GameSlug,
  MatchStatus,
  MlBracketMatch,
  PostCategory,
  Season,
} from '../src/types/database.ts';

function stripEnvQuotes(val: string | undefined): string {
  const s = val?.trim() ?? '';
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

interface AuthedRequest extends Request {
  authUser?: SessionPayload;
}

const VALID_GAMES = new Set<string>(['pubgm', 'ml', 'ff']);
const VALID_POST_GAMES = new Set<string>(['all', 'pubgm', 'ml', 'ff']);
const VALID_ROLES = new Set<string>([
  'super_admin',
  'panitia_pubgm',
  'panitia_ml',
  'panitia_ff',
]);
const VALID_POST_CATEGORIES = new Set<string>([
  'PENGUMUMAN',
  'JADWAL',
  'HASIL',
  'ATURAN',
]);
const VALID_STAGES = new Set<string>([
  'GROUP',
  'QUARTERFINAL',
  'SEMIFINAL',
  'FINAL',
  'THIRD_PLACE',
]);
const VALID_STATUSES = new Set<string>(['DONE', 'LIVE', 'WAITING']);

function canManageGame(role: CommitteeRole, game: GameSlug): boolean {
  if (role === 'super_admin') return true;
  if (role === 'panitia_pubgm' && game === 'pubgm') return true;
  if (role === 'panitia_ml' && game === 'ml') return true;
  if (role === 'panitia_ff' && game === 'ff') return true;
  return false;
}

function roleLabel(role: CommitteeRole): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'panitia_pubgm':
      return 'Panitia PUBG';
    case 'panitia_ml':
      return 'Panitia ML';
    case 'panitia_ff':
      return 'Panitia FF';
  }
}

const SESSION_COOKIE_NAME = 'ep_session';
const SESSION_TTL_SECONDS = 60 * 60 * 12;

function parseCookieValue(req: Request, cookieName: string): string | null {
  const raw = req.headers.cookie;
  if (!raw || typeof raw !== 'string') return null;
  for (const part of raw.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === cookieName) {
      const val = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return val;
      }
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] ?? '').toLowerCase();
  return proto.split(',').some((p) => p.trim() === 'https');
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const https = isHttpsRequest(req);
  const attrs = https
    ? [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        'Path=/',
        `Max-Age=${SESSION_TTL_SECONDS}`,
        'HttpOnly',
        'Secure',
        'SameSite=None',
        'Partitioned',
      ]
    : [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        'Path=/',
        `Max-Age=${SESSION_TTL_SECONDS}`,
        'HttpOnly',
        'SameSite=Lax',
      ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const attrs = https
    ? [
        `${SESSION_COOKIE_NAME}=`,
        'Path=/',
        'Max-Age=0',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
        'HttpOnly',
        'Secure',
        'SameSite=None',
        'Partitioned',
      ]
    : [
        `${SESSION_COOKIE_NAME}=`,
        'Path=/',
        'Max-Age=0',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
        'HttpOnly',
        'SameSite=Lax',
      ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function hasValidCookieCsrf(req: Request): boolean {
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'EsportPeninjauanWeb') return true;
  const origin = req.headers.origin;
  const expectedHost = String(
    req.headers['x-forwarded-host'] ?? req.headers.host ?? '',
  )
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (typeof origin === 'string' && expectedHost) {
    try {
      const parsed = new URL(origin);
      if (parsed.host.toLowerCase() === expectedHost) return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function resolveSessionUser(
  req: Request,
): Promise<{ user: SessionPayload; viaCookie: boolean } | null> {
  const header = req.headers.authorization;
  let token: string | null = null;
  let viaCookie = false;

  if (header && header.startsWith('Bearer ')) {
    token = header.slice(7).trim();
  } else {
    const cookieToken = parseCookieValue(req, SESSION_COOKIE_NAME);
    if (cookieToken) {
      token = cookieToken;
      viaCookie = true;
    }
  }

  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  if (payload.sub === 'env_super_admin') {
    const envPass = stripEnvQuotes(process.env.ADMIN_PASSWORD);
    if (!envPass) return null;
    try {
      const persisted = await dbStore.getCommitteeById('acc_super_admin_primary');
      if (persisted) {
        if (
          !persisted.active ||
          !verifyPasswordTag(computePasswordTag(persisted.passwordHash), payload.tv)
        ) {
          return null;
        }
        return {
          user: {
            sub: persisted.id,
            username: persisted.username,
            email: persisted.email,
            displayName: persisted.displayName,
            role: persisted.role,
            avatarUrl: persisted.avatarUrl ?? null,
            avatarFileId: persisted.avatarFileId ?? null,
            exp: payload.exp,
          },
          viaCookie,
        };
      }
    } catch {
      // Ignore if committee_accounts table is not created yet
    }
    if (!verifyPasswordTag(computePasswordTag(envPass), payload.tv)) {
      return null;
    }
    return { user: payload, viaCookie };
  }

  const acc = await dbStore.getCommitteeById(payload.sub);
  if (
    !acc ||
    !acc.active ||
    !verifyPasswordTag(computePasswordTag(acc.passwordHash), payload.tv)
  ) {
    return null;
  }
  return {
    user: {
      sub: acc.id,
      username: acc.username,
      email: acc.email,
      displayName: acc.displayName,
      role: acc.role,
      avatarUrl: acc.avatarUrl ?? null,
      avatarFileId: acc.avatarFileId ?? null,
      exp: payload.exp,
    },
    viaCookie,
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const resolved = await resolveSessionUser(req);
    if (!resolved) {
      res.status(401).json({ error: 'Autentikasi diperlukan. Silakan login kembali.' });
      return;
    }
    if (
      resolved.viaCookie &&
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      !hasValidCookieCsrf(req)
    ) {
      res.status(403).json({ error: 'Permintaan lintas-asal tidak diizinkan.' });
      return;
    }
    req.authUser = resolved.user;
    next();
  } catch (err) {
    console.error('[AuthMiddleware]', err);
    res.status(500).json({ error: 'Gagal memverifikasi sesi login.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'super_admin') {
    res.status(403).json({ error: 'Akses khusus Super Admin.' });
    return;
  }
  next();
}

function cleanId(val: unknown): string {
  const s = typeof val === 'string' ? val.trim() : '';
  if (!/^[a-zA-Z0-9._@-]{2,128}$/.test(s)) return '';
  return s;
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '10mb' }));
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripPrototypePollution(req.body);
    }
    next();
  });

  const authLimiter = createRateLimiter({
    name: 'auth',
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: 'Terlalu banyak percobaan autentikasi dari IP Anda.',
  });
  const writeLimiter = createRateLimiter({
    name: 'write',
    windowMs: 60 * 1000,
    max: 60,
    message: 'Terlalu banyak permintaan penulisan data.',
  });
  const readLimiter = createRateLimiter({
    name: 'read',
    windowMs: 60 * 1000,
    max: 240,
    message: 'Terlalu banyak permintaan pembacaan data.',
  });

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    if (req.method === 'GET' || req.method === 'HEAD') {
      readLimiter(req, res, next);
      return;
    }
    if (!req.path.startsWith('/auth/')) {
      writeLimiter(req, res, next);
      return;
    }
    next();
  });

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================
  app.get('/api/auth/status', async (req: Request, res: Response) => {
    try {
      const envPass = stripEnvQuotes(process.env.ADMIN_PASSWORD);
      const [hasAdmin, activeSession] = await Promise.all([
        envPass ? Promise.resolve(true) : dbStore.hasAnySuperAdmin(),
        resolveSessionUser(req).catch(() => null),
      ]);
      const activeUser = activeSession
        ? {
            sub: activeSession.user.sub,
            username: activeSession.user.username,
            email: activeSession.user.email,
            displayName: activeSession.user.displayName,
            role: activeSession.user.role,
            avatarUrl: activeSession.user.avatarUrl ?? null,
            avatarFileId: activeSession.user.avatarFileId ?? null,
          }
        : null;
      res.json({
        needsAdminSetup: !hasAdmin,
        supabaseConfigured: isSupabaseConfigured,
        ephemeralStorageWarning: Boolean(process.env.VERCEL && !isSupabaseConfigured),
        user: activeUser,
      });
    } catch (err) {
      console.error('[GET /api/auth/status]', err);
      res.status(500).json({
        error: 'Gagal memeriksa status database. Pastikan schema Supabase sudah dijalankan.',
      });
    }
  });

  app.post('/api/auth/bootstrap-admin', authLimiter, async (req: Request, res: Response) => {
    try {
      if (!hasValidCookieCsrf(req) || isBotLikeAuthRequest(req)) {
        res.status(403).json({ error: 'Permintaan otomatis atau lintas-asal ditolak oleh sistem keamanan.' });
        return;
      }
      const envPass = stripEnvQuotes(process.env.ADMIN_PASSWORD);
      if (envPass || (await dbStore.hasAnySuperAdmin())) {
        res.status(409).json({
          error: 'Akun Admin awal sudah diaktifkan. Silakan login menggunakan form masuk.',
        });
        return;
      }

      const rawUsername = String(req.body?.username ?? '')
        .trim()
        .toLowerCase();
      const password = String(req.body?.password ?? '');
      const displayName = String(req.body?.displayName ?? 'Super Admin').trim();

      if (!/^[a-z0-9._@-]{3,80}$/.test(rawUsername)) {
        res.status(400).json({
          error: 'Username minimal 3 karakter (huruf, angka, titik, garis bawah, atau email).',
        });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({
          error: 'Password harus antara 6 hingga 128 karakter.',
        });
        return;
      }

      const email = rawUsername.includes('@')
        ? rawUsername
        : `${rawUsername}@esportpeninjauan.local`;
      const id = `acc_admin_${Date.now()}`;
      const passwordHash = hashPassword(password);

      await dbStore.upsertCommitteeAccount({
        id,
        username: rawUsername,
        email,
        displayName: displayName.slice(0, 80) || 'Super Admin',
        passwordHash,
        role: 'super_admin',
        skReference: 'SK-PUSAT-ADMIN',
        active: true,
        assignedBy: 'first_run_bootstrap',
      });

      const userPayload = {
        sub: id,
        username: rawUsername,
        email,
        displayName: displayName.slice(0, 80) || 'Super Admin',
        role: 'super_admin' as CommitteeRole,
        avatarUrl: null,
        avatarFileId: null,
      };
      const token = signSessionToken(
        { ...userPayload, tv: computePasswordTag(passwordHash) },
        SESSION_TTL_SECONDS,
      );
      setSessionCookie(req, res, token);
      res.status(201).json({ token, user: userPayload });
    } catch (err) {
      console.error('[POST /api/auth/bootstrap-admin]', err);
      res.status(500).json({ error: 'Gagal mengaktifkan akun Admin awal.' });
    }
  });

  app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
    try {
      if (!hasValidCookieCsrf(req) || isBotLikeAuthRequest(req)) {
        res.status(403).json({ error: 'Permintaan otomatis atau lintas-asal ditolak oleh sistem keamanan.' });
        return;
      }
      const identifier = String(req.body?.identifier ?? '')
        .trim()
        .toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!identifier || !password) {
        res.status(400).json({ error: 'Username/Email dan password wajib diisi.' });
        return;
      }
      if (identifier.length > 160 || password.length > 256) {
        res.status(401).json({ error: 'Username/Email atau password salah.' });
        return;
      }

      const clientIp = getClientIp(req);
      const lockout = getAuthLockoutStatus(clientIp, identifier);
      if (lockout.locked) {
        res.setHeader('Retry-After', String(lockout.retryAfterSec));
        res.status(429).json({
          error: `Akun/IP sementara dikunci karena terlalu banyak percobaan gagal. Coba lagi dalam ${Math.ceil(lockout.retryAfterSec / 60)} menit.`,
        });
        return;
      }

      const envAdminPass = stripEnvQuotes(process.env.ADMIN_PASSWORD);
      const envAdminUser = (stripEnvQuotes(process.env.ADMIN_USERNAME) || 'admin').toLowerCase();

      // Check persisted DB account first (supports custom/reset email, password & avatar)
      let dbAcc: Awaited<ReturnType<typeof dbStore.findCommitteeByIdentifier>> = null;
      let primaryAdminInDb: Awaited<ReturnType<typeof dbStore.getCommitteeById>> = null;
      try {
        dbAcc = await dbStore.findCommitteeByIdentifier(identifier);
        if (!dbAcc && (identifier === envAdminUser || identifier === `${envAdminUser}@esportpeninjauan.local`)) {
          primaryAdminInDb = await dbStore.getCommitteeById('acc_super_admin_primary');
        }
      } catch {
        // DB table may not be initialized yet; allow env fallback below if configured
        dbAcc = null;
      }

      const matchedDbAcc = dbAcc ?? primaryAdminInDb;
      if (matchedDbAcc) {
        if (!verifyPassword(password, matchedDbAcc.passwordHash)) {
          recordAuthFailure(clientIp, identifier);
          res.status(401).json({ error: 'Username/Email atau password salah.' });
          return;
        }
        if (!matchedDbAcc.active) {
          res.status(403).json({
            error: 'Akun panitia ini sedang dinonaktifkan oleh Super Admin.',
          });
          return;
        }
        clearAuthFailure(clientIp, identifier);
        const userPayload = {
          sub: matchedDbAcc.id,
          username: matchedDbAcc.username,
          email: matchedDbAcc.email,
          displayName: matchedDbAcc.displayName,
          role: matchedDbAcc.role,
          avatarUrl: matchedDbAcc.avatarUrl ?? null,
          avatarFileId: matchedDbAcc.avatarFileId ?? null,
        };
        const token = signSessionToken(
          { ...userPayload, tv: computePasswordTag(matchedDbAcc.passwordHash) },
          SESSION_TTL_SECONDS,
        );
        setSessionCookie(req, res, token);
        res.json({ token, user: userPayload });
        return;
      }

      // Env Super Admin fallback when no persisted primary admin overrides it yet
      if (
        envAdminPass &&
        (identifier === envAdminUser || identifier === `${envAdminUser}@esportpeninjauan.local`) &&
        verifyPlaintextConstantTime(password, envAdminPass)
      ) {
        clearAuthFailure(clientIp, identifier);
        const userPayload = {
          sub: 'env_super_admin',
          username: envAdminUser,
          email: envAdminUser.includes('@')
            ? envAdminUser
            : `${envAdminUser}@esportpeninjauan.local`,
          displayName: 'Super Admin',
          role: 'super_admin' as CommitteeRole,
          avatarUrl: null,
          avatarFileId: null,
        };
        const token = signSessionToken(
          { ...userPayload, tv: computePasswordTag(envAdminPass) },
          SESSION_TTL_SECONDS,
        );
        setSessionCookie(req, res, token);
        res.json({ token, user: userPayload });
        return;
      }

      recordAuthFailure(clientIp, identifier);
      res.status(401).json({ error: 'Username/Email atau password salah.' });
    } catch (err) {
      console.error('[POST /api/auth/login]', err);
      res.status(500).json({ error: 'Gagal memproses login.' });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!hasValidCookieCsrf(req)) {
      res.status(403).json({ error: 'Permintaan lintas-asal tidak diizinkan.' });
      return;
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    try {
      const resolved = await resolveSessionUser(req);
      if (!resolved) {
        res.status(401).json({ error: 'Sesi tidak valid atau berakhir.' });
        return;
      }
      const { tv: _tv, ...safeUser } = resolved.user;
      res.json({ user: safeUser });
    } catch (err) {
      console.error('[GET /api/auth/me]', err);
      res.status(500).json({ error: 'Gagal memeriksa sesi.' });
    }
  });

  app.patch('/api/auth/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const currentUser = req.authUser!;
      const displayName = String(req.body?.displayName ?? currentUser.displayName)
        .trim()
        .slice(0, 80);
      const nextEmail = String(req.body?.email ?? currentUser.email)
        .trim()
        .toLowerCase();
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '');
      const avatarFileId =
        req.body?.avatarFileId !== undefined
          ? cleanId(req.body.avatarFileId) || null
          : currentUser.avatarFileId ?? null;
      const avatarUrl =
        avatarFileId
          ? null
          : req.body?.avatarUrl !== undefined
            ? safeMediaUrl(req.body.avatarUrl)
            : currentUser.avatarUrl ?? null;

      if (displayName.length < 2) {
        res.status(400).json({ error: 'Nama tampilan minimal 2 karakter.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail) || nextEmail.length > 140) {
        res.status(400).json({ error: 'Format alamat email baru tidak valid.' });
        return;
      }

      const emailChanged = nextEmail !== currentUser.email.toLowerCase();
      const passwordChanged = newPassword.length > 0;

      if (passwordChanged && (newPassword.length < 6 || newPassword.length > 128)) {
        res.status(400).json({ error: 'Password baru harus antara 6 hingga 128 karakter.' });
        return;
      }

      const envAdminPass = stripEnvQuotes(process.env.ADMIN_PASSWORD);

      if (currentUser.sub === 'env_super_admin') {
        if (!envAdminPass) {
          res.status(401).json({ error: 'Konfigurasi password admin server tidak valid.' });
          return;
        }
        if ((emailChanged || passwordChanged) && !verifyPlaintextConstantTime(currentPassword, envAdminPass)) {
          res.status(401).json({
            error: 'Masukkan password saat ini dengan benar untuk mengubah email atau password.',
          });
          return;
        }

        const hashToSave = hashPassword(passwordChanged ? newPassword : envAdminPass);
        const primaryId = 'acc_super_admin_primary';
        await dbStore.upsertCommitteeAccount({
          id: primaryId,
          username: currentUser.username,
          email: nextEmail,
          displayName,
          passwordHash: hashToSave,
          role: 'super_admin',
          skReference: 'SK-PUSAT-ADMIN',
          avatarUrl,
          avatarFileId,
          active: true,
          assignedBy: 'profile_self_update',
        });

        const updatedUser = {
          sub: primaryId,
          username: currentUser.username,
          email: nextEmail,
          displayName,
          role: 'super_admin' as CommitteeRole,
          avatarUrl,
          avatarFileId,
        };
        const token = signSessionToken(
          { ...updatedUser, tv: computePasswordTag(hashToSave) },
          SESSION_TTL_SECONDS,
        );
        setSessionCookie(req, res, token);
        res.json({ token, user: updatedUser });
        return;
      }

      const acc = await dbStore.getCommitteeById(currentUser.sub);
      if (!acc) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }

      if ((emailChanged || passwordChanged) && !verifyPassword(currentPassword, acc.passwordHash)) {
        res.status(401).json({
          error: 'Password saat ini salah. Verifikasi password diperlukan untuk reset email/password.',
        });
        return;
      }

      if (emailChanged) {
        const collision = await dbStore.findCommitteeByIdentifier(nextEmail);
        if (collision && collision.id !== acc.id) {
          res.status(409).json({ error: 'Email tersebut sudah digunakan akun lain.' });
          return;
        }
      }

      const nextPasswordHash = passwordChanged ? hashPassword(newPassword) : acc.passwordHash;
      const updated = await dbStore.updateCommitteeProfile(acc.id, {
        displayName,
        email: nextEmail,
        avatarUrl,
        avatarFileId,
        ...(passwordChanged ? { passwordHash: nextPasswordHash } : {}),
      });

      const resolved = updated ?? acc;
      const updatedUser = {
        sub: resolved.id,
        username: resolved.username,
        email: resolved.email,
        displayName: resolved.displayName,
        role: resolved.role,
        avatarUrl: resolved.avatarUrl ?? null,
        avatarFileId: resolved.avatarFileId ?? null,
      };
      const token = signSessionToken(
        {
          ...updatedUser,
          tv: computePasswordTag(resolved.passwordHash || nextPasswordHash),
        },
        SESSION_TTL_SECONDS,
      );
      setSessionCookie(req, res, token);
      res.json({ token, user: updatedUser });
    } catch (err) {
      console.error('[PATCH /api/auth/profile]', err);
      res.status(500).json({
        error: 'Gagal memperbarui profil akun. Pastikan skema tabel Supabase sudah dijalankan.',
      });
    }
  });

  app.post('/api/auth/reset-credentials', authLimiter, async (req: Request, res: Response) => {
    try {
      if (!hasValidCookieCsrf(req) || isBotLikeAuthRequest(req)) {
        res.status(403).json({ error: 'Permintaan otomatis atau lintas-asal ditolak oleh sistem keamanan.' });
        return;
      }
      const identifier = String(req.body?.identifier ?? '')
        .trim()
        .toLowerCase();
      const currentPassword = String(req.body?.currentPassword ?? '');
      const newEmailRaw = String(req.body?.newEmail ?? '')
        .trim()
        .toLowerCase();
      const newPassword = String(req.body?.newPassword ?? '');

      if (!identifier || !currentPassword) {
        res.status(400).json({
          error: 'Username/Email akun dan password saat ini (atau kunci pemulihan) wajib diisi.',
        });
        return;
      }
      if (identifier.length > 160 || currentPassword.length > 256) {
        res.status(401).json({ error: 'Username/Email atau password verifikasi tidak cocok.' });
        return;
      }
      if (!newEmailRaw && !newPassword) {
        res.status(400).json({
          error: 'Masukkan email baru dan/atau password baru yang ingin disimpan.',
        });
        return;
      }
      if (newEmailRaw && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmailRaw) || newEmailRaw.length > 140)) {
        res.status(400).json({ error: 'Format email baru tidak valid.' });
        return;
      }
      if (newPassword && (newPassword.length < 6 || newPassword.length > 128)) {
        res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        return;
      }

      const clientIp = getClientIp(req);
      const lockout = getAuthLockoutStatus(clientIp, identifier);
      if (lockout.locked) {
        res.setHeader('Retry-After', String(lockout.retryAfterSec));
        res.status(429).json({
          error: `Terlalu banyak percobaan reset gagal. Coba lagi dalam ${Math.ceil(lockout.retryAfterSec / 60)} menit.`,
        });
        return;
      }

      const envAdminPass = stripEnvQuotes(process.env.ADMIN_PASSWORD);
      const envAdminUser = (stripEnvQuotes(process.env.ADMIN_USERNAME) || 'admin').toLowerCase();

      const acc = await dbStore.findCommitteeByIdentifier(identifier);
      if (acc) {
        const matchesAccountPass = verifyPassword(currentPassword, acc.passwordHash);
        const matchesEnvRecovery =
          acc.role === 'super_admin' &&
          Boolean(envAdminPass) &&
          verifyPlaintextConstantTime(currentPassword, envAdminPass);

        if (!matchesAccountPass && !matchesEnvRecovery) {
          recordAuthFailure(clientIp, identifier);
          res.status(401).json({
            error: 'Username/Email atau password verifikasi tidak cocok.',
          });
          return;
        }

        if (newEmailRaw && newEmailRaw !== acc.email) {
          const collision = await dbStore.findCommitteeByIdentifier(newEmailRaw);
          if (collision && collision.id !== acc.id) {
            res.status(409).json({ error: 'Email baru sudah dipakai akun lain.' });
            return;
          }
        }

        await dbStore.updateCommitteeProfile(acc.id, {
          ...(newEmailRaw ? { email: newEmailRaw } : {}),
          ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}),
        });

        clearAuthFailure(clientIp, identifier);
        res.json({
          ok: true,
          message: 'Email dan/atau password berhasil direset. Silakan login dengan kredensial baru.',
        });
        return;
      }

      if (
        envAdminPass &&
        (identifier === envAdminUser || identifier === `${envAdminUser}@esportpeninjauan.local`) &&
        verifyPlaintextConstantTime(currentPassword, envAdminPass)
      ) {
        const resolvedEmail =
          newEmailRaw ||
          (envAdminUser.includes('@')
            ? envAdminUser
            : `${envAdminUser}@esportpeninjauan.local`);
        await dbStore.upsertCommitteeAccount({
          id: 'acc_super_admin_primary',
          username: envAdminUser,
          email: resolvedEmail,
          displayName: 'Super Admin',
          passwordHash: hashPassword(newPassword || envAdminPass),
          role: 'super_admin',
          skReference: 'SK-PUSAT-ADMIN',
          avatarUrl: null,
          avatarFileId: null,
          active: true,
          assignedBy: 'credentials_reset',
        });
        clearAuthFailure(clientIp, identifier);
        res.json({
          ok: true,
          message: 'Email dan/atau password Admin berhasil diperbarui. Silakan login kembali.',
        });
        return;
      }

      recordAuthFailure(clientIp, identifier);
      res.status(401).json({ error: 'Username/Email atau password verifikasi tidak cocok.' });
    } catch (err) {
      console.error('[POST /api/auth/reset-credentials]', err);
      res.status(500).json({ error: 'Gagal mereset email & password.' });
    }
  });

  // =========================================================================
  // PUBLIC READ ROUTES
  // =========================================================================
  app.get('/api/seasons', async (_req: Request, res: Response) => {
    try {
      const data = await dbStore.listSeasons();
      res.json(data);
    } catch (err) {
      console.error('[GET /api/seasons]', err);
      res.status(500).json({ error: 'Gagal memuat daftar season.' });
    }
  });

  app.get('/api/posts', async (req: Request, res: Response) => {
    const seasonId = cleanId(req.query.seasonId);
    if (!seasonId) {
      res.json([]);
      return;
    }
    try {
      res.json(await dbStore.listPosts(seasonId));
    } catch (err) {
      console.error('[GET /api/posts]', err);
      res.status(500).json({ error: 'Gagal memuat postingan.' });
    }
  });

  app.get('/api/teams', async (req: Request, res: Response) => {
    const seasonId = cleanId(req.query.seasonId);
    const game =
      typeof req.query.game === 'string' && VALID_GAMES.has(req.query.game)
        ? (req.query.game as GameSlug)
        : undefined;
    if (!seasonId) {
      res.json([]);
      return;
    }
    try {
      res.json(await dbStore.listTeams(seasonId, game));
    } catch (err) {
      console.error('[GET /api/teams]', err);
      res.status(500).json({ error: 'Gagal memuat tim.' });
    }
  });

  app.get('/api/players', async (req: Request, res: Response) => {
    const seasonId = cleanId(req.query.seasonId);
    const game =
      typeof req.query.game === 'string' && VALID_GAMES.has(req.query.game)
        ? (req.query.game as GameSlug)
        : undefined;
    if (!seasonId) {
      res.json([]);
      return;
    }
    try {
      res.json(await dbStore.listPlayers(seasonId, game));
    } catch (err) {
      console.error('[GET /api/players]', err);
      res.status(500).json({ error: 'Gagal memuat pemain.' });
    }
  });

  app.get('/api/match-results', async (req: Request, res: Response) => {
    const seasonId = cleanId(req.query.seasonId);
    const game = req.query.game;
    if (!seasonId || (game !== 'pubgm' && game !== 'ff')) {
      res.json([]);
      return;
    }
    try {
      res.json(await dbStore.listMatchResults(seasonId, game));
    } catch (err) {
      console.error('[GET /api/match-results]', err);
      res.status(500).json({ error: 'Gagal memuat hasil pertandingan.' });
    }
  });

  app.get('/api/match-player-logs', async (req: Request, res: Response) => {
    const seasonId = cleanId(req.query.seasonId);
    const game = req.query.game;
    if (!seasonId || (game !== 'pubgm' && game !== 'ff')) {
      res.json([]);
      return;
    }
    try {
      res.json(await dbStore.listMatchPlayerLogs(seasonId, game));
    } catch (err) {
      console.error('[GET /api/match-player-logs]', err);
      res.status(500).json({ error: 'Gagal memuat log eliminasi pemain.' });
    }
  });

  app.get('/api/ml-brackets', async (req: Request, res: Response) => {
    const seasonId = cleanId(req.query.seasonId);
    if (!seasonId) {
      res.json([]);
      return;
    }
    try {
      res.json(await dbStore.listMlBrackets(seasonId));
    } catch (err) {
      console.error('[GET /api/ml-brackets]', err);
      res.status(500).json({ error: 'Gagal memuat bracket Mobile Legends.' });
    }
  });

  app.get('/api/activity-feed', async (req: Request, res: Response) => {
    const seasonId = cleanId(req.query.seasonId);
    if (!seasonId) {
      res.json([]);
      return;
    }
    try {
      res.json(await dbStore.listActivityFeed(seasonId));
    } catch (err) {
      console.error('[GET /api/activity-feed]', err);
      res.status(500).json({ error: 'Gagal memuat feed aktivitas.' });
    }
  });

  app.get('/api/documents/:id', async (req: Request, res: Response) => {
    const docId = cleanId(req.params.id);
    if (!docId) {
      res.status(400).json({ error: 'ID dokumen tidak valid.' });
      return;
    }
    if (docId.startsWith('gdrive_')) {
      res.status(404).json({
        error: 'Berkas ini disimpan di Google Drive. Gunakan modul Google Drive untuk pratinjau.',
      });
      return;
    }
    try {
      const record = await dbStore.getDocument(docId);
      if (!record) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }

      if (record.category === 'team_doc') {
        const resolved = await resolveSessionUser(req);
        const user = resolved?.user;
        const allowed =
          Boolean(user) &&
          (record.game === 'all'
            ? user!.role === 'super_admin'
            : canManageGame(user!.role, record.game));
        if (!allowed) {
          res.status(403).json({
            error: 'Berkas identitas/pembayaran tim hanya dapat diakses panitia berwenang.',
          });
          return;
        }
      }

      const { dataBase64, ...meta } = record;
      res.json({ meta, dataBase64 });
    } catch (err) {
      console.error('[GET /api/documents/:id]', err);
      res.status(500).json({ error: 'Gagal memuat dokumen.' });
    }
  });

  app.get('/api/settings', async (_req: Request, res: Response) => {
    try {
      res.json(await dbStore.getSiteSettings());
    } catch (err) {
      console.error('[GET /api/settings]', err);
      res.status(500).json({ error: 'Gagal memuat pengaturan web.' });
    }
  });

  app.get('/api/notifications', async (_req: Request, res: Response) => {
    try {
      res.json(await dbStore.listRecentNotifications());
    } catch (err) {
      console.warn('[GET /api/notifications fallback]', err);
      res.json([]);
    }
  });

  // =========================================================================
  // PROTECTED ADMIN ROUTES
  // =========================================================================
  app.patch(
    '/api/admin/settings',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const siteName =
          String(req.body?.siteName ?? 'Esport Peninjauan').trim().slice(0, 60) ||
          'Esport Peninjauan';
        const saved = await dbStore.updateSiteSettings({
          siteName,
          webLogoUrl: req.body?.webLogoFileId ? null : safeMediaUrl(req.body?.webLogoUrl),
          webLogoFileId: cleanId(req.body?.webLogoFileId) || null,
          faviconUrl: req.body?.faviconFileId ? null : safeMediaUrl(req.body?.faviconUrl),
          faviconFileId: cleanId(req.body?.faviconFileId) || null,
          pubgmLogoUrl: null,
          pubgmLogoFileId: null,
          mlLogoUrl: null,
          mlLogoFileId: null,
          ffLogoUrl: null,
          ffLogoFileId: null,
          pubgmBannerUrl: req.body?.pubgmBannerFileId
            ? null
            : safeMediaUrl(req.body?.pubgmBannerUrl),
          pubgmBannerFileId: cleanId(req.body?.pubgmBannerFileId) || null,
          mlBannerUrl: req.body?.mlBannerFileId
            ? null
            : safeMediaUrl(req.body?.mlBannerUrl),
          mlBannerFileId: cleanId(req.body?.mlBannerFileId) || null,
          ffBannerUrl: req.body?.ffBannerFileId
            ? null
            : safeMediaUrl(req.body?.ffBannerUrl),
          ffBannerFileId: cleanId(req.body?.ffBannerFileId) || null,
          whatsappUrl: safeSocialUrl(req.body?.whatsappUrl),
          youtubeUrl: safeSocialUrl(req.body?.youtubeUrl),
          tiktokUrl: safeSocialUrl(req.body?.tiktokUrl),
          facebookUrl: safeSocialUrl(req.body?.facebookUrl),
          updatedBy: req.authUser!.sub,
        });
        res.json(saved);
      } catch (err) {
        console.error('[PATCH /api/admin/settings]', err);
        res.status(500).json({ error: 'Gagal menyimpan pengaturan web & logo.' });
      }
    },
  );

  app.get(
    '/api/admin/db-summary',
    requireAuth,
    requireAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const summary = await dbStore.getDbSummary();
        res.json({
          ...summary,
          envStatus: {
            hasSupabaseUrl: Boolean(stripEnvQuotes(process.env.SUPABASE_URL)),
            hasViteSupabaseUrl: Boolean(stripEnvQuotes(process.env.VITE_SUPABASE_URL)),
            hasServiceRoleKey: Boolean(stripEnvQuotes(process.env.SUPABASE_SERVICE_ROLE_KEY)),
            hasViteAnonKey: Boolean(stripEnvQuotes(process.env.VITE_SUPABASE_ANON_KEY)),
            hasAdminPasswordEnv: Boolean(stripEnvQuotes(process.env.ADMIN_PASSWORD)),
          },
        });
      } catch (err) {
        console.error('[GET /api/admin/db-summary]', err);
        res.status(500).json({ error: 'Gagal memuat ringkasan basis data.' });
      }
    },
  );

  app.post(
    '/api/admin/test-supabase',
    requireAuth,
    requireAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        res.json(await dbStore.testSupabaseConnection());
      } catch (err) {
        console.error('[POST /api/admin/test-supabase]', err);
        res.status(500).json({ error: 'Gagal menguji koneksi Supabase.' });
      }
    },
  );

  app.get(
    '/api/admin/backup',
    requireAuth,
    requireAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        res.json(await dbStore.exportBackup());
      } catch (err) {
        console.error('[GET /api/admin/backup]', err);
        res.status(500).json({ error: 'Gagal mengekspor cadangan data.' });
      }
    },
  );

  app.post(
    '/api/admin/restore',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const sanitized = sanitizeBackupPayload(req.body);
        if (!sanitized.valid || !sanitized.data) {
          res.status(400).json({ error: sanitized.error ?? 'Format berkas cadangan JSON tidak valid.' });
          return;
        }
        const result = await dbStore.importBackup(sanitized.data);
        res.json(result);
      } catch (err) {
        console.error('[POST /api/admin/restore]', err);
        res.status(500).json({ error: 'Gagal mengimpor cadangan data.' });
      }
    },
  );
  app.post(
    '/api/seasons',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const gameRaw = String(req.body?.game ?? 'pubgm');
        const game: GameSlug = VALID_GAMES.has(gameRaw) ? (gameRaw as GameSlug) : 'pubgm';
        const name = String(req.body?.name ?? '').trim();
        const seasonNumber = Math.max(1, Math.min(999, Math.floor(Number(req.body?.seasonNumber ?? 1))));
        const prizePool = String(req.body?.prizePool ?? 'Rp 10.000.000').trim();
        const maxTeamsPerGame = Math.max(4, Math.min(64, Math.floor(Number(req.body?.maxTeamsPerGame ?? 16))));
        const startDate = String(req.body?.startDate ?? '');
        const endDate = String(req.body?.endDate ?? '');

        if (name.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
          res.status(400).json({ error: 'Data season tidak valid.' });
          return;
        }

        const id = `season_${game}_${seasonNumber}_${Date.now().toString(36)}`;
        const createdSeason = await dbStore.createSeason({
          id,
          game,
          name: name.slice(0, 120),
          seasonNumber,
          status: 'ACTIVE',
          prizePool: prizePool.slice(0, 60),
          maxTeamsPerGame,
          startDate,
          endDate,
          skFileId: cleanId(req.body?.skFileId) || null,
          skFileName: req.body?.skFileName ? String(req.body.skFileName).slice(0, 200) : null,
          skMimeType:
            req.body?.skMimeType === 'application/pdf' ||
            req.body?.skMimeType === 'image/jpeg' ||
            req.body?.skMimeType === 'image/png'
              ? req.body.skMimeType
              : null,
          createdBy: req.authUser!.sub,
        });

        res.status(201).json({ id, game, season: createdSeason });
      } catch (err) {
        console.error('[POST /api/seasons]', err);
        res.status(500).json({ error: 'Gagal membuat season baru.' });
      }
    },
  );

  app.patch(
    '/api/seasons/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const id = cleanId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'ID season tidak valid.' });
        return;
      }
      try {
        const patch: Parameters<typeof dbStore.updateSeason>[1] = {};
        if (typeof req.body?.game === 'string' && VALID_GAMES.has(req.body.game)) {
          patch.game = req.body.game as GameSlug;
        }
        if (typeof req.body?.name === 'string') {
          const cleanName = req.body.name.trim().slice(0, 120);
          if (cleanName.length < 2) {
            res.status(400).json({ error: 'Nama season minimal 2 karakter.' });
            return;
          }
          patch.name = cleanName;
        }
        if (req.body?.seasonNumber !== undefined) {
          patch.seasonNumber = Math.max(
            1,
            Math.min(999, Math.floor(Number(req.body.seasonNumber))),
          );
        }
        if (typeof req.body?.prizePool === 'string' && req.body.prizePool.trim()) {
          patch.prizePool = req.body.prizePool.trim().slice(0, 60);
        }
        if (req.body?.maxTeamsPerGame !== undefined) {
          patch.maxTeamsPerGame = Math.max(
            4,
            Math.min(64, Math.floor(Number(req.body.maxTeamsPerGame))),
          );
        }
        if (typeof req.body?.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.startDate)) {
          patch.startDate = req.body.startDate;
        }
        if (typeof req.body?.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.endDate)) {
          patch.endDate = req.body.endDate;
        }
        if (req.body?.status === 'ACTIVE' || req.body?.status === 'ARCHIVED') {
          patch.status = req.body.status;
        }
        if (req.body?.skFileId !== undefined) {
          patch.skFileId = cleanId(req.body.skFileId) || null;
          patch.skFileName = req.body.skFileName ? String(req.body.skFileName).slice(0, 200) : null;
          patch.skMimeType =
            req.body.skMimeType === 'application/pdf' ||
            req.body.skMimeType === 'image/jpeg' ||
            req.body.skMimeType === 'image/png'
              ? req.body.skMimeType
              : null;
        }
        const updated = await dbStore.updateSeason(id, patch);
        res.json({ ok: true, season: updated });
      } catch (err) {
        console.error('[PATCH /api/seasons/:id]', err);
        res.status(500).json({ error: 'Gagal memperbarui season.' });
      }
    },
  );

  app.delete(
    '/api/seasons/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const id = cleanId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'ID season tidak valid.' });
        return;
      }
      try {
        await dbStore.deleteSeason(id);
        res.json({ ok: true });
      } catch (err) {
        console.error('[DELETE /api/seasons/:id]', err);
        res.status(500).json({ error: 'Gagal menghapus season.' });
      }
    },
  );

  // ---- COMMITTEE MANAGEMENT ----
  app.get(
    '/api/committee',
    requireAuth,
    requireAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        res.json(await dbStore.listCommitteeUsers());
      } catch (err) {
        console.error('[GET /api/committee]', err);
        res.status(500).json({ error: 'Gagal memuat daftar panitia.' });
      }
    },
  );

  app.post(
    '/api/committee',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const username = String(req.body?.username ?? '')
          .trim()
          .toLowerCase();
        const email = String(req.body?.email ?? '')
          .trim()
          .toLowerCase();
        const password = String(req.body?.password ?? '');
        const displayName = String(req.body?.displayName ?? '').trim();
        const role = String(req.body?.role ?? '');
        const skReference = String(req.body?.skReference ?? 'SK-EP-2026').trim();

        const resolvedUsername = username || email;
        const resolvedEmail =
          email ||
          (resolvedUsername.includes('@')
            ? resolvedUsername
            : `${resolvedUsername}@esportpeninjauan.local`);

        if (!/^[a-z0-9._@-]{3,80}$/.test(resolvedUsername)) {
          res.status(400).json({ error: 'Username atau email tidak valid.' });
          return;
        }
        if (!VALID_ROLES.has(role)) {
          res.status(400).json({ error: 'Role panitia tidak valid.' });
          return;
        }

        const existing =
          (await dbStore.findCommitteeByIdentifier(resolvedUsername)) ??
          (await dbStore.findCommitteeByIdentifier(resolvedEmail));
        if (!existing && password.length < 6) {
          res.status(400).json({
            error: 'Password awal minimal 6 karakter wajib diisi untuk akun baru.',
          });
          return;
        }
        if (password && password.length < 6) {
          res.status(400).json({ error: 'Password minimal 6 karakter.' });
          return;
        }

        const passwordHash = password ? hashPassword(password) : existing!.passwordHash;
        const id =
          existing?.id ?? `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

        const createdUser = {
          id,
          username: resolvedUsername,
          email: resolvedEmail,
          displayName: (displayName || resolvedUsername.split('@')[0]).slice(0, 100),
          role: role as CommitteeRole,
          skReference: skReference.slice(0, 120) || 'SK-EP-2026',
          active: true,
          assignedBy: req.authUser!.sub,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await dbStore.upsertCommitteeAccount({
          id: createdUser.id,
          username: createdUser.username,
          email: createdUser.email,
          displayName: createdUser.displayName,
          passwordHash,
          role: createdUser.role,
          skReference: createdUser.skReference,
          active: createdUser.active,
          assignedBy: createdUser.assignedBy,
        });

        res.status(201).json({ id, username: resolvedUsername, user: createdUser });
      } catch (err) {
        console.error('[POST /api/committee]', err);
        res.status(500).json({ error: 'Gagal menyimpan akun panitia.' });
      }
    },
  );

  app.patch(
    '/api/committee/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const id = cleanId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'ID panitia tidak valid.' });
        return;
      }
      try {
        const target = await dbStore.getCommitteeById(id);
        if (!target) {
          res.status(404).json({ error: 'Akun panitia tidak ditemukan.' });
          return;
        }

        const body = req.body ?? {};
        const patch: {
          username?: string;
          email?: string;
          displayName?: string;
          role?: CommitteeRole;
          skReference?: string;
          active?: boolean;
          passwordHash?: string;
          assignedBy?: string;
        } = {};

        if (body.username !== undefined) {
          const username = String(body.username).trim().toLowerCase();
          if (!/^[a-z0-9._@-]{3,80}$/.test(username)) {
            res.status(400).json({ error: 'Format username tidak valid.' });
            return;
          }
          const conflict = await dbStore.findCommitteeByIdentifier(username);
          if (conflict && conflict.id !== id) {
            res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
            return;
          }
          patch.username = username;
        }

        if (body.email !== undefined) {
          const email = String(body.email).trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 140) {
            res.status(400).json({ error: 'Format email tidak valid.' });
            return;
          }
          const conflict = await dbStore.findCommitteeByIdentifier(email);
          if (conflict && conflict.id !== id) {
            res.status(409).json({ error: 'Email sudah digunakan akun lain.' });
            return;
          }
          patch.email = email;
        }

        if (body.displayName !== undefined) {
          const displayName = String(body.displayName).trim();
          if (displayName.length < 2 || displayName.length > 100) {
            res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
            return;
          }
          patch.displayName = displayName;
        }

        if (body.role !== undefined) {
          const role = String(body.role);
          if (!VALID_ROLES.has(role)) {
            res.status(400).json({ error: 'Peran panitia tidak valid.' });
            return;
          }
          patch.role = role as CommitteeRole;
        }

        if (body.skReference !== undefined) {
          const skReference = String(body.skReference).trim().slice(0, 120);
          if (!skReference) {
            res.status(400).json({ error: 'Nomor SK wajib diisi.' });
            return;
          }
          patch.skReference = skReference;
        }

        if (body.active !== undefined) {
          patch.active = Boolean(body.active);
        }

        if (typeof body.password === 'string' && body.password.length > 0) {
          if (body.password.length < 6 || body.password.length > 128) {
            res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
            return;
          }
          patch.passwordHash = hashPassword(body.password);
        }

        if (
          id === req.authUser!.sub &&
          ((patch.role !== undefined && patch.role !== 'super_admin') ||
            patch.active === false)
        ) {
          res.status(400).json({
            error: 'Tidak dapat menonaktifkan atau menurunkan peran akun Anda sendiri.',
          });
          return;
        }

        if (Object.keys(patch).length === 0) {
          res.status(400).json({ error: 'Tidak ada data yang diperbarui.' });
          return;
        }

        patch.assignedBy = req.authUser!.sub;
        const updated = await dbStore.updateCommitteeProfile(id, patch);
        if (!updated) {
          res.status(404).json({ error: 'Akun panitia tidak ditemukan.' });
          return;
        }
        const { passwordHash: _ignored, ...safeUser } = updated;
        res.json({ ok: true, user: safeUser });
      } catch (err) {
        console.error('[PATCH /api/committee/:id]', err);
        res.status(500).json({ error: 'Gagal memperbarui akun panitia.' });
      }
    },
  );

  app.patch(
    '/api/committee/:id/credentials',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const id = cleanId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'ID akun tidak valid.' });
        return;
      }
      try {
        const email = String(req.body?.email ?? '')
          .trim()
          .toLowerCase();
        const password = String(req.body?.password ?? '');
        if (!email && !password) {
          res.status(400).json({ error: 'Isi email baru atau kata sandi baru.' });
          return;
        }
        if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 140)) {
          res.status(400).json({ error: 'Format email baru tidak valid.' });
          return;
        }
        if (email) {
          const conflict = await dbStore.findCommitteeByIdentifier(email);
          if (conflict && conflict.id !== id) {
            res.status(409).json({ error: 'Email sudah digunakan akun lain.' });
            return;
          }
        }
        if (password && (password.length < 6 || password.length > 128)) {
          res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
          return;
        }
        await dbStore.updateCommitteeProfile(id, {
          ...(email ? { email } : {}),
          ...(password ? { passwordHash: hashPassword(password) } : {}),
        });
        res.json({ ok: true });
      } catch (err) {
        console.error('[PATCH /api/committee/:id/credentials]', err);
        res.status(500).json({ error: 'Gagal memperbarui email/kata sandi akun panitia.' });
      }
    },
  );

  // ---- ADMIN POSTS ----
  app.post(
    '/api/posts',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const seasonId = cleanId(req.body?.seasonId);
        const game = String(req.body?.game ?? 'all');
        const category = String(req.body?.category ?? 'PENGUMUMAN');
        const title = String(req.body?.title ?? '').trim();
        const content = String(req.body?.content ?? '').trim();
        const coverImageUrl = safeMediaUrl(req.body?.coverImageUrl);
        const coverFileId = cleanId(req.body?.coverFileId) || null;
        const pinned = Boolean(req.body?.pinned);

        if (!seasonId || !VALID_POST_GAMES.has(game) || !VALID_POST_CATEGORIES.has(category)) {
          res.status(400).json({ error: 'Parameter postingan tidak valid.' });
          return;
        }
        if (title.length < 2 || title.length > 140 || content.length < 5 || content.length > 2500) {
          res.status(400).json({ error: 'Judul atau isi postingan tidak memenuhi panjang minimal.' });
          return;
        }

        const id = `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const nowIso = new Date().toISOString();
        const createdPost = {
          id,
          seasonId,
          game: game as GameSlug | 'all',
          title,
          content,
          category: category as PostCategory,
          coverImageUrl,
          coverFileId,
          pinned,
          authorName: req.authUser!.displayName,
          createdBy: req.authUser!.sub,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await dbStore.createPost(createdPost);
        res.status(201).json({ id, post: createdPost });
      } catch (err) {
        console.error('[POST /api/posts]', err);
        res.status(500).json({ error: 'Gagal mempublikasikan postingan.' });
      }
    },
  );

  app.patch(
    '/api/posts/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const id = cleanId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'ID postingan tidak valid.' });
        return;
      }
      try {
        await dbStore.updatePostPinned(id, Boolean(req.body?.pinned));
        res.json({ ok: true });
      } catch (err) {
        console.error('[PATCH /api/posts/:id]', err);
        res.status(500).json({ error: 'Gagal memperbarui postingan.' });
      }
    },
  );

  app.delete(
    '/api/posts/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const id = cleanId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'ID postingan tidak valid.' });
        return;
      }
      try {
        await dbStore.deletePost(id);
        res.json({ ok: true });
      } catch (err) {
        console.error('[DELETE /api/posts/:id]', err);
        res.status(500).json({ error: 'Gagal menghapus postingan.' });
      }
    },
  );

  // =========================================================================
  // PROTECTED PANITIA + ADMIN ROUTES
  // =========================================================================
  app.post('/api/documents', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const category = String(req.body?.category ?? '');
      const game = String(req.body?.game ?? 'all');
      const seasonId = cleanId(req.body?.seasonId);
      const rawFileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
      const fileName = sanitizeFileName(rawFileName);
      const mimeType = String(req.body?.mimeType ?? '');
      const dataBase64 = String(req.body?.dataBase64 ?? '');

      if (
        ![
          'sk',
          'team_doc',
          'team_logo',
          'post_image',
          'player_photo',
          'brand_logo',
          'user_avatar',
        ].includes(category)
      ) {
        res.status(400).json({ error: 'Kategori dokumen tidak valid.' });
        return;
      }
      if (!VALID_POST_GAMES.has(game) || !seasonId || !rawFileName) {
        res.status(400).json({ error: 'Metadata dokumen tidak lengkap.' });
        return;
      }
      const allowedMimes = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf',
      ];
      if (!allowedMimes.includes(mimeType)) {
        res.status(400).json({
          error: 'Hanya mendukung file .jpg, .jpeg, .png, .webp, atau .pdf.',
        });
        return;
      }

      if (category === 'sk' || category === 'post_image' || category === 'brand_logo') {
        if (req.authUser!.role !== 'super_admin') {
          res.status(403).json({ error: 'Hanya Super Admin yang dapat mengunggah dokumen ini.' });
          return;
        }
      } else if (category !== 'user_avatar') {
        if (!VALID_GAMES.has(game) || !canManageGame(req.authUser!.role, game as GameSlug)) {
          res.status(403).json({ error: 'Anda tidak memiliki akses ke cabang game ini.' });
          return;
        }
      }

      const byteSize = Buffer.byteLength(dataBase64, 'base64');
      if (byteSize <= 0 || byteSize > 1 * 1024 * 1024) {
        res.status(400).json({ error: 'Ukuran file maksimal 1 MB.' });
        return;
      }
      if (!verifyBase64FileMagic(dataBase64, mimeType as DocumentMimeType)) {
        res.status(400).json({
          error: 'Isi berkas tidak cocok dengan tipe file (PDF/JPEG/PNG/WEBP) atau berkas rusak.',
        });
        return;
      }

      const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await dbStore.saveDocument({
        id,
        category: category as
          | 'sk'
          | 'team_doc'
          | 'team_logo'
          | 'post_image'
          | 'player_photo'
          | 'brand_logo'
          | 'user_avatar',
        game: game as GameSlug | 'all',
        seasonId,
        fileName,
        mimeType: mimeType as DocumentMimeType,
        fileSize: byteSize,
        dataBase64,
        uploadedBy: req.authUser!.sub,
      });

      res.status(201).json({
        fileId: id,
        fileName,
        mimeType,
        fileSize: byteSize,
      });
    } catch (err) {
      console.error('[POST /api/documents]', err);
      res.status(500).json({ error: 'Gagal menyimpan berkas.' });
    }
  });

  async function ensureActiveSeasonForGame(
    game: GameSlug,
    actorId: string,
  ): Promise<Season> {
    const allSeasons = await dbStore.listSeasons();
    const gameSeasons = allSeasons.filter((s) => (s.game ?? 'pubgm') === game);
    const active = gameSeasons.find((s) => s.status === 'ACTIVE');
    if (active) return active;
    if (gameSeasons.length > 0) return gameSeasons[0];

    const today = new Date();
    const end = new Date(today.getTime() + 14 * 24 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const id = `season_${game}_1_${Date.now().toString(36)}`;
    return dbStore.createSeason({
      id,
      game,
      name: `${GAME_META[game].name} — Season 1`,
      seasonNumber: 1,
      status: 'ACTIVE',
      prizePool: 'Rp 10.000.000',
      maxTeamsPerGame: 16,
      startDate: fmt(today),
      endDate: fmt(end),
      skFileId: null,
      skFileName: null,
      skMimeType: null,
      createdBy: actorId,
    });
  }

  app.post('/api/teams', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const requestedSeasonId = cleanId(req.body?.seasonId);
      const game = String(req.body?.game ?? '');
      const name = String(req.body?.name ?? '').trim();
      const shortTag = String(req.body?.shortTag ?? '').trim().toUpperCase().slice(0, 8);
      const crestUrl = safeMediaUrl(req.body?.crestUrl, true) ?? 'svg:sage';
      const status = req.body?.status === 'PENDING' ? 'PENDING' : 'VERIFIED';
      const rosterInput = Array.isArray(req.body?.roster) ? req.body.roster : [];

      if (!VALID_GAMES.has(game)) {
        res.status(400).json({ error: 'Cabang game tidak valid.' });
        return;
      }
      if (!canManageGame(req.authUser!.role, game as GameSlug)) {
        res.status(403).json({ error: 'Tidak memiliki izin mengelola divisi game ini.' });
        return;
      }
      let resolvedSeason: Season | null = null;
      let seasonId = requestedSeasonId && requestedSeasonId !== 'auto' ? requestedSeasonId : '';
      if (!seasonId) {
        resolvedSeason = await ensureActiveSeasonForGame(game as GameSlug, req.authUser!.sub);
        seasonId = resolvedSeason.id;
      } else {
        const targetSeason = await dbStore.getSeason(seasonId);
        if (targetSeason && (targetSeason.game ?? 'pubgm') !== game) {
          res.status(403).json({ error: 'Season tersebut bukan milik divisi game ini.' });
          return;
        }
      }
      if (name.length < 2 || shortTag.length < 2 || rosterInput.length === 0) {
        res.status(400).json({ error: 'Nama tim, tag, dan minimal 1 pemain roster wajib diisi.' });
        return;
      }

      const teamId = `team_${game}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const validRoster = rosterInput
        .slice(0, 5)
        .filter((p: { nickname?: string }) => String(p?.nickname ?? '').trim().length >= 2);

      if (validRoster.length === 0) {
        res.status(400).json({ error: 'Minimal 1 pemain dengan nickname valid wajib diisi.' });
        return;
      }

      if (game === 'ml' && validRoster.length !== 5) {
        res.status(400).json({
          error: 'Untuk Mobile Legends, satu tim wajib memiliki tepat 5 pemain roster.',
        });
        return;
      }

      const players = validRoster.map(
        (
          p: {
            nickname: string;
            inGameId?: string;
            roleInTeam?: string;
            photoUrl?: string | null;
            photoFileId?: string | null;
          },
          idx: number,
        ) => ({
          id: `pl_${teamId}_${idx}`,
          seasonId,
          teamId,
          teamName: name.slice(0, 80),
          game: game as GameSlug,
          nickname: String(p.nickname).trim().slice(0, 60),
          inGameId: (String(p.inGameId ?? '').trim() || `ID-${1000 + idx}`).slice(0, 40),
          roleInTeam: String(p.roleInTeam ?? 'Player').slice(0, 40),
          photoUrl: p.photoFileId ? null : safeMediaUrl(p.photoUrl),
          photoFileId: cleanId(p.photoFileId) || null,
          totalKills: 0,
          matchesPlayed: 0,
          createdBy: req.authUser!.sub,
        }),
      );

      const savedTeam = await dbStore.createTeamWithPlayers(
        {
          id: teamId,
          seasonId,
          game: game as GameSlug,
          name: name.slice(0, 80),
          shortTag,
          crestUrl,
          status,
          playerNames: players.map((p: { nickname: string }) => p.nickname),
          docFileId: cleanId(req.body?.docFileId) || null,
          docFileName: req.body?.docFileName ? String(req.body.docFileName).slice(0, 200) : null,
          docMimeType:
            req.body?.docMimeType === 'application/pdf' ||
            req.body?.docMimeType === 'image/jpeg' ||
            req.body?.docMimeType === 'image/png'
              ? req.body.docMimeType
              : null,
          createdBy: req.authUser!.sub,
        },
        players,
        {
          id: `feed_reg_${Date.now()}`,
          seasonId,
          game: game as GameSlug,
          title: `Pendaftaran Tim Baru: ${name.slice(0, 80)}`,
          subtitle: `${GAME_META[game as GameSlug].name} · ${players.length} Anggota Roster`,
          teamName: name.slice(0, 80),
          crestUrl,
          status: status === 'VERIFIED' ? 'DONE' : 'WAITING',
          actorRoleLabel: roleLabel(req.authUser!.role),
          createdBy: req.authUser!.sub,
        },
      );

      res.status(201).json({
        id: teamId,
        season: resolvedSeason,
        team: savedTeam.team,
        players: savedTeam.players,
        feedItem: savedTeam.feedItem,
      });
    } catch (err) {
      console.error('[POST /api/teams]', err);
      res.status(500).json({ error: 'Gagal mendaftarkan tim.' });
    }
  });

  app.post(
    '/api/teams/bulk-approve',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      try {
        const rawIds: unknown[] = Array.isArray(req.body?.teamIds) ? req.body.teamIds : [];
        const sanitizedIds: string[] = Array.from(
          new Set(
            rawIds
              .slice(0, 200)
              .map((v) => cleanId(v))
              .filter((v): v is string => Boolean(v)),
          ),
        );

        if (sanitizedIds.length === 0) {
          res.status(400).json({ error: 'Pilih minimal satu tim yang memiliki berkas valid.' });
          return;
        }

        const loaded = await Promise.all(sanitizedIds.map((id) => dbStore.getTeam(id)));
        const approvableIds: string[] = [];
        let skippedCount = 0;

        for (const team of loaded) {
          if (!team) {
            skippedCount += 1;
            continue;
          }
          if (!canManageGame(req.authUser!.role, team.game)) {
            res.status(403).json({
              error: `Tidak memiliki izin memverifikasi tim divisi ${GAME_META[team.game].shortName}.`,
            });
            return;
          }
          if (!team.docFileId) {
            skippedCount += 1;
            continue;
          }
          approvableIds.push(team.id);
        }

        if (approvableIds.length === 0) {
          res.status(400).json({
            error: 'Tidak ada tim terpilih yang memiliki lampiran berkas PDF/JPEG/PNG valid.',
          });
          return;
        }

        const approvedIds = await dbStore.bulkVerifyTeams(approvableIds);
        const firstApproved = loaded.find((t) => t && approvedIds.includes(t.id));
        if (firstApproved) {
          void dbStore
            .addActivityFeed({
              id: `feed_bulk_verify_${Date.now()}`,
              seasonId: firstApproved.seasonId,
              game: firstApproved.game,
              title: `Verifikasi Massal: ${approvedIds.length} Tim`,
              subtitle: `${GAME_META[firstApproved.game].name} · Berkas terverifikasi oleh panitia`,
              teamName: `${approvedIds.length} Tim`,
              crestUrl: 'svg:sage',
              status: 'DONE',
              actorRoleLabel: roleLabel(req.authUser!.role),
              createdBy: req.authUser!.sub,
            })
            .catch(() => {});
        }

        res.json({
          approvedIds,
          skippedCount,
        });
      } catch (err) {
        console.error('[POST /api/teams/bulk-approve]', err);
        res.status(500).json({ error: 'Gagal memverifikasi tim secara massal.' });
      }
    },
  );

  app.patch('/api/teams/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = cleanId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID tim tidak valid.' });
      return;
    }
    try {
      const existing = await dbStore.getTeam(id);
      if (!existing) {
        res.status(404).json({ error: 'Tim tidak ditemukan.' });
        return;
      }
      if (!canManageGame(req.authUser!.role, existing.game)) {
        res.status(403).json({ error: 'Tidak memiliki izin memperbarui tim divisi ini.' });
        return;
      }

      const patch: {
        status?: 'VERIFIED' | 'PENDING';
        crestUrl?: string;
        docFileId?: string | null;
        docFileName?: string | null;
        docMimeType?: 'application/pdf' | 'image/jpeg' | 'image/png' | null;
      } = {};

      if (req.body?.status !== undefined) {
        if (req.body.status !== 'VERIFIED' && req.body.status !== 'PENDING') {
          res.status(400).json({ error: 'Status verifikasi tim tidak valid.' });
          return;
        }
        patch.status = req.body.status;
      }

      if (req.body?.crestUrl !== undefined) {
        const nextCrestUrl = safeMediaUrl(req.body.crestUrl, true);
        if (!nextCrestUrl) {
          res.status(400).json({ error: 'URL atau ID logo tim tidak valid.' });
          return;
        }
        patch.crestUrl = nextCrestUrl;
      }

      if (req.body?.docFileId !== undefined) {
        const nextDocId = req.body.docFileId ? cleanId(req.body.docFileId) : null;
        if (req.body.docFileId && !nextDocId) {
          res.status(400).json({ error: 'ID berkas tidak valid.' });
          return;
        }
        patch.docFileId = nextDocId || null;
      }

      if (req.body?.docFileName !== undefined) {
        patch.docFileName = req.body.docFileName
          ? String(req.body.docFileName).trim().slice(0, 200)
          : null;
      }

      if (req.body?.docMimeType !== undefined) {
        const mime = req.body.docMimeType;
        if (
          mime !== null &&
          mime !== 'application/pdf' &&
          mime !== 'image/jpeg' &&
          mime !== 'image/png'
        ) {
          res.status(400).json({
            error: 'Format berkas tidak valid. Hanya PDF, JPEG, dan PNG yang diizinkan.',
          });
          return;
        }
        patch.docMimeType = mime;
      }

      if (Object.keys(patch).length === 0) {
        res.status(400).json({ error: 'Tidak ada perubahan data tim yang dikirim.' });
        return;
      }

      const updated = await dbStore.updateTeam(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Tim tidak ditemukan.' });
        return;
      }

      res.json({ team: updated });
    } catch (err) {
      console.error('[PATCH /api/teams/:id]', err);
      res.status(500).json({ error: 'Gagal memperbarui data tim.' });
    }
  });

  app.delete('/api/teams/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = cleanId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID tim tidak valid.' });
      return;
    }
    try {
      const team = await dbStore.getTeam(id);
      if (!team) {
        res.status(404).json({ error: 'Tim tidak ditemukan.' });
        return;
      }
      if (!canManageGame(req.authUser!.role, team.game)) {
        res.status(403).json({ error: 'Tidak memiliki izin menghapus tim divisi ini.' });
        return;
      }
      await dbStore.deleteTeam(id);
      res.json({ ok: true });
    } catch (err) {
      console.error('[DELETE /api/teams/:id]', err);
      res.status(500).json({ error: 'Gagal menghapus tim.' });
    }
  });

  app.post('/api/players', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const teamId = cleanId(req.body?.teamId);
      const nickname = String(req.body?.nickname ?? '').trim().slice(0, 60);
      const inGameId = String(req.body?.inGameId ?? '').trim().slice(0, 40);
      const roleInTeam = String(req.body?.roleInTeam ?? 'Player').trim().slice(0, 40) || 'Player';
      const photoFileId = cleanId(req.body?.photoFileId) || null;
      const photoUrl = photoFileId ? null : safeMediaUrl(req.body?.photoUrl);

      if (!teamId) {
        res.status(400).json({ error: 'Pilih tim terlebih dahulu.' });
        return;
      }
      if (nickname.length < 2) {
        res.status(400).json({ error: 'Nama/nickname player minimal 2 karakter.' });
        return;
      }

      const team = await dbStore.getTeam(teamId);
      if (!team) {
        res.status(404).json({ error: 'Tim tidak ditemukan.' });
        return;
      }
      if (!canManageGame(req.authUser!.role, team.game)) {
        res.status(403).json({ error: 'Tidak memiliki izin menambah pemain pada divisi ini.' });
        return;
      }

      const playerId = `pl_${team.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const saved = await dbStore.createPlayer({
        id: playerId,
        seasonId: team.seasonId,
        teamId: team.id,
        teamName: team.name,
        game: team.game,
        nickname,
        inGameId: inGameId || `ID-${Math.floor(1000 + Math.random() * 8999)}`,
        roleInTeam,
        photoUrl,
        photoFileId,
        totalKills: 0,
        matchesPlayed: 0,
        createdBy: req.authUser!.sub,
      });

      res.status(201).json(saved);
    } catch (err) {
      console.error('[POST /api/players]', err);
      res.status(500).json({ error: 'Gagal menambahkan player ke tim.' });
    }
  });

  app.patch('/api/players/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = cleanId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID pemain tidak valid.' });
      return;
    }
    try {
      const player = await dbStore.getPlayer(id);
      if (!player) {
        res.status(404).json({ error: 'Pemain tidak ditemukan.' });
        return;
      }
      if (!canManageGame(req.authUser!.role, player.game)) {
        res.status(403).json({ error: 'Tidak memiliki izin mengubah data pemain ini.' });
        return;
      }

      const patch: {
        teamId?: string;
        teamName?: string;
        nickname?: string;
        inGameId?: string;
        roleInTeam?: string;
      } = {};

      if (req.body?.teamId !== undefined) {
        const nextTeamId = cleanId(req.body.teamId);
        if (!nextTeamId) {
          res.status(400).json({ error: 'ID tim tujuan tidak valid.' });
          return;
        }
        const targetTeam = await dbStore.getTeam(nextTeamId);
        if (!targetTeam) {
          res.status(404).json({ error: 'Tim tujuan tidak ditemukan.' });
          return;
        }
        if (targetTeam.game !== player.game || targetTeam.seasonId !== player.seasonId) {
          res.status(400).json({
            error: 'Tim tujuan harus berada pada divisi game dan season yang sama.',
          });
          return;
        }
        patch.teamId = targetTeam.id;
        patch.teamName = targetTeam.name;
      }

      if (req.body?.nickname !== undefined) {
        const nextNick = String(req.body.nickname).trim().slice(0, 60);
        if (nextNick.length < 2) {
          res.status(400).json({ error: 'Nickname minimal 2 karakter.' });
          return;
        }
        patch.nickname = nextNick;
      }

      if (req.body?.inGameId !== undefined) {
        const nextIgId = String(req.body.inGameId).trim().slice(0, 40);
        if (nextIgId) patch.inGameId = nextIgId;
      }

      if (req.body?.roleInTeam !== undefined) {
        const nextRole = String(req.body.roleInTeam).trim().slice(0, 40);
        if (nextRole) patch.roleInTeam = nextRole;
      }

      if (Object.keys(patch).length === 0) {
        res.status(400).json({ error: 'Tidak ada perubahan data pemain yang dikirim.' });
        return;
      }

      const updated = await dbStore.updatePlayer(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Pemain tidak ditemukan.' });
        return;
      }
      res.json(updated);
    } catch (err) {
      console.error('[PATCH /api/players/:id]', err);
      res.status(500).json({ error: 'Gagal memperbarui data pemain.' });
    }
  });

  app.patch(
    '/api/players/:id/photo',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const id = cleanId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'ID pemain tidak valid.' });
        return;
      }
      try {
        const player = await dbStore.getPlayer(id);
        if (!player) {
          res.status(404).json({ error: 'Pemain tidak ditemukan.' });
          return;
        }
        if (!canManageGame(req.authUser!.role, player.game)) {
          res.status(403).json({ error: 'Tidak memiliki izin mengubah foto pemain ini.' });
          return;
        }
        const photoFileId = cleanId(req.body?.photoFileId) || null;
        const photoUrl = photoFileId ? null : safeMediaUrl(req.body?.photoUrl);
        await dbStore.updatePlayerPhoto(id, photoUrl, photoFileId);
        res.json({ ok: true });
      } catch (err) {
        console.error('[PATCH /api/players/:id/photo]', err);
        res.status(500).json({ error: 'Gagal memperbarui foto pemain.' });
      }
    },
  );

  // ---- BATTLE ROYALE MATCH RESULTS ----
  app.post('/api/match-results', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const seasonId = cleanId(req.body?.seasonId);
      const gameRaw = String(req.body?.game ?? '');
      const teamId = cleanId(req.body?.teamId);
      const matchNumber = Math.max(1, Math.min(50, Math.floor(Number(req.body?.matchNumber ?? 1))));
      const mapName = String(req.body?.mapName ?? 'Erangel').trim().slice(0, 40);
      const placement = Math.max(1, Math.min(30, Math.floor(Number(req.body?.placement ?? 1))));
      const playerKillsInput = Array.isArray(req.body?.playerKills) ? req.body.playerKills : [];

      if (!seasonId || (gameRaw !== 'pubgm' && gameRaw !== 'ff') || !teamId) {
        res.status(400).json({ error: 'Data hasil match tidak valid.' });
        return;
      }
      const game = gameRaw as 'pubgm' | 'ff';
      if (!canManageGame(req.authUser!.role, game)) {
        res.status(403).json({ error: 'Tidak memiliki izin menginput skor cabang ini.' });
        return;
      }

      const [season, team, teamPlayers, existingDuplicate, existingPlacement] = await Promise.all([
        dbStore.getSeason(seasonId),
        dbStore.getTeam(teamId),
        dbStore.listTeamPlayers(teamId),
        dbStore.findDuplicateMatchResult(seasonId, game, matchNumber, teamId),
        dbStore.findDuplicateMatchPlacement(seasonId, game, matchNumber, placement),
      ]);

      if (season && (season.game ?? 'pubgm') !== game) {
        res.status(403).json({ error: 'Season tersebut bukan milik divisi game ini.' });
        return;
      }
      if (!team || team.game !== game || team.seasonId !== seasonId) {
        res.status(404).json({ error: 'Tim tidak ditemukan pada cabang/season ini.' });
        return;
      }
      if (existingDuplicate) {
        res.status(409).json({
          error: `Skor ${team.name} untuk ${GAME_META[game].unitLabel} #${matchNumber} sudah tercatat. Hapus entri lama di Riwayat Input jika ingin mengubah nilai.`,
        });
        return;
      }
      if (existingPlacement) {
        res.status(409).json({
          error: `Rank / Placement #${placement} pada ${GAME_META[game].unitLabel} #${matchNumber} sudah diisi oleh tim ${existingPlacement.teamName}. Pilih peringkat lain agar tidak bentrok.`,
        });
        return;
      }

      const killMap = new Map<string, number>();
      for (const entry of playerKillsInput) {
        const pid = cleanId(entry?.playerId);
        const kills = Math.max(0, Math.min(40, Math.floor(Number(entry?.kills ?? 0))));
        if (pid) killMap.set(pid, kills);
      }

      const totalTeamKills = teamPlayers.reduce(
        (sum, p) => sum + (killMap.get(p.id) ?? 0),
        0,
      );
      const calc = calculateMatchTotalPoints(game, placement, totalTeamKills);
      const resultId = `mr_${game}_m${matchNumber}_${team.id}_${Date.now().toString(36)}`;
      const meta = GAME_META[game];

      const logs = teamPlayers.map((p) => ({
        id: `mpl_${resultId}_${p.id}`.slice(0, 120),
        matchResultId: resultId,
        seasonId,
        game: game as 'pubgm' | 'ff',
        matchNumber,
        teamId: team.id,
        playerId: p.id,
        nickname: p.nickname,
        kills: killMap.get(p.id) ?? 0,
        recordedBy: req.authUser!.sub,
      }));

      const saved = await dbStore.createMatchResultWithLogs(
        {
          id: resultId,
          seasonId,
          game,
          matchNumber,
          mapName,
          teamId: team.id,
          teamName: team.name,
          placement,
          placementPoints: calc.placementPoints,
          teamKills: calc.killPoints,
          totalPoints: calc.totalPoints,
          isWinner: calc.isWinner,
          status: 'DONE',
          recordedBy: req.authUser!.sub,
        },
        logs,
        {
          id: `feed_${resultId}`.slice(0, 120),
          seasonId,
          game,
          title: `${meta.unitLabel} ${matchNumber} ${mapName} — ${team.name}`,
          subtitle: `Rank #${placement} (${calc.placementPoints} pts) + ${calc.killPoints} Kills = ${calc.totalPoints} Pts`,
          teamName: team.name,
          crestUrl: team.crestUrl,
          status: 'DONE',
          actorRoleLabel: roleLabel(req.authUser!.role),
          createdBy: req.authUser!.sub,
        },
      );

      res.status(201).json({
        id: resultId,
        totalPoints: calc.totalPoints,
        result: saved.result,
        logs: saved.logs,
        feedItem: saved.feedItem,
      });
    } catch (err) {
      console.error('[POST /api/match-results]', err);
      res.status(500).json({ error: 'Gagal menyimpan skor pertandingan.' });
    }
  });

  app.delete('/api/match-results/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = cleanId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID hasil tidak valid.' });
      return;
    }
    try {
      const existing = await dbStore.getMatchResult(id);
      if (!existing) {
        res.status(404).json({ error: 'Hasil pertandingan tidak ditemukan.' });
        return;
      }
      if (!canManageGame(req.authUser!.role, existing.game)) {
        res.status(403).json({ error: 'Tidak memiliki izin menghapus hasil cabang ini.' });
        return;
      }
      await dbStore.deleteMatchResult(id);
      res.json({ ok: true });
    } catch (err) {
      console.error('[DELETE /api/match-results/:id]', err);
      res.status(500).json({ error: 'Gagal menghapus hasil pertandingan.' });
    }
  });

  // ---- MLBB BRACKETS ----
  app.post(
    '/api/ml-brackets/template',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      try {
        if (!canManageGame(req.authUser!.role, 'ml')) {
          res.status(403).json({ error: 'Khusus Panitia Mobile Legends atau Super Admin.' });
          return;
        }
        const requestedSeasonId = cleanId(req.body?.seasonId);
        let resolvedSeason: Season | null = null;
        let seasonId =
          requestedSeasonId && requestedSeasonId !== 'auto' ? requestedSeasonId : '';
        if (!seasonId) {
          resolvedSeason = await ensureActiveSeasonForGame('ml', req.authUser!.sub);
          seasonId = resolvedSeason.id;
        } else {
          const targetSeason = await dbStore.getSeason(seasonId);
          if (targetSeason && (targetSeason.game ?? 'pubgm') !== 'ml') {
            res.status(403).json({ error: 'Season tersebut bukan milik divisi Mobile Legends.' });
            return;
          }
        }
        const t = await dbStore.listTeams(seasonId, 'ml');
        const prefix = `ml_${Date.now().toString(36)}`;
        const sf1Id = `${prefix}_sf1`;
        const sf2Id = `${prefix}_sf2`;
        const gfId = `${prefix}_gf`;
        const uid = req.authUser!.sub;

        const matches: MlBracketMatch[] = [
          {
            id: sf1Id,
            seasonId,
            stage: 'SEMIFINAL',
            roundOrder: 1,
            slotIndex: 0,
            matchLabel: 'Semi Final 1',
            bestOf: 3,
            scheduleTime: 'Hari Ini 19:00 WIB',
            teamAId: t[0]?.id ?? null,
            teamAName: t[0]?.name ?? 'TBD Slot 1',
            teamBId: t[1]?.id ?? null,
            teamBName: t[1]?.name ?? 'TBD Slot 2',
            scoreA: 0,
            scoreB: 0,
            winnerId: null,
            winnerName: null,
            nextMatchId: gfId,
            nextSlot: 'A',
            status: 'WAITING',
            mvpPlayerName: null,
            updatedBy: uid,
          },
          {
            id: sf2Id,
            seasonId,
            stage: 'SEMIFINAL',
            roundOrder: 1,
            slotIndex: 1,
            matchLabel: 'Semi Final 2',
            bestOf: 3,
            scheduleTime: 'Hari Ini 20:30 WIB',
            teamAId: t[2]?.id ?? null,
            teamAName: t[2]?.name ?? 'TBD Slot 3',
            teamBId: t[3]?.id ?? null,
            teamBName: t[3]?.name ?? 'TBD Slot 4',
            scoreA: 0,
            scoreB: 0,
            winnerId: null,
            winnerName: null,
            nextMatchId: gfId,
            nextSlot: 'B',
            status: 'WAITING',
            mvpPlayerName: null,
            updatedBy: uid,
          },
          {
            id: gfId,
            seasonId,
            stage: 'FINAL',
            roundOrder: 2,
            slotIndex: 0,
            matchLabel: 'Grand Final',
            bestOf: 5,
            scheduleTime: 'Besok 19:30 WIB',
            teamAId: null,
            teamAName: 'Pemenang SF 1',
            teamBId: null,
            teamBName: 'Pemenang SF 2',
            scoreA: 0,
            scoreB: 0,
            winnerId: null,
            winnerName: null,
            nextMatchId: null,
            nextSlot: null,
            status: 'WAITING',
            mvpPlayerName: null,
            updatedBy: uid,
          },
        ];

        await dbStore.insertMlBrackets(matches);
        res.status(201).json({ ok: true, season: resolvedSeason, matches });
      } catch (err) {
        console.error('[POST /api/ml-brackets/template]', err);
        res.status(500).json({ error: 'Gagal membuat template bracket.' });
      }
    },
  );

  app.post('/api/ml-brackets', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      if (!canManageGame(req.authUser!.role, 'ml')) {
        res.status(403).json({ error: 'Khusus Panitia Mobile Legends atau Super Admin.' });
        return;
      }
      const requestedSeasonId = cleanId(req.body?.seasonId);
      const stage = String(req.body?.stage ?? 'QUARTERFINAL');
      const roundOrder = Math.max(1, Math.min(8, Math.floor(Number(req.body?.roundOrder ?? 1))));
      const slotIndex = Math.max(0, Math.floor(Number(req.body?.slotIndex ?? 0)));
      const bestOfRaw = Number(req.body?.bestOf ?? 3);
      const bestOf = ([1, 3, 5, 7].includes(bestOfRaw) ? bestOfRaw : 3) as 1 | 3 | 5 | 7;
      const matchLabel = String(req.body?.matchLabel ?? 'Match MLBB').trim().slice(0, 60);
      const scheduleTime = String(req.body?.scheduleTime ?? 'Segera').trim().slice(0, 60);
      const teamAId = cleanId(req.body?.teamAId) || null;
      const teamBId = cleanId(req.body?.teamBId) || null;
      const nextMatchId = cleanId(req.body?.nextMatchId) || null;
      const nextSlot = req.body?.nextSlot === 'A' || req.body?.nextSlot === 'B' ? req.body.nextSlot : null;

      if (!VALID_STAGES.has(stage)) {
        res.status(400).json({ error: 'Data bracket tidak valid.' });
        return;
      }
      let resolvedSeason: Season | null = null;
      let seasonId =
        requestedSeasonId && requestedSeasonId !== 'auto' ? requestedSeasonId : '';
      if (!seasonId) {
        resolvedSeason = await ensureActiveSeasonForGame('ml', req.authUser!.sub);
        seasonId = resolvedSeason.id;
      } else {
        const targetSeason = await dbStore.getSeason(seasonId);
        if (targetSeason && (targetSeason.game ?? 'pubgm') !== 'ml') {
          res.status(403).json({ error: 'Season tersebut bukan milik divisi Mobile Legends.' });
          return;
        }
      }

      const mlTeams = await dbStore.listTeams(seasonId, 'ml');
      const teamA = mlTeams.find((t) => t.id === teamAId);
      const teamB = mlTeams.find((t) => t.id === teamBId);
      const id = `ml_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const createdMatch: MlBracketMatch = {
        id,
        seasonId,
        stage: stage as BracketStage,
        roundOrder,
        slotIndex,
        matchLabel,
        bestOf,
        scheduleTime,
        teamAId: teamA?.id ?? null,
        teamAName: teamA?.name ?? 'TBD Tim A',
        teamBId: teamB?.id ?? null,
        teamBName: teamB?.name ?? 'TBD Tim B',
        scoreA: 0,
        scoreB: 0,
        winnerId: null,
        winnerName: null,
        nextMatchId,
        nextSlot: nextMatchId ? nextSlot : null,
        status: 'WAITING',
        mvpPlayerName: null,
        updatedBy: req.authUser!.sub,
      };
      await dbStore.insertMlBrackets([createdMatch]);

      res.status(201).json({ id, season: resolvedSeason, match: createdMatch });
    } catch (err) {
      console.error('[POST /api/ml-brackets]', err);
      res.status(500).json({ error: 'Gagal menambahkan match bracket.' });
    }
  });

  app.patch('/api/ml-brackets/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = cleanId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID match tidak valid.' });
      return;
    }
    try {
      if (!canManageGame(req.authUser!.role, 'ml')) {
        res.status(403).json({ error: 'Khusus Panitia Mobile Legends atau Super Admin.' });
        return;
      }
      const existing = await dbStore.getMlBracket(id);
      if (!existing) {
        res.status(404).json({ error: 'Match bracket tidak ditemukan.' });
        return;
      }

      const editTeamAId = cleanId(req.body?.teamAId) || null;
      const editTeamBId = cleanId(req.body?.teamBId) || null;
      const mlTeams =
        editTeamAId || editTeamBId
          ? await dbStore.listTeams(existing.seasonId, 'ml')
          : [];
      const teamA = mlTeams.find((t) => t.id === editTeamAId);
      const teamB = mlTeams.find((t) => t.id === editTeamBId);

      const resolvedAId = teamA?.id ?? existing.teamAId ?? null;
      const resolvedAName = teamA?.name ?? existing.teamAName;
      const resolvedBId = teamB?.id ?? existing.teamBId ?? null;
      const resolvedBName = teamB?.name ?? existing.teamBName;

      const scoreA = Math.max(0, Math.min(7, Math.floor(Number(req.body?.scoreA ?? 0))));
      const scoreB = Math.max(0, Math.min(7, Math.floor(Number(req.body?.scoreB ?? 0))));
      const status = VALID_STATUSES.has(String(req.body?.status ?? ''))
        ? (req.body.status as MatchStatus)
        : existing.status;
      const mvpPlayerName = req.body?.mvpPlayerName
        ? String(req.body.mvpPlayerName).trim().slice(0, 60)
        : null;

      if (status === 'DONE' && scoreA === scoreB) {
        res.status(400).json({
          error: 'Skor seri tidak diperbolehkan saat match selesai (DONE). Tentukan pemenang dengan skor berbeda.',
        });
        return;
      }

      let winnerId: string | null = null;
      let winnerName: string | null = null;
      if (status === 'DONE' && scoreA !== scoreB) {
        if (scoreA > scoreB) {
          winnerId = resolvedAId;
          winnerName = resolvedAName;
        } else {
          winnerId = resolvedBId;
          winnerName = resolvedBName;
        }
      }

      const advance =
        winnerName && existing.nextMatchId && existing.nextSlot
          ? {
              nextMatchId: existing.nextMatchId,
              nextSlot: existing.nextSlot,
              winnerId,
              winnerName,
              updatedBy: req.authUser!.sub,
            }
          : undefined;

      await dbStore.updateMlBracketWithAdvance(
        id,
        {
          teamAId: resolvedAId,
          teamAName: resolvedAName,
          teamBId: resolvedBId,
          teamBName: resolvedBName,
          scoreA,
          scoreB,
          winnerId,
          winnerName,
          status,
          mvpPlayerName,
          updatedBy: req.authUser!.sub,
        },
        advance,
        {
          id: `feed_ml_${Date.now()}`,
          seasonId: existing.seasonId,
          game: 'ml',
          title: `${existing.matchLabel}: ${resolvedAName} (${scoreA}) vs (${scoreB}) ${resolvedBName}`,
          subtitle: winnerName
            ? `Pemenang lolos: ${winnerName}`
            : `Status: ${status} · BO${existing.bestOf}`,
          teamName: winnerName ?? resolvedAName,
          crestUrl: teamA?.crestUrl ?? teamB?.crestUrl ?? 'svg:sage',
          status,
          actorRoleLabel: roleLabel(req.authUser!.role),
          createdBy: req.authUser!.sub,
        },
      );

      res.json({ ok: true });
    } catch (err) {
      console.error('[PATCH /api/ml-brackets/:id]', err);
      res.status(500).json({ error: 'Gagal memperbarui skor bracket.' });
    }
  });

  app.delete('/api/ml-brackets/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const id = cleanId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID match tidak valid.' });
      return;
    }
    try {
      if (!canManageGame(req.authUser!.role, 'ml')) {
        res.status(403).json({ error: 'Khusus Panitia Mobile Legends atau Super Admin.' });
        return;
      }
      await dbStore.deleteMlBracket(id);
      res.json({ ok: true });
    } catch (err) {
      console.error('[DELETE /api/ml-brackets/:id]', err);
      res.status(500).json({ error: 'Gagal menghapus match bracket.' });
    }
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Format permintaan JSON tidak valid.' });
      return;
    }
    console.error('[ExpressError]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Terjadi kesalahan internal server.' });
    }
  });

  return app;
}

import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifyPlaintextConstantTime,
  verifySessionToken,
  type SessionPayload,
} from './server/auth.ts';
import { dbStore, isSupabaseConfigured } from './server/store.ts';
import { GAME_META } from './src/lib/assets.ts';
import { calculateMatchTotalPoints } from './src/lib/scoring.ts';
import type {
  BracketStage,
  CommitteeRole,
  GameSlug,
  MatchStatus,
  MlBracketMatch,
  PostCategory,
} from './src/types/database.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
      return 'Panitia PUBG Mobile';
    case 'panitia_ml':
      return 'Panitia Mobile Legends';
    case 'panitia_ff':
      return 'Panitia Free Fire';
  }
}

async function resolveBearerUser(req: Request): Promise<SessionPayload | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) return null;

  if (payload.sub === 'env_super_admin') {
    const envPass = process.env.ADMIN_PASSWORD?.trim();
    if (!envPass) return null;
    return payload;
  }

  const acc = await dbStore.getCommitteeById(payload.sub);
  if (!acc || !acc.active) return null;
  return {
    sub: acc.id,
    username: acc.username,
    email: acc.email,
    displayName: acc.displayName,
    role: acc.role,
    exp: payload.exp,
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const user = await resolveBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Autentikasi diperlukan. Silakan login kembali.' });
      return;
    }
    req.authUser = user;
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

function safeMediaUrl(val: unknown, allowSvgPrefix = false): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim().slice(0, 300);
  if (!trimmed) return null;
  if (allowSvgPrefix && trimmed.startsWith('svg:')) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================
  app.get('/api/auth/status', async (_req: Request, res: Response) => {
    try {
      const envPass = process.env.ADMIN_PASSWORD?.trim();
      const hasAdmin = envPass ? true : await dbStore.hasAnySuperAdmin();
      res.json({
        needsAdminSetup: !hasAdmin,
        supabaseConfigured: isSupabaseConfigured,
      });
    } catch (err) {
      console.error('[GET /api/auth/status]', err);
      res.status(500).json({ error: 'Gagal memeriksa status sistem.' });
    }
  });

  app.post('/api/auth/bootstrap-admin', async (req: Request, res: Response) => {
    try {
      const envPass = process.env.ADMIN_PASSWORD?.trim();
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
      };
      const token = signSessionToken(userPayload);
      res.status(201).json({ token, user: userPayload });
    } catch (err) {
      console.error('[POST /api/auth/bootstrap-admin]', err);
      res.status(500).json({ error: 'Gagal mengaktifkan akun Admin awal.' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const identifier = String(req.body?.identifier ?? '')
        .trim()
        .toLowerCase();
      const password = String(req.body?.password ?? '');

      if (!identifier || !password) {
        res.status(400).json({ error: 'Username/Email dan password wajib diisi.' });
        return;
      }

      // Configured process.env admin credentials always take precedence
      const envAdminPass = process.env.ADMIN_PASSWORD?.trim();
      const envAdminUser = (process.env.ADMIN_USERNAME?.trim() || 'admin').toLowerCase();
      if (
        envAdminPass &&
        (identifier === envAdminUser || identifier === `${envAdminUser}@esportpeninjauan.local`) &&
        verifyPlaintextConstantTime(password, envAdminPass)
      ) {
        const userPayload = {
          sub: 'env_super_admin',
          username: envAdminUser,
          email: envAdminUser.includes('@')
            ? envAdminUser
            : `${envAdminUser}@esportpeninjauan.local`,
          displayName: 'Super Admin',
          role: 'super_admin' as CommitteeRole,
        };
        const token = signSessionToken(userPayload);
        res.json({ token, user: userPayload });
        return;
      }

      const acc = await dbStore.findCommitteeByIdentifier(identifier);
      if (!acc || !verifyPassword(password, acc.passwordHash)) {
        res.status(401).json({ error: 'Username/Email atau password salah.' });
        return;
      }

      if (!acc.active) {
        res.status(403).json({
          error: 'Akun panitia ini sedang dinonaktifkan oleh Super Admin.',
        });
        return;
      }

      const userPayload = {
        sub: acc.id,
        username: acc.username,
        email: acc.email,
        displayName: acc.displayName,
        role: acc.role,
      };
      const token = signSessionToken(userPayload);
      res.json({ token, user: userPayload });
    } catch (err) {
      console.error('[POST /api/auth/login]', err);
      res.status(500).json({ error: 'Gagal memproses login.' });
    }
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    try {
      const user = await resolveBearerUser(req);
      if (!user) {
        res.status(401).json({ error: 'Sesi tidak valid atau berakhir.' });
        return;
      }
      res.json({ user });
    } catch (err) {
      console.error('[GET /api/auth/me]', err);
      res.status(500).json({ error: 'Gagal memeriksa sesi.' });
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
    const game = typeof req.query.game === 'string' && VALID_GAMES.has(req.query.game)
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
    const game = typeof req.query.game === 'string' && VALID_GAMES.has(req.query.game)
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
    try {
      const record = await dbStore.getDocument(docId);
      if (!record) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }

      if (record.category === 'team_doc') {
        const user = await resolveBearerUser(req);
        if (
          !user ||
          (record.game !== 'all' && !canManageGame(user.role, record.game))
        ) {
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

  // =========================================================================
  // PROTECTED ADMIN ROUTES
  // =========================================================================
  app.post(
    '/api/seasons',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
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

        const id = `season_${seasonNumber}_${Date.now().toString(36)}`;
        await dbStore.createSeason({
          id,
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
            req.body?.skMimeType === 'application/pdf' || req.body?.skMimeType === 'image/jpeg'
              ? req.body.skMimeType
              : null,
          createdBy: req.authUser!.sub,
        });

        res.status(201).json({ id });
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
        if (req.body?.status === 'ACTIVE' || req.body?.status === 'ARCHIVED') {
          patch.status = req.body.status;
        }
        if (req.body?.skFileId !== undefined) {
          patch.skFileId = cleanId(req.body.skFileId) || null;
          patch.skFileName = req.body.skFileName ? String(req.body.skFileName).slice(0, 200) : null;
          patch.skMimeType =
            req.body.skMimeType === 'application/pdf' || req.body.skMimeType === 'image/jpeg'
              ? req.body.skMimeType
              : null;
        }
        await dbStore.updateSeason(id, patch);
        res.json({ ok: true });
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
        const resolvedEmail = email || (resolvedUsername.includes('@') ? resolvedUsername : `${resolvedUsername}@esportpeninjauan.local`);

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

        const passwordHash = password
          ? hashPassword(password)
          : existing!.passwordHash;
        const id = existing?.id ?? `acc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

        await dbStore.upsertCommitteeAccount({
          id,
          username: resolvedUsername,
          email: resolvedEmail,
          displayName: (displayName || resolvedUsername.split('@')[0]).slice(0, 100),
          passwordHash,
          role: role as CommitteeRole,
          skReference: skReference.slice(0, 120) || 'SK-EP-2026',
          active: true,
          assignedBy: req.authUser!.sub,
        });

        res.status(201).json({ id, username: resolvedUsername });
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
        await dbStore.toggleCommitteeActive(
          id,
          Boolean(req.body?.active),
          req.authUser!.sub,
        );
        res.json({ ok: true });
      } catch (err) {
        console.error('[PATCH /api/committee/:id]', err);
        res.status(500).json({ error: 'Gagal mengubah status panitia.' });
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
        await dbStore.createPost({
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
        });
        res.status(201).json({ id });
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

  app.post(
    '/api/seed-demo',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        await dbStore.seedSampleSeason3(req.authUser!.sub);
        res.json({ ok: true });
      } catch (err) {
        console.error('[POST /api/seed-demo]', err);
        res.status(500).json({ error: 'Gagal memuat data contoh Season 3.' });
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
      const fileName = String(req.body?.fileName ?? '').trim().slice(0, 200);
      const mimeType = String(req.body?.mimeType ?? '');
      const dataBase64 = String(req.body?.dataBase64 ?? '');

      if (!['sk', 'team_doc', 'post_image', 'player_photo'].includes(category)) {
        res.status(400).json({ error: 'Kategori dokumen tidak valid.' });
        return;
      }
      if (!VALID_POST_GAMES.has(game) || !seasonId || !fileName) {
        res.status(400).json({ error: 'Metadata dokumen tidak lengkap.' });
        return;
      }
      if (mimeType !== 'image/jpeg' && mimeType !== 'application/pdf') {
        res.status(400).json({ error: 'Hanya mendukung file .jpg, .jpeg, atau .pdf.' });
        return;
      }

      if (category === 'sk' || category === 'post_image') {
        if (req.authUser!.role !== 'super_admin') {
          res.status(403).json({ error: 'Hanya Super Admin yang dapat mengunggah dokumen ini.' });
          return;
        }
      } else if (game !== 'all' && !canManageGame(req.authUser!.role, game as GameSlug)) {
        res.status(403).json({ error: 'Anda tidak memiliki akses ke cabang game ini.' });
        return;
      }

      const byteSize = Buffer.byteLength(dataBase64, 'base64');
      if (byteSize <= 0 || byteSize > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'Ukuran file maksimal 5 MB.' });
        return;
      }

      const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await dbStore.saveDocument({
        id,
        category: category as 'sk' | 'team_doc' | 'post_image' | 'player_photo',
        game: game as GameSlug | 'all',
        seasonId,
        fileName,
        mimeType: mimeType as 'image/jpeg' | 'application/pdf',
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

  app.post('/api/teams', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const seasonId = cleanId(req.body?.seasonId);
      const game = String(req.body?.game ?? '');
      const name = String(req.body?.name ?? '').trim();
      const shortTag = String(req.body?.shortTag ?? '').trim().toUpperCase().slice(0, 8);
      const crestUrl = safeMediaUrl(req.body?.crestUrl, true) ?? 'svg:sage';
      const status = req.body?.status === 'PENDING' ? 'PENDING' : 'VERIFIED';
      const rosterInput = Array.isArray(req.body?.roster) ? req.body.roster : [];

      if (!seasonId || !VALID_GAMES.has(game)) {
        res.status(400).json({ error: 'Season atau game tidak valid.' });
        return;
      }
      if (!canManageGame(req.authUser!.role, game as GameSlug)) {
        res.status(403).json({ error: 'Tidak memiliki izin mengelola divisi game ini.' });
        return;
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

      await dbStore.createTeamWithPlayers(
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
            req.body?.docMimeType === 'application/pdf' || req.body?.docMimeType === 'image/jpeg'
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

      res.status(201).json({ id: teamId });
    } catch (err) {
      console.error('[POST /api/teams]', err);
      res.status(500).json({ error: 'Gagal mendaftarkan tim.' });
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

      const team = await dbStore.getTeam(teamId);
      if (!team || team.game !== game || team.seasonId !== seasonId) {
        res.status(404).json({ error: 'Tim tidak ditemukan pada cabang/season ini.' });
        return;
      }

      const seasonPlayers = await dbStore.listPlayers(seasonId, game);
      const teamPlayers = seasonPlayers.filter((p) => p.teamId === team.id);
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

      await dbStore.createMatchResultWithLogs(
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

      res.status(201).json({ id: resultId, totalPoints: calc.totalPoints });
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
        const seasonId = cleanId(req.body?.seasonId);
        if (!seasonId) {
          res.status(400).json({ error: 'Season ID wajib diisi.' });
          return;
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
        res.status(201).json({ ok: true });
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
      const seasonId = cleanId(req.body?.seasonId);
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

      if (!seasonId || !VALID_STAGES.has(stage)) {
        res.status(400).json({ error: 'Data bracket tidak valid.' });
        return;
      }

      const mlTeams = await dbStore.listTeams(seasonId, 'ml');
      const teamA = mlTeams.find((t) => t.id === teamAId);
      const teamB = mlTeams.find((t) => t.id === teamBId);
      const id = `ml_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      await dbStore.insertMlBrackets([
        {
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
        },
      ]);

      res.status(201).json({ id });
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

      const mlTeams = await dbStore.listTeams(existing.seasonId, 'ml');
      const editTeamAId = cleanId(req.body?.teamAId) || null;
      const editTeamBId = cleanId(req.body?.teamBId) || null;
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

  // =========================================================================
  // VITE DEV MIDDLEWARE OR STATIC PROD BUNDLE
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Esport Peninjauan server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();

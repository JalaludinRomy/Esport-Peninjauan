import type {
  GameSlug,
  MlBracketMatch,
  Player,
  Season,
  SiteSettings,
  TeamStandingRow,
} from '../types/database.ts';
import { GAME_META } from './assets.ts';
import { rankMvpPlayers } from './scoring.ts';
import { fetchCachedImageUrl } from './storage.ts';

export type PosterKind =
  | 'pubgm_standings'
  | 'pubgm_mvp'
  | 'ff_standings'
  | 'ff_mvp'
  | 'ml_bracket'
  | 'ml_result';

export type PosterAspect = 'portrait' | 'square';
export type PosterTheme = 'dark' | 'light';

export interface PosterRenderInput {
  kind: PosterKind;
  aspect: PosterAspect;
  theme: PosterTheme;
  season: Season | null;
  siteSettings?: SiteSettings | null;
  standings?: TeamStandingRow[];
  players?: Player[];
  mlMatches?: MlBracketMatch[];
  selectedMlMatch?: MlBracketMatch | null;
}

interface ThemePalette {
  bgTop: string;
  bgBottom: string;
  cardBg: string;
  cardAltBg: string;
  cardBorder: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  rowHover: string;
  footerBg: string;
}

const GAME_ACCENTS: Record<GameSlug, { primary: string; soft: string; badgeText: string }> = {
  pubgm: {
    primary: '#F2A900',
    soft: 'rgba(242, 169, 0, 0.16)',
    badgeText: '#12161F',
  },
  ml: {
    primary: '#3B82F6',
    soft: 'rgba(59, 130, 246, 0.16)',
    badgeText: '#FFFFFF',
  },
  ff: {
    primary: '#F97316',
    soft: 'rgba(249, 115, 22, 0.16)',
    badgeText: '#FFFFFF',
  },
};

function getGameFromKind(kind: PosterKind): GameSlug {
  if (kind.startsWith('pubgm_')) return 'pubgm';
  if (kind.startsWith('ff_')) return 'ff';
  return 'ml';
}

function getPalette(theme: PosterTheme, game: GameSlug): ThemePalette {
  const accent = GAME_ACCENTS[game];
  if (theme === 'light') {
    return {
      bgTop: '#F8FAFC',
      bgBottom: '#E9EEF6',
      cardBg: '#FFFFFF',
      cardAltBg: '#F1F5F9',
      cardBorder: '#DCE3EE',
      textPrimary: '#0F172A',
      textMuted: '#64748B',
      accent: accent.primary,
      accentSoft: accent.soft,
      accentText: accent.badgeText,
      rowHover: '#F8FAFC',
      footerBg: '#0F172A',
    };
  }

  return {
    bgTop: '#0B111A',
    bgBottom: '#131D2D',
    cardBg: '#162233',
    cardAltBg: '#1D2C42',
    cardBorder: 'rgba(255, 255, 255, 0.11)',
    textPrimary: '#F8FAFC',
    textMuted: '#94A3B8',
    accent: accent.primary,
    accentSoft: accent.soft,
    accentText: accent.badgeText,
    rowHover: 'rgba(255, 255, 255, 0.04)',
    footerBg: '#070B11',
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  const clean = text.trim();
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 1 && ctx.measureText(`${cut}...`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}...`;
}

async function resolveSafeCanvasImage(
  directUrl?: string | null,
  fileId?: string | null,
): Promise<HTMLImageElement | null> {
  try {
    let url = directUrl || null;
    if (!url && fileId) {
      url = await fetchCachedImageUrl(fileId);
    }
    if (!url || url.startsWith('svg:')) return null;

    // Only attempt cross-origin safe loading with a strict timeout
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      if (!url!.startsWith('data:') && !url!.startsWith('blob:')) {
        img.crossOrigin = 'anonymous';
      }
      const timer = setTimeout(() => resolve(null), 2200);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = url!;
    });
  } catch {
    return null;
  }
}

function drawCircularOrRoundedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  const imgRatio = img.width / Math.max(1, img.height);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;
  if (imgRatio > boxRatio) {
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawInitialEmblem(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  size: number,
  radius: number,
  bgColor: string,
  fgColor: string,
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.fillStyle = fgColor;
  ctx.font = `800 ${Math.round(size * 0.36)}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const initials = label
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase() || 'EP';
  ctx.fillText(initials, x + size / 2, y + size / 2 + 1);
  ctx.restore();
}

export async function renderTournamentPoster(
  canvas: HTMLCanvasElement,
  input: PosterRenderInput,
): Promise<void> {
  const width = 1080;
  const height = input.aspect === 'square' ? 1080 : 1350;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const game = getGameFromKind(input.kind);
  const gameMeta = GAME_META[game];
  const palette = getPalette(input.theme, game);
  const siteName = input.siteSettings?.siteName || 'ESPORT PENINJAUAN';

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, palette.bgTop);
  bgGrad.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Decorative subtle diagonal glow
  const glowGrad = ctx.createRadialGradient(width * 0.84, 140, 20, width * 0.84, 140, 480);
  glowGrad.addColorStop(0, palette.accentSoft);
  glowGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, width, height);

  // Top Header Strip
  const padX = 56;
  const headerY = 48;

  const gameLogoUrl =
    game === 'pubgm'
      ? input.siteSettings?.pubgmLogoUrl
      : game === 'ml'
        ? input.siteSettings?.mlLogoUrl
        : input.siteSettings?.ffLogoUrl;
  const gameLogoFileId =
    game === 'pubgm'
      ? input.siteSettings?.pubgmLogoFileId
      : game === 'ml'
        ? input.siteSettings?.mlLogoFileId
        : input.siteSettings?.ffLogoFileId;

  const [brandImg, gameImg] = await Promise.all([
    resolveSafeCanvasImage(
      input.siteSettings?.webLogoUrl,
      input.siteSettings?.webLogoFileId,
    ),
    resolveSafeCanvasImage(gameLogoUrl, gameLogoFileId),
  ]);

  if (brandImg) {
    drawCircularOrRoundedImage(ctx, brandImg, padX, headerY, 64, 64, 18);
  } else {
    drawInitialEmblem(ctx, siteName, padX, headerY, 64, 18, palette.accent, palette.accentText);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, siteName.toUpperCase(), 540), padX + 82, headerY + 6);

  ctx.fillStyle = palette.textMuted;
  ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
  const seasonLabel = input.season
    ? `${input.season.name} · Season ${input.season.seasonNumber}`
    : `Divisi ${gameMeta.name}`;
  ctx.fillText(truncateText(ctx, seasonLabel, 560), padX + 82, headerY + 38);

  // Right Game Badge
  const badgeW = 240;
  const badgeH = 56;
  const badgeX = width - padX - badgeW;
  const badgeY = headerY + 4;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 28);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (gameImg) {
    drawCircularOrRoundedImage(ctx, gameImg, badgeX + 10, badgeY + 10, 36, 36, 10);
  } else {
    drawInitialEmblem(
      ctx,
      gameMeta.shortName,
      badgeX + 10,
      badgeY + 10,
      36,
      10,
      palette.accent,
      palette.accentText,
    );
  }
  ctx.fillStyle = palette.textPrimary;
  ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(gameMeta.name, badgeX + 58, badgeY + badgeH / 2);

  // Poster Title Banner
  const titleY = 148;
  const kindMeta: Record<PosterKind, { eyebrow: string; title: string }> = {
    pubgm_standings: {
      eyebrow: 'KLASEMEN SEMENTARA · OVERALL STANDINGS',
      title: 'TOP KLASEMEN PUBG MOBILE',
    },
    ff_standings: {
      eyebrow: 'KLASEMEN SEMENTARA · OVERALL STANDINGS',
      title: 'TOP KLASEMEN FREE FIRE',
    },
    pubgm_mvp: {
      eyebrow: 'PLAYER SPOTLIGHT · KILL LEADERBOARD',
      title: 'MVP SEMENTARA PUBG MOBILE',
    },
    ff_mvp: {
      eyebrow: 'PLAYER SPOTLIGHT · KILL LEADERBOARD',
      title: 'MVP SEMENTARA FREE FIRE',
    },
    ml_bracket: {
      eyebrow: 'SKET PERTANDINGAN · KNOCKOUT BRACKET',
      title: 'SKET & TIM LOLOS MOBILE LEGENDS',
    },
    ml_result: {
      eyebrow: 'REKAP MATCH RESMI · HASIL PERTANDINGAN',
      title: 'HASIL PERTANDINGAN MOBILE LEGENDS',
    },
  };

  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.accent;
  ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(kindMeta[input.kind].eyebrow, padX, titleY);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = '900 42px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, kindMeta[input.kind].title, width - padX * 2), padX, titleY + 28);

  const contentTop = 244;
  const footerHeight = 76;
  const contentBottom = height - footerHeight - 28;
  const contentWidth = width - padX * 2;

  // =========================================================================
  // BODY RENDER BY POSTER KIND
  // =========================================================================
  if (input.kind === 'pubgm_standings' || input.kind === 'ff_standings') {
    const standings = input.standings ?? [];
    const leader = standings[0];

    // #1 Leader Highlight Card
    const heroH = 128;
    drawRoundedRect(ctx, padX, contentTop, contentWidth, heroH, 24);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (leader) {
      drawInitialEmblem(
        ctx,
        leader.shortTag || leader.teamName,
        padX + 24,
        contentTop + 26,
        76,
        20,
        palette.accent,
        palette.accentText,
      );
      ctx.fillStyle = palette.accent;
      ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('#1 PEMIMPIN KLASEMEN SEMENTARA', padX + 120, contentTop + 26);

      ctx.fillStyle = palette.textPrimary;
      ctx.font = '900 32px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        truncateText(ctx, leader.teamName, 500),
        padX + 120,
        contentTop + 54,
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = palette.accent;
      ctx.font = '900 40px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${leader.totalPoints} PTS`, width - padX - 26, contentTop + 28);

      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        `${leader.winsCount} ${gameMeta.winLabel} · ${leader.killPoints} Kill · ${leader.placementPoints} Place`,
        width - padX - 26,
        contentTop + 78,
      );
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Menunggu hasil match untuk klasemen sementara.', padX + 28, contentTop + 48);
    }

    // Standings Table Container
    const tableY = contentTop + heroH + 22;
    const tableH = contentBottom - tableY;
    drawRoundedRect(ctx, padX, tableY, contentWidth, tableH, 24);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Header Row
    const headH = 54;
    drawRoundedRect(ctx, padX, tableY, contentWidth, headH, 24);
    ctx.fillStyle = palette.cardAltBg;
    ctx.fill();

    ctx.fillStyle = palette.textMuted;
    ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const midHeadY = tableY + headH / 2;
    ctx.fillText('RANK', padX + 24, midHeadY);
    ctx.fillText('TIM', padX + 110, midHeadY);
    ctx.textAlign = 'right';
    ctx.fillText('MATCH', width - padX - 380, midHeadY);
    ctx.fillText(gameMeta.winLabel.toUpperCase(), width - padX - 290, midHeadY);
    ctx.fillText('PLACE', width - padX - 200, midHeadY);
    ctx.fillText('KILL', width - padX - 115, midHeadY);
    ctx.fillText('TOTAL', width - padX - 24, midHeadY);
    ctx.textAlign = 'left';

    const maxRows = input.aspect === 'square' ? 8 : 12;
    const rows = standings.slice(0, maxRows);
    const availRowH = tableH - headH - 16;
    const rowH = Math.min(68, Math.floor(availRowH / Math.max(1, rows.length)));

    rows.forEach((row, index) => {
      const ry = tableY + headH + 8 + index * rowH;
      const midY = ry + rowH / 2;

      if (index % 2 === 1) {
        ctx.fillStyle = palette.rowHover;
        ctx.fillRect(padX + 8, ry, contentWidth - 16, rowH);
      }

      // Rank pill
      const displayRank = row.rank > 0 ? row.rank : index + 1;
      const pillColor = displayRank === 1 ? palette.accent : displayRank <= 3 ? '#3B82F6' : palette.cardAltBg;
      const pillText = displayRank === 1 ? palette.accentText : displayRank <= 3 ? '#FFFFFF' : palette.textMuted;
      drawRoundedRect(ctx, padX + 24, midY - 16, 44, 32, 10);
      ctx.fillStyle = pillColor;
      ctx.fill();
      ctx.fillStyle = pillText;
      ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`#${displayRank}`, padX + 46, midY);

      // Team name
      ctx.textAlign = 'left';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, row.teamName, 360), padX + 110, midY);

      // Stats
      ctx.textAlign = 'right';
      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(String(row.matchesPlayed), width - padX - 380, midY);
      ctx.fillText(String(row.winsCount), width - padX - 290, midY);
      ctx.fillText(String(row.placementPoints), width - padX - 200, midY);
      ctx.fillText(String(row.killPoints), width - padX - 115, midY);

      ctx.fillStyle = index === 0 ? palette.accent : palette.textPrimary;
      ctx.font = '900 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(String(row.totalPoints), width - padX - 24, midY);
      ctx.textAlign = 'left';
    });
  } else if (input.kind === 'pubgm_mvp' || input.kind === 'ff_mvp') {
    const sortedPlayers = rankMvpPlayers(input.players ?? [], input.standings ?? []);
    const mvp = sortedPlayers[0];

    const mvpHeroImg = mvp
      ? await resolveSafeCanvasImage(mvp.photoUrl, mvp.photoFileId)
      : null;

    // #1 MVP Hero Card
    const heroH = input.aspect === 'square' ? 310 : 380;
    drawRoundedRect(ctx, padX, contentTop, contentWidth, heroH, 28);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    if (mvp) {
      const photoSize = heroH - 64;
      if (mvpHeroImg) {
        drawCircularOrRoundedImage(
          ctx,
          mvpHeroImg,
          padX + 32,
          contentTop + 32,
          photoSize,
          photoSize,
          24,
        );
      } else {
        drawInitialEmblem(
          ctx,
          mvp.nickname,
          padX + 32,
          contentTop + 32,
          photoSize,
          24,
          palette.cardAltBg,
          palette.accent,
        );
      }

      const infoX = padX + 32 + photoSize + 36;
      const infoMaxW = contentWidth - photoSize - 100;

      ctx.textBaseline = 'top';
      drawRoundedRect(ctx, infoX, contentTop + 42, 220, 38, 19);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      ctx.fillStyle = palette.accentText;
      ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TOP #1 MVP LEADER', infoX + 110, contentTop + 61);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = '900 48px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, mvp.nickname, infoMaxW), infoX, contentTop + 98);

      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        truncateText(ctx, `${mvp.teamName} · ${mvp.roleInTeam}`, infoMaxW),
        infoX,
        contentTop + 162,
      );

      // Kill KPI boxes
      const kpiY = contentTop + heroH - 122;
      const kpiW = Math.floor((infoMaxW - 18) / 2);
      drawRoundedRect(ctx, infoX, kpiY, kpiW, 88, 18);
      ctx.fillStyle = palette.cardAltBg;
      ctx.fill();
      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('TOTAL KILLS', infoX + 20, kpiY + 16);
      ctx.fillStyle = palette.accent;
      ctx.font = '900 36px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(String(mvp.totalKills), infoX + 20, kpiY + 40);

      drawRoundedRect(ctx, infoX + kpiW + 18, kpiY, kpiW, 88, 18);
      ctx.fillStyle = palette.cardAltBg;
      ctx.fill();
      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('RATA-RATA / MATCH', infoX + kpiW + 38, kpiY + 16);
      const avgKills =
        mvp.matchesPlayed > 0
          ? (mvp.totalKills / mvp.matchesPlayed).toFixed(1)
          : '0.0';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = '900 36px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${avgKills}`, infoX + kpiW + 38, kpiY + 40);
    } else {
      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Belum ada data eliminasi MVP pemain.', padX + 36, contentTop + 140);
    }

    // Runner-up MVP List (#2 - #6)
    const listY = contentTop + heroH + 24;
    const runners = sortedPlayers.slice(1, input.aspect === 'square' ? 5 : 7);
    const cardGap = 16;
    const availListH = contentBottom - listY;
    const itemH = Math.min(
      96,
      Math.floor((availListH - cardGap * Math.max(0, runners.length - 1)) / Math.max(1, runners.length)),
    );

    for (let i = 0; i < runners.length; i += 1) {
      const p = runners[i];
      const ry = listY + i * (itemH + cardGap);
      drawRoundedRect(ctx, padX, ry, contentWidth, itemH, 20);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.strokeStyle = palette.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textBaseline = 'middle';
      const midY = ry + itemH / 2;

      drawRoundedRect(ctx, padX + 20, midY - 20, 52, 40, 12);
      ctx.fillStyle = palette.cardAltBg;
      ctx.fill();
      ctx.fillStyle = palette.textPrimary;
      ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`#${p.mvpRank}`, padX + 46, midY);

      ctx.textAlign = 'left';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = '800 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, p.nickname, 460), padX + 94, midY - 12);

      ctx.fillStyle = palette.textMuted;
      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        truncateText(ctx, `${p.teamName} · ${p.roleInTeam}`, 460),
        padX + 94,
        midY + 15,
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = palette.accent;
      ctx.font = '900 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${p.totalKills} KILLS`, width - padX - 28, midY);
      ctx.textAlign = 'left';
    }
  } else if (input.kind === 'ml_bracket') {
    const matches = input.mlMatches ?? [];
    const stagesOrder: Array<{ key: MlBracketMatch['stage']; label: string }> = [
      { key: 'QUARTERFINAL', label: 'QUARTERFINAL' },
      { key: 'SEMIFINAL', label: 'SEMIFINAL' },
      { key: 'FINAL', label: 'GRAND FINAL' },
      { key: 'THIRD_PLACE', label: 'PEREBUTAN JUARA 3' },
    ];

    const populatedStages = stagesOrder.filter((st) =>
      matches.some((m) => m.stage === st.key),
    );
    const activeStages = populatedStages.length > 0 ? populatedStages : stagesOrder.slice(0, 3);

    if (matches.length === 0) {
      drawRoundedRect(ctx, padX, contentTop, contentWidth, 260, 24);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Belum ada sket pertandingan Bracket Mobile Legends.',
        width / 2,
        contentTop + 130,
      );
      ctx.textAlign = 'left';
    } else {
      let cursorY = contentTop;
      const flatCards: Array<{ stageLabel: string; match: MlBracketMatch }> = [];
      for (const st of activeStages) {
        const list = matches.filter((m) => m.stage === st.key);
        for (const m of list) {
          flatCards.push({ stageLabel: st.label, match: m });
        }
      }

      const maxCards = input.aspect === 'square' ? 6 : 8;
      const shown = flatCards.slice(0, maxCards);
      const cols = shown.length > 3 ? 2 : 1;
      const gap = 18;
      const cardW = cols === 2 ? Math.floor((contentWidth - gap) / 2) : contentWidth;
      const rowsNeeded = Math.ceil(shown.length / cols);
      const availH = contentBottom - cursorY;
      const cardH = Math.min(
        cols === 1 ? 190 : 210,
        Math.floor((availH - gap * Math.max(0, rowsNeeded - 1)) / Math.max(1, rowsNeeded)),
      );

      shown.forEach(({ stageLabel, match }, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = padX + col * (cardW + gap);
        const cy = cursorY + row * (cardH + gap);

        drawRoundedRect(ctx, cx, cy, cardW, cardH, 22);
        ctx.fillStyle = palette.cardBg;
        ctx.fill();
        ctx.strokeStyle =
          match.status === 'LIVE' ? '#EF4444' : match.winnerName ? palette.accent : palette.cardBorder;
        ctx.lineWidth = match.winnerName || match.status === 'LIVE' ? 2 : 1.5;
        ctx.stroke();

        // Top Stage & Match Label
        ctx.textBaseline = 'top';
        ctx.fillStyle = palette.accent;
        ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`${stageLabel} · ${match.matchLabel} · ${match.bestOf}`, cx + 22, cy + 18);

        // Team A row
        const rowAY = cy + 48;
        const winA = match.winnerName && match.winnerName === match.teamAName;
        const winB = match.winnerName && match.winnerName === match.teamBName;

        drawRoundedRect(ctx, cx + 18, rowAY, cardW - 36, 46, 12);
        ctx.fillStyle = winA ? palette.accentSoft : palette.cardAltBg;
        ctx.fill();
        ctx.textBaseline = 'middle';
        ctx.fillStyle = palette.textPrimary;
        ctx.font = `${winA ? '800' : '700'} 19px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.fillText(truncateText(ctx, match.teamAName, cardW - 120), cx + 32, rowAY + 23);
        ctx.textAlign = 'right';
        ctx.fillStyle = winA ? palette.accent : palette.textPrimary;
        ctx.font = '900 22px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(String(match.scoreA), cx + cardW - 34, rowAY + 23);
        ctx.textAlign = 'left';

        // Team B row
        const rowBY = rowAY + 54;
        drawRoundedRect(ctx, cx + 18, rowBY, cardW - 36, 46, 12);
        ctx.fillStyle = winB ? palette.accentSoft : palette.cardAltBg;
        ctx.fill();
        ctx.fillStyle = palette.textPrimary;
        ctx.font = `${winB ? '800' : '700'} 19px "Plus Jakarta Sans", system-ui, sans-serif`;
        ctx.fillText(truncateText(ctx, match.teamBName, cardW - 120), cx + 32, rowBY + 23);
        ctx.textAlign = 'right';
        ctx.fillStyle = winB ? palette.accent : palette.textPrimary;
        ctx.font = '900 22px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(String(match.scoreB), cx + cardW - 34, rowBY + 23);
        ctx.textAlign = 'left';

        // Winner / Status footer inside card
        const footY = cy + cardH - 26;
        ctx.fillStyle = match.winnerName ? '#10B981' : palette.textMuted;
        ctx.font = '800 13px "Plus Jakarta Sans", system-ui, sans-serif';
        const statusLabel = match.winnerName
          ? `LOLOS / MENANG: ${match.winnerName.toUpperCase()}`
          : match.status === 'LIVE'
            ? 'SEDANG BERLANGSUNG (LIVE)'
            : 'MENUNGGU HASIL';
        ctx.fillText(truncateText(ctx, statusLabel, cardW - 44), cx + 22, footY);
      });
    }
  } else if (input.kind === 'ml_result') {
    const match =
      input.selectedMlMatch ??
      (input.mlMatches ?? []).find((m) => Boolean(m.winnerName)) ??
      (input.mlMatches ?? [])[0] ??
      null;

    if (!match) {
      drawRoundedRect(ctx, padX, contentTop, contentWidth, 300, 24);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText('Pilih pertandingan Mobile Legends terlebih dahulu.', width / 2, contentTop + 150);
      ctx.textAlign = 'left';
    } else {
      const boxH = contentBottom - contentTop;
      drawRoundedRect(ctx, padX, contentTop, contentWidth, boxH, 28);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Match Meta Badge
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      drawRoundedRect(ctx, width / 2 - 220, contentTop + 40, 440, 48, 24);
      ctx.fillStyle = palette.cardAltBg;
      ctx.fill();
      ctx.fillStyle = palette.accent;
      ctx.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        `${match.stage} · ${match.matchLabel} · ${match.bestOf}`,
        width / 2,
        contentTop + 64,
      );

      // Teams & Scoreboard
      const midY = contentTop + Math.round(boxH * 0.42);
      const colCenterA = padX + contentWidth * 0.24;
      const colCenterB = padX + contentWidth * 0.76;

      drawInitialEmblem(
        ctx,
        match.teamAName,
        colCenterA - 68,
        midY - 125,
        136,
        34,
        match.winnerName === match.teamAName ? palette.accent : palette.cardAltBg,
        match.winnerName === match.teamAName ? palette.accentText : palette.textPrimary,
      );
      drawInitialEmblem(
        ctx,
        match.teamBName,
        colCenterB - 68,
        midY - 125,
        136,
        34,
        match.winnerName === match.teamBName ? palette.accent : palette.cardAltBg,
        match.winnerName === match.teamBName ? palette.accentText : palette.textPrimary,
      );

      ctx.fillStyle = palette.textPrimary;
      ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, match.teamAName, 310), colCenterA, midY + 46);
      ctx.fillText(truncateText(ctx, match.teamBName, 310), colCenterB, midY + 46);

      // Center Huge Score
      ctx.fillStyle = palette.accent;
      ctx.font = '900 84px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${match.scoreA}  :  ${match.scoreB}`, width / 2, midY - 40);

      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        match.status === 'DONE' ? 'FINAL SCORE' : match.status === 'LIVE' ? 'LIVE SCORE' : 'SCHEDULED',
        width / 2,
        midY + 24,
      );

      // Winner Banner at bottom of card
      const bannerY = contentTop + boxH - 185;
      drawRoundedRect(ctx, padX + 42, bannerY, contentWidth - 84, 130, 24);
      ctx.fillStyle = match.winnerName ? palette.accentSoft : palette.cardAltBg;
      ctx.fill();
      ctx.strokeStyle = match.winnerName ? palette.accent : palette.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = palette.accent;
      ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        match.stage === 'FINAL' ? 'JUARA TURNAMEN' : 'TIM LOLOS KE BABAK SELANJUTNYA',
        width / 2,
        bannerY + 34,
      );

      ctx.fillStyle = palette.textPrimary;
      ctx.font = '900 34px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        truncateText(ctx, match.winnerName || 'Belum Ditentukan', contentWidth - 130),
        width / 2,
        bannerY + 76,
      );

      if (match.mvpPlayerName) {
        ctx.fillStyle = palette.textMuted;
        ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`Match MVP: ${match.mvpPlayerName}`, width / 2, bannerY + 108);
      }
      ctx.textAlign = 'left';
    }
  }

  // Bottom Footer Bar
  const footTop = height - footerHeight;
  ctx.fillStyle = palette.footerBg;
  ctx.fillRect(0, footTop, width, footerHeight);

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  const dateStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  ctx.fillText(`${siteName} · Update Resmi ${dateStr}`, padX, footTop + footerHeight / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = palette.accent;
  ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('LIVE REAL-TIME CLASSMENT', width - padX, footTop + footerHeight / 2);
  ctx.textAlign = 'left';
}

export function buildPosterCaption(input: PosterRenderInput): string {
  const game = getGameFromKind(input.kind);
  const gameMeta = GAME_META[game];
  const seasonText = input.season
    ? `${input.season.name} (Season ${input.season.seasonNumber})`
    : gameMeta.name;

  if (input.kind === 'pubgm_standings' || input.kind === 'ff_standings') {
    const top3 = (input.standings ?? []).slice(0, 3);
    const lines = top3.map(
      (r, i) => `#${r.rank > 0 ? r.rank : i + 1} ${r.teamName} — ${r.totalPoints} Pts (${r.winsCount} ${gameMeta.winLabel})`,
    );
    return [
      `🏆 UPDATE KLASEMEN SEMENTARA ${gameMeta.name.toUpperCase()}`,
      `📌 ${seasonText}`,
      '',
      ...(lines.length > 0 ? lines : ['Menunggu hasil match terbaru.']),
      '',
      `#EsportPeninjauan #${gameMeta.shortName.replace(/\s+/g, '')} #KlasemenLive`,
    ].join('\n');
  }

  if (input.kind === 'pubgm_mvp' || input.kind === 'ff_mvp') {
    const top3 = rankMvpPlayers(input.players ?? [], input.standings ?? []).slice(0, 3);
    const lines = top3.map(
      (p) => `#${p.mvpRank} ${p.nickname} (${p.teamName}) — ${p.totalKills} Kills`,
    );
    return [
      `🎯 TOP MVP SEMENTARA ${gameMeta.name.toUpperCase()}`,
      `📌 ${seasonText}`,
      '',
      ...(lines.length > 0 ? lines : ['Menunggu pembaruan statistik eliminasi.']),
      '',
      `#EsportPeninjauan #MVP #${gameMeta.shortName.replace(/\s+/g, '')}`,
    ].join('\n');
  }

  if (input.kind === 'ml_bracket') {
    const matches = (input.mlMatches ?? []).slice(0, 4);
    const lines = matches.map(
      (m) =>
        `• [${m.stage}] ${m.teamAName} (${m.scoreA}) vs (${m.scoreB}) ${m.teamBName}${
          m.winnerName ? ` → Lolos: ${m.winnerName}` : ''
        }`,
    );
    return [
      `⚔️ SKET PERTANDINGAN MOBILE LEGENDS`,
      `📌 ${seasonText}`,
      '',
      ...(lines.length > 0 ? lines : ['Bracket sedang berlangsung.']),
      '',
      '#EsportPeninjauan #MLBB #BracketTurnamen',
    ].join('\n');
  }

  const m = input.selectedMlMatch ?? (input.mlMatches ?? [])[0];
  if (!m) {
    return `⚔️ HASIL PERTANDINGAN MOBILE LEGENDS — ${seasonText}`;
  }
  return [
    `🔥 HASIL PERTANDINGAN MOBILE LEGENDS (${m.stage} · ${m.matchLabel})`,
    `📌 ${seasonText}`,
    '',
    `${m.teamAName} [${m.scoreA} - ${m.scoreB}] ${m.teamBName}`,
    m.winnerName ? `✅ Lolos / Menang: ${m.winnerName}` : '⏳ Pertandingan sedang berlangsung',
    m.mvpPlayerName ? `⭐ Match MVP: ${m.mvpPlayerName}` : '',
    '',
    '#EsportPeninjauan #MLBB #HasilPertandingan',
  ]
    .filter(Boolean)
    .join('\n');
}

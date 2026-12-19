import type {
  GameSlug,
  MlBracketMatch,
  Player,
  Season,
  SiteSettings,
  Team,
  TeamStandingRow,
} from '../types/database.ts';
import { GAME_META } from './assets.ts';
import {
  getGoogleDriveLegacyThumbnailUrl,
  isGoogleDriveFileId,
} from './googleDrive.ts';
import { getInitials, sanitizeRealMediaUrl } from './initials.ts';
import { rankMlMvpPlayers, rankMvpPlayers } from './scoring.ts';
import { fetchCachedImageUrl } from './storage.ts';
import { getOfficialGameLogoDataUrl } from '../components/shared/GameLogo.tsx';

export type PosterKind =
  | 'pubgm_standings'
  | 'pubgm_mvp'
  | 'ff_standings'
  | 'ff_mvp'
  | 'ml_bracket'
  | 'ml_mvp'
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
  teams?: Team[];
  mlMatches?: MlBracketMatch[];
  selectedMlMatch?: MlBracketMatch | null;
}

interface ThemePalette {
  isLight: boolean;
  bgBase: string;
  bgSecondary: string;
  cardBg: string;
  cardAltBg: string;
  rowBorder: string;
  textPrimary: string;
  textMuted: string;
  stripeTint: string;
  dotColor: string;
  pillBg: string;
}

const EP_PURPLE = '#8652F0';
const EP_BLUE = '#3B6EF6';
const EP_CYAN = '#20D8CF';
const EP_GREEN = '#00B878';
const EP_LIME = '#50F020';

function getGameFromKind(kind: PosterKind): GameSlug {
  if (kind.startsWith('pubgm_')) return 'pubgm';
  if (kind.startsWith('ff_')) return 'ff';
  return 'ml';
}

function getPalette(theme: PosterTheme): ThemePalette {
  if (theme === 'light') {
    return {
      isLight: true,
      bgBase: '#F8FAFF',
      bgSecondary: '#EEF3FB',
      cardBg: '#FFFFFF',
      cardAltBg: '#F4F7FC',
      rowBorder: '#E9EEF6',
      textPrimary: '#12161F',
      textMuted: '#475569',
      stripeTint: 'rgba(255, 255, 255, 0.52)',
      dotColor: 'rgba(134, 82, 240, 0.22)',
      pillBg: '#FFFFFF',
    };
  }
  return {
    isLight: false,
    bgBase: '#0A0F1E',
    bgSecondary: '#11182C',
    cardBg: '#121A2E',
    cardAltBg: '#18223A',
    rowBorder: 'rgba(255, 255, 255, 0.08)',
    textPrimary: '#F8FAFC',
    textMuted: '#94A3B8',
    stripeTint: 'rgba(255, 255, 255, 0.04)',
    dotColor: 'rgba(32, 216, 207, 0.24)',
    pillBg: '#151E34',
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

function createEpGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): CanvasGradient {
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, EP_PURPLE);
  grad.addColorStop(0.45, EP_BLUE);
  grad.addColorStop(0.75, EP_CYAN);
  grad.addColorStop(1, EP_GREEN);
  return grad;
}

function createCyanGreenGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): CanvasGradient {
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, EP_CYAN);
  grad.addColorStop(1, EP_GREEN);
  return grad;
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

function extractSocialHandle(rawUrl: string | null | undefined, fallback: string): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return fallback;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const u = new URL(withProto);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    const parts = u.pathname.split('/').filter(Boolean);
    if (host.includes('wa.me') || host.includes('whatsapp')) {
      return fallback;
    }
    if (parts.length > 0) {
      const candidate = decodeURIComponent(parts[parts.length - 1]).replace(/^@/, '');
      if (candidate && !['watch', 'channel', 'share'].includes(candidate.toLowerCase())) {
        return candidate;
      }
      if (parts.length > 1) {
        return decodeURIComponent(parts[0]).replace(/^@/, '');
      }
    }
    return fallback;
  } catch {
    return trimmed.slice(0, 22);
  }
}

function loadCorsImage(url: string, timeoutMs = 2800): Promise<HTMLImageElement | null> {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = setTimeout(() => resolve(null), timeoutMs);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

async function resolveSafeCanvasImage(
  directUrl?: string | null,
  fileId?: string | null,
): Promise<HTMLImageElement | null> {
  try {
    const candidates: string[] = [];
    const safeDirect = sanitizeRealMediaUrl(directUrl);
    if (safeDirect) candidates.push(safeDirect);

    if (fileId) {
      try {
        const cached = await fetchCachedImageUrl(fileId);
        if (cached && !candidates.includes(cached)) candidates.push(cached);
      } catch {
        // Continue to Drive fallback if applicable
      }
      if (isGoogleDriveFileId(fileId)) {
        const legacy = getGoogleDriveLegacyThumbnailUrl(fileId);
        if (legacy && !candidates.includes(legacy)) candidates.push(legacy);
      }
    }

    for (const url of candidates) {
      if (!url || url.startsWith('svg:')) continue;
      const loaded = await loadCorsImage(url);
      if (loaded) return loaded;
    }

    return null;
  } catch {
    return null;
  }
}

function getPosterWebsiteHost(): string {
  if (typeof window !== 'undefined' && window.location.hostname) {
    const host = window.location.hostname.trim();
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return host;
    }
  }
  return 'esport-peninjauan.vercel.app';
}

function drawGlobeIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * 0.48, r, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.stroke();
  ctx.restore();
}

async function loadOfficialSvgImage(dataUrl: string): Promise<HTMLImageElement | null> {
  // Strictly allow only locally generated SVG data URLs from getOfficialGameLogoDataUrl
  if (!dataUrl.startsWith('data:image/svg+xml;')) return null;
  try {
    return await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => resolve(null), 2000);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = dataUrl;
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
  const initials = getInitials(label, 'EP');
  ctx.fillText(initials, x + size / 2, y + size / 2 + 1);
  ctx.restore();
}

/**
 * Futuristic slanted outlined EP monogram matching reference header & footer
 */
function drawFuturisticEpMonogram(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  inverted = false,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.transform(1, 0, -0.22, 1, 14, 0);

  // Outer glowing stroke
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const strokeGrad = ctx.createLinearGradient(0, 0, 108, 68);
  strokeGrad.addColorStop(0, EP_CYAN);
  strokeGrad.addColorStop(0.55, '#38BDF8');
  strokeGrad.addColorStop(1, EP_GREEN);

  ctx.font = 'italic 900 58px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (!inverted) {
    ctx.shadowColor = 'rgba(32, 216, 207, 0.35)';
    ctx.shadowBlur = 14;
  }
  ctx.lineWidth = 7;
  ctx.strokeStyle = inverted ? '#20D8CF' : strokeGrad;
  ctx.strokeText('EP', 0, 0);

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('EP', 0, 0);

  // Subtle cyan inner outline accent
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = EP_CYAN;
  ctx.strokeText('EP', 0, 0);
  ctx.restore();
}

function drawTrophyIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 40;
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;

  // Cup bowl
  ctx.beginPath();
  ctx.moveTo(-11, -12);
  ctx.lineTo(11, -12);
  ctx.lineTo(9, 0);
  ctx.quadraticCurveTo(8, 7, 0, 8);
  ctx.quadraticCurveTo(-8, 7, -9, 0);
  ctx.closePath();
  ctx.fill();

  // Left & Right Handles
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.bezierCurveTo(-18, -10, -18, 1, -9, 1);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(10, -10);
  ctx.bezierCurveTo(18, -10, 18, 1, 9, 1);
  ctx.stroke();

  // Stem & Base
  ctx.fillRect(-2.5, 7, 5, 6);
  drawRoundedRect(ctx, -8, 12, 16, 4.2, 2);
  ctx.fill();

  // Star inside cup
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const outerA = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const innerA = outerA + Math.PI / 5;
    const ox = Math.cos(outerA) * 3.8;
    const oy = -4 + Math.sin(outerA) * 3.8;
    const ix = Math.cos(innerA) * 1.7;
    const iy = -4 + Math.sin(innerA) * 1.7;
    if (i === 0) ctx.moveTo(ox, oy);
    else ctx.lineTo(ox, oy);
    ctx.lineTo(ix, iy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHalftoneDots(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  cols: number,
  rows: number,
  spacing: number,
  maxRadius: number,
  color: string,
  fadeDir: 'right-to-left' | 'left-to-right',
) {
  ctx.save();
  ctx.fillStyle = color;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const t =
        fadeDir === 'right-to-left'
          ? (c + 1) / cols
          : (cols - c) / cols;
      const rad = maxRadius * Math.pow(t, 0.9);
      if (rad < 0.7) continue;
      ctx.globalAlpha = Math.min(0.85, t * 0.75);
      ctx.beginPath();
      ctx.arc(startX + c * spacing, startY + r * spacing, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: ThemePalette,
) {
  // Base vertical gradient
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, palette.bgBase);
  baseGrad.addColorStop(0.55, palette.isLight ? '#FFFFFF' : palette.bgSecondary);
  baseGrad.addColorStop(1, palette.bgSecondary);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Top-left Purple ambient glow
  const topLeftGlow = ctx.createRadialGradient(80, 30, 10, 80, 30, 420);
  topLeftGlow.addColorStop(0, palette.isLight ? 'rgba(134, 82, 240, 0.24)' : 'rgba(134, 82, 240, 0.30)');
  topLeftGlow.addColorStop(0.55, palette.isLight ? 'rgba(32, 216, 207, 0.14)' : 'rgba(32, 216, 207, 0.12)');
  topLeftGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = topLeftGlow;
  ctx.fillRect(0, 0, width, height);

  // Top-right Cyan/Blue futuristic corner sweep
  const topRightGlow = ctx.createRadialGradient(width - 40, 30, 20, width - 40, 30, 460);
  topRightGlow.addColorStop(0, palette.isLight ? 'rgba(32, 216, 207, 0.48)' : 'rgba(32, 216, 207, 0.28)');
  topRightGlow.addColorStop(0.5, palette.isLight ? 'rgba(59, 130, 246, 0.18)' : 'rgba(59, 130, 246, 0.14)');
  topRightGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = topRightGlow;
  ctx.fillRect(0, 0, width, height);

  // Bottom-right Cyan/Green corner glow
  const botRightGlow = ctx.createRadialGradient(width - 40, height - 80, 20, width - 40, height - 80, 440);
  botRightGlow.addColorStop(0, palette.isLight ? 'rgba(0, 184, 120, 0.42)' : 'rgba(0, 184, 120, 0.26)');
  botRightGlow.addColorStop(0.5, palette.isLight ? 'rgba(32, 216, 207, 0.25)' : 'rgba(32, 216, 207, 0.14)');
  botRightGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = botRightGlow;
  ctx.fillRect(0, 0, width, height);

  // Bottom-left Purple glow
  const botLeftGlow = ctx.createRadialGradient(60, height - 110, 20, 60, height - 110, 380);
  botLeftGlow.addColorStop(0, palette.isLight ? 'rgba(134, 82, 240, 0.26)' : 'rgba(134, 82, 240, 0.24)');
  botLeftGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = botLeftGlow;
  ctx.fillRect(0, 0, width, height);

  // Translucent angled geometric bands across canvas
  ctx.save();
  ctx.fillStyle = palette.stripeTint;
  const bands = [
    { x: 180, w: 68 },
    { x: 380, w: 46 },
    { x: 580, w: 94 },
    { x: 820, w: 54 },
  ];
  for (const b of bands) {
    ctx.beginPath();
    ctx.moveTo(b.x, 0);
    ctx.lineTo(b.x + b.w, 0);
    ctx.lineTo(b.x + b.w - 380, height);
    ctx.lineTo(b.x - 380, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Sharp neon diagonal accent slashes at top-right & bottom-right corners
  ctx.save();
  ctx.strokeStyle = EP_CYAN;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(width - 140, 340);
  ctx.lineTo(width + 20, 150);
  ctx.stroke();

  ctx.strokeStyle = EP_GREEN;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(width - 105, 345);
  ctx.lineTo(width + 20, 195);
  ctx.stroke();

  // Bottom-right diagonal slash accents
  ctx.strokeStyle = EP_PURPLE;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(width - 145, height - 155);
  ctx.lineTo(width + 15, height - 345);
  ctx.stroke();

  ctx.strokeStyle = EP_CYAN;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(width - 105, height - 150);
  ctx.lineTo(width + 20, height - 300);
  ctx.stroke();
  ctx.restore();

  // Edge halftone dots (top-right & bottom-left)
  drawHalftoneDots(ctx, width - 105, 190, 6, 8, 15, 3.6, palette.dotColor, 'right-to-left');
  drawHalftoneDots(ctx, 14, height - 470, 5, 14, 15, 3.8, palette.dotColor, 'left-to-right');
}

// Exact SVG paths matching web footer (src/App.tsx)
const FOOTER_SOCIAL_PATHS = {
  wa: 'M12 2a10 10 0 0 0-8.54 15.22L2 22l4.94-1.39A10 10 0 1 0 12 2Zm5.13 14.12c-.22.61-1.27 1.17-1.76 1.24-.45.07-1.02.1-1.64-.1a14.8 14.8 0 0 1-1.5-.55c-2.64-1.14-4.37-3.82-4.5-4-.13-.18-1.08-1.44-1.08-2.74s.68-1.94.92-2.21c.24-.27.53-.34.7-.34h.5c.16 0 .38-.06.6.46.22.53.75 1.83.82 1.96.07.13.11.29.02.47-.09.18-.13.29-.27.45-.13.16-.28.35-.4.47-.13.13-.27.28-.12.55.15.27.68 1.12 1.46 1.81 1 .89 1.85 1.17 2.12 1.3.27.13.42.11.58-.07.16-.18.67-.78.85-1.05.18-.27.36-.22.6-.13.24.09 1.56.74 1.83.87.27.13.44.2.5.31.07.11.07.64-.15 1.25Z',
  yt: 'M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8ZM9.6 15.6V8.4L15.9 12l-6.3 3.6Z',
  tt: 'M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z',
  fb: 'M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.7v3h2.6v8h3.2Z',
} as const;

function drawSocialBadge(
  ctx: CanvasRenderingContext2D,
  platform: 'wa' | 'yt' | 'tt' | 'fb',
  cx: number,
  cy: number,
  radius = 15,
) {
  ctx.save();
  const size = radius * 2;
  const x = cx - radius;
  const y = cy - radius;
  const boxRadius = Math.round(size * 0.34);

  if (platform === 'wa') {
    // Matches web footer Ikuti Kami gradient pill (from-[#00B878] to-[#50F020])
    const waGrad = ctx.createLinearGradient(x, y, x + size, y + size);
    waGrad.addColorStop(0, '#00B878');
    waGrad.addColorStop(1, '#50F020');
    ctx.fillStyle = waGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  } else if (platform === 'yt') {
    drawRoundedRect(ctx, x, y, size, size, boxRadius);
    ctx.fillStyle = '#FF0000';
    ctx.fill();
  } else if (platform === 'tt') {
    drawRoundedRect(ctx, x, y, size, size, boxRadius);
    ctx.fillStyle = '#0F1117';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.25;
    ctx.stroke();
  } else {
    drawRoundedRect(ctx, x, y, size, size, boxRadius);
    ctx.fillStyle = '#1877F2';
    ctx.fill();
  }

  // Render exact 24x24 SVG glyph path centered inside badge
  const iconSize = size * 0.54;
  const scale = iconSize / 24;
  ctx.translate(cx - iconSize / 2, cy - iconSize / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#FFFFFF';
  if (typeof Path2D !== 'undefined') {
    ctx.fill(new Path2D(FOOTER_SOCIAL_PATHS[platform]));
  }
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
  const palette = getPalette(input.theme);
  const siteName = input.siteSettings?.siteName || 'Esport Peninjauan';

  // 1. Futuristic EP Backdrop
  drawBackdrop(ctx, width, height, palette);

  const padX = 56;
  const headerY = 44;

  const [brandImg, gameImg] = await Promise.all([
    resolveSafeCanvasImage(
      input.siteSettings?.webLogoUrl,
      input.siteSettings?.webLogoFileId,
    ),
    loadOfficialSvgImage(getOfficialGameLogoDataUrl(game)),
  ]);

  // 2. Top Header Strip (Web Brand Logo + Esport Peninjauan + Season | Game Pill)
  if (brandImg) {
    drawRoundedRect(ctx, padX, headerY, 70, 70, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 234, 242, 0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawCircularOrRoundedImage(ctx, brandImg, padX, headerY, 70, 70, 18);
  } else {
    drawFuturisticEpMonogram(ctx, padX - 4, headerY + 2, 1.05);
  }

  const brandTextX = padX + (brandImg ? 88 : 124);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.textPrimary;
  ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, siteName.toUpperCase(), 480), brandTextX, headerY + 7);

  const seasonWord = input.season ? `Season ${input.season.seasonNumber}` : 'Resmi';
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = palette.textMuted;
  const prefixLabel = `${gameMeta.name} — `;
  ctx.fillText(prefixLabel, brandTextX, headerY + 41);
  const prefixW = ctx.measureText(prefixLabel).width;
  ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText(seasonWord, brandTextX + prefixW, headerY + 41);

  // Right Game Pill with Cyan-to-Green border & chevron
  const badgeW = 248;
  const badgeH = 58;
  const badgeX = width - padX - badgeW;
  const badgeY = headerY + 6;

  ctx.save();
  ctx.shadowColor = 'rgba(18, 22, 31, 0.08)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 29);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 29);
  ctx.strokeStyle = createCyanGreenGradient(ctx, badgeX, badgeY, badgeX + badgeW, badgeY);
  ctx.lineWidth = 2.2;
  ctx.stroke();

  if (gameImg) {
    if (game === 'ff') {
      drawRoundedRect(ctx, badgeX + 11, badgeY + 10, 38, 38, 10);
      ctx.fillStyle = '#0B0D12';
      ctx.fill();
      ctx.drawImage(gameImg, badgeX + 14, badgeY + 13, 32, 32);
    } else {
      drawCircularOrRoundedImage(ctx, gameImg, badgeX + 11, badgeY + 10, 38, 38, 10);
    }
  } else {
    drawInitialEmblem(
      ctx,
      gameMeta.shortName,
      badgeX + 12,
      badgeY + 11,
      36,
      10,
      EP_PURPLE,
      '#FFFFFF',
    );
  }

  ctx.fillStyle = palette.textPrimary;
  ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, gameMeta.name, 146), badgeX + 58, badgeY + badgeH / 2 + 1);

  // Downward chevron on right of pill
  ctx.save();
  ctx.strokeStyle = palette.textPrimary;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const chevX = badgeX + badgeW - 24;
  const chevY = badgeY + badgeH / 2 - 2;
  ctx.beginPath();
  ctx.moveTo(chevX - 6, chevY);
  ctx.lineTo(chevX, chevY + 6);
  ctx.lineTo(chevX + 6, chevY);
  ctx.stroke();
  ctx.restore();

  // 3. Eyebrow + Accent Bar + Two-Tone Split Headline
  const titleY = 148;
  const kindMeta: Record<
    PosterKind,
    { eyebrow: string; prefixTitle: string; purpleTitle: string; emptySpotMsg: string }
  > = {
    pubgm_standings: {
      eyebrow: 'KLASEMEN SEMENTARA - OVERALL STANDINGS',
      prefixTitle: 'TOP KLASEMEN ',
      purpleTitle: 'PUBG MOBILE',
      emptySpotMsg: 'Menunggu hasil match untuk klasemen sementara.',
    },
    ff_standings: {
      eyebrow: 'KLASEMEN SEMENTARA - OVERALL STANDINGS',
      prefixTitle: 'TOP KLASEMEN ',
      purpleTitle: 'FREE FIRE',
      emptySpotMsg: 'Menunggu hasil match untuk klasemen sementara.',
    },
    pubgm_mvp: {
      eyebrow: 'PLAYER SPOTLIGHT - KILL LEADERBOARD',
      prefixTitle: 'TOP MVP ',
      purpleTitle: 'PUBG MOBILE',
      emptySpotMsg: 'Menunggu data eliminasi MVP pemain PUBG Mobile.',
    },
    ff_mvp: {
      eyebrow: 'PLAYER SPOTLIGHT - KILL LEADERBOARD',
      prefixTitle: 'TOP MVP ',
      purpleTitle: 'FREE FIRE',
      emptySpotMsg: 'Menunggu data eliminasi MVP pemain Free Fire.',
    },
    ml_mvp: {
      eyebrow: 'PLAYER SPOTLIGHT - MATCH MVP LEADER',
      prefixTitle: 'TOP MVP ',
      purpleTitle: 'MOBILE LEGENDS',
      emptySpotMsg: 'Menunggu catatan Match MVP Mobile Legends.',
    },
    ml_bracket: {
      eyebrow: 'SKET PERTANDINGAN - KNOCKOUT BRACKET',
      prefixTitle: 'SKET BRACKET ',
      purpleTitle: 'MOBILE LEGENDS',
      emptySpotMsg: 'Menunggu jadwal & skor Bracket Mobile Legends.',
    },
    ml_result: {
      eyebrow: 'REKAP MATCH RESMI - HASIL PERTANDINGAN',
      prefixTitle: 'HASIL MATCH ',
      purpleTitle: 'MOBILE LEGENDS',
      emptySpotMsg: 'Pilih pertandingan Mobile Legends terlebih dahulu.',
    },
  };

  const meta = kindMeta[input.kind];
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = EP_GREEN;
  ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(meta.eyebrow, padX + 8, titleY);

  const eyeW = ctx.measureText(meta.eyebrow).width;
  const barX = padX + 8 + eyeW + 14;
  if (barX < width - padX - 40) {
    ctx.fillStyle = EP_CYAN;
    ctx.beginPath();
    ctx.arc(barX, titleY + 9, 2.5, 0, Math.PI * 2);
    ctx.fill();

    const barGrad = ctx.createLinearGradient(barX + 12, 0, width - padX - 180, 0);
    barGrad.addColorStop(0, '#0284C7');
    barGrad.addColorStop(0.55, EP_CYAN);
    barGrad.addColorStop(1, 'transparent');
    drawRoundedRect(ctx, barX + 12, titleY + 6, Math.max(80, width - padX - 180 - barX), 6, 3);
    ctx.fillStyle = barGrad;
    ctx.fill();
  }

  // Split Slanted Headline
  ctx.font = 'italic 900 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText(meta.prefixTitle, padX + 8, titleY + 32);
  const preTitleW = ctx.measureText(meta.prefixTitle).width;
  ctx.fillStyle = EP_PURPLE;
  ctx.fillText(
    truncateText(ctx, meta.purpleTitle, width - padX * 2 - preTitleW - 12),
    padX + 8 + preTitleW,
    titleY + 32,
  );

  // Dimensions for Spotlight + Main Container + Floating Live Pill + Footer
  const contentWidth = width - padX * 2;
  const spotlightY = 250;
  const spotlightH = 114;
  const tableY = spotlightY + spotlightH + 26;
  const footerMarginX = 18;
  const footerHeight = 84;
  const footerY = height - footerHeight - 14;
  const contentBottom = footerY - 38;
  const tableH = contentBottom - tableY;

  // 4. Spotlight Notice / Leader Card (Gradient border + Trophy tile + Right Stripes & Dots)
  const drawSpotlightCard = (
    renderContent: (innerX: number, innerMaxW: number) => void,
  ) => {
    ctx.save();
    ctx.shadowColor = 'rgba(134, 82, 240, 0.09)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
    drawRoundedRect(ctx, padX, spotlightY, contentWidth, spotlightH, 22);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.restore();

    // Clipped right-side decorative halftone + 3 diagonal EP stripes
    ctx.save();
    drawRoundedRect(ctx, padX, spotlightY, contentWidth, spotlightH, 22);
    ctx.clip();

    drawHalftoneDots(
      ctx,
      padX + contentWidth - 260,
      spotlightY + 10,
      12,
      7,
      14,
      3.5,
      palette.isLight ? 'rgba(134, 82, 240, 0.16)' : 'rgba(32, 216, 207, 0.20)',
      'right-to-left',
    );

    const drawSlantStripe = (offsetX: number, w: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(padX + contentWidth - offsetX, spotlightY);
      ctx.lineTo(padX + contentWidth - offsetX + w, spotlightY);
      ctx.lineTo(padX + contentWidth - offsetX + w - 96, spotlightY + spotlightH);
      ctx.lineTo(padX + contentWidth - offsetX - 96, spotlightY + spotlightH);
      ctx.closePath();
      ctx.fill();
    };
    drawSlantStripe(26, 22, 'rgba(134, 82, 240, 0.55)');
    drawSlantStripe(-4, 24, 'rgba(32, 216, 207, 0.72)');
    drawSlantStripe(-34, 30, 'rgba(0, 184, 120, 0.85)');
    ctx.restore();

    // Gradient Border
    drawRoundedRect(ctx, padX, spotlightY, contentWidth, spotlightH, 22);
    ctx.strokeStyle = createEpGradient(ctx, padX, spotlightY, padX + contentWidth, spotlightY + spotlightH);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Left Soft-Purple Trophy Box
    const boxSize = 72;
    const boxX = padX + 26;
    const boxY = spotlightY + (spotlightH - boxSize) / 2;
    const boxGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxSize, boxY + boxSize);
    boxGrad.addColorStop(0, palette.isLight ? '#F2EBFF' : 'rgba(134, 82, 240, 0.26)');
    boxGrad.addColorStop(1, palette.isLight ? '#DDD0FF' : 'rgba(134, 82, 240, 0.14)');
    drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 16);
    ctx.fillStyle = boxGrad;
    ctx.fill();
    drawTrophyIcon(ctx, boxX + boxSize / 2, boxY + boxSize / 2, 42, EP_PURPLE);

    renderContent(boxX + boxSize + 24, contentWidth - boxSize - 175);
  };

  // 5. Main Table / Content Card Container Helper
  const drawMainTableCard = (
    renderHeader: (midHeadY: number) => void,
    renderBody: (bodyTopY: number, bodyH: number) => void,
  ) => {
    ctx.save();
    ctx.shadowColor = 'rgba(18, 22, 31, 0.07)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    drawRoundedRect(ctx, padX, tableY, contentWidth, tableH, 24);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.restore();

    const headH = 58;
    ctx.save();
    drawRoundedRect(ctx, padX, tableY, contentWidth, tableH, 24);
    ctx.clip();

    // Full EP Purple -> Cyan -> Green Header Band
    ctx.fillStyle = createEpGradient(ctx, padX, tableY, padX + contentWidth, tableY);
    ctx.fillRect(padX, tableY, contentWidth, headH);

    renderHeader(tableY + headH / 2);
    renderBody(tableY + headH, tableH - headH);
    ctx.restore();

    // Gradient card border
    drawRoundedRect(ctx, padX, tableY, contentWidth, tableH, 24);
    ctx.strokeStyle = createEpGradient(ctx, padX, tableY, padX + contentWidth, tableY + tableH);
    ctx.lineWidth = 2;
    ctx.stroke();
  };

  // =========================================================================
  // RENDER SPECIFIC POSTER KIND
  // =========================================================================
  if (input.kind === 'pubgm_standings' || input.kind === 'ff_standings') {
    const standings = input.standings ?? [];
    const leader = standings[0];

    drawSpotlightCard((innerX, innerMaxW) => {
      if (!leader) {
        ctx.fillStyle = palette.textPrimary;
        ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(meta.emptySpotMsg, innerX, spotlightY + spotlightH / 2);
        return;
      }

      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillStyle = EP_GREEN;
      ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('#1 PEMIMPIN KLASEMEN SEMENTARA', innerX, spotlightY + 23);

      ctx.fillStyle = palette.textPrimary;
      ctx.font = '900 30px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, leader.teamName, innerMaxW - 210), innerX, spotlightY + 46);

      ctx.fillStyle = palette.textMuted;
      ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        `${leader.winsCount} ${gameMeta.winLabel} · ${leader.placementPoints} Place · ${leader.killPoints} Kill`,
        innerX,
        spotlightY + 82,
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = EP_PURPLE;
      ctx.font = '900 34px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${leader.totalPoints} PTS`, padX + contentWidth - 138, spotlightY + 38);
      ctx.textAlign = 'left';
    });

    drawMainTableCard(
      (midHeadY) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText('RANK', padX + 26, midHeadY);
        ctx.fillText('TIM', padX + 122, midHeadY);
        ctx.textAlign = 'right';
        ctx.fillText('MATCH', width - padX - 420, midHeadY);
        ctx.fillText(gameMeta.winLabel.toUpperCase(), width - padX - 315, midHeadY);
        ctx.fillText('PLACE', width - padX - 215, midHeadY);
        ctx.fillText('KILL', width - padX - 125, midHeadY);
        ctx.fillText('TOTAL', width - padX - 28, midHeadY);
        ctx.textAlign = 'left';
      },
      (bodyTopY, bodyH) => {
        const maxRows = input.aspect === 'square' ? 8 : 12;
        const rows = standings.slice(0, maxRows);
        if (rows.length === 0) return;

        const rowH = Math.min(62, Math.floor((bodyH - 12) / rows.length));
        rows.forEach((row, index) => {
          const ry = bodyTopY + 6 + index * rowH;
          const midY = ry + rowH / 2;

          if (index % 2 === 1) {
            ctx.fillStyle = palette.cardAltBg;
            ctx.fillRect(padX + 2, ry, contentWidth - 4, rowH);
          }

          ctx.strokeStyle = palette.rowBorder;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(padX + 20, ry + rowH);
          ctx.lineTo(padX + contentWidth - 20, ry + rowH);
          ctx.stroke();

          const displayRank = row.rank > 0 ? row.rank : index + 1;
          const pillBg =
            displayRank === 1
              ? EP_PURPLE
              : displayRank <= 3
                ? EP_GREEN
                : palette.cardAltBg;
          const pillText = displayRank <= 3 ? '#FFFFFF' : palette.textMuted;

          drawRoundedRect(ctx, padX + 26, midY - 15, 46, 30, 10);
          ctx.fillStyle = pillBg;
          ctx.fill();
          ctx.fillStyle = pillText;
          ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`#${displayRank}`, padX + 49, midY);

          ctx.textAlign = 'left';
          ctx.fillStyle = palette.textPrimary;
          ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(truncateText(ctx, row.teamName, 360), padX + 122, midY);

          ctx.textAlign = 'right';
          ctx.fillStyle = palette.textMuted;
          ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(String(row.matchesPlayed), width - padX - 420, midY);
          ctx.fillText(String(row.winsCount), width - padX - 315, midY);
          ctx.fillText(String(row.placementPoints), width - padX - 215, midY);
          ctx.fillText(String(row.killPoints), width - padX - 125, midY);

          ctx.fillStyle = displayRank === 1 ? EP_PURPLE : palette.textPrimary;
          ctx.font = '900 21px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(String(row.totalPoints), width - padX - 28, midY);
          ctx.textAlign = 'left';
        });
      },
    );
  } else if (input.kind === 'pubgm_mvp' || input.kind === 'ff_mvp') {
    const sortedPlayers = rankMvpPlayers(input.players ?? [], input.standings ?? []);
    const mvp = sortedPlayers[0];

    drawSpotlightCard((innerX, innerMaxW) => {
      if (!mvp) {
        ctx.fillStyle = palette.textPrimary;
        ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.emptySpotMsg, innerX, spotlightY + spotlightH / 2);
        return;
      }

      ctx.textBaseline = 'top';
      ctx.fillStyle = EP_GREEN;
      ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('#1 TOP MVP LEADER', innerX, spotlightY + 23);

      ctx.fillStyle = palette.textPrimary;
      ctx.font = '900 30px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, mvp.nickname, innerMaxW - 210), innerX, spotlightY + 46);

      ctx.fillStyle = palette.textMuted;
      ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        truncateText(ctx, `${mvp.teamName} · ${mvp.roleInTeam} · Avg ${mvp.avgKills}/m`, innerMaxW - 180),
        innerX,
        spotlightY + 82,
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = EP_PURPLE;
      ctx.font = '900 34px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${mvp.totalKills} KILLS`, padX + contentWidth - 138, spotlightY + 38);
      ctx.textAlign = 'left';
    });

    drawMainTableCard(
      (midHeadY) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText('RANK', padX + 26, midHeadY);
        ctx.fillText('PEMAIN', padX + 122, midHeadY);
        ctx.fillText('TIM', padX + 410, midHeadY);
        ctx.textAlign = 'right';
        ctx.fillText('MATCH', width - padX - 235, midHeadY);
        ctx.fillText('AVG', width - padX - 135, midHeadY);
        ctx.fillText('KILLS', width - padX - 28, midHeadY);
        ctx.textAlign = 'left';
      },
      (bodyTopY, bodyH) => {
        const maxRows = input.aspect === 'square' ? 8 : 12;
        const rows = sortedPlayers.slice(0, maxRows);
        if (rows.length === 0) return;

        const rowH = Math.min(62, Math.floor((bodyH - 12) / rows.length));
        rows.forEach((p, index) => {
          const ry = bodyTopY + 6 + index * rowH;
          const midY = ry + rowH / 2;

          if (index % 2 === 1) {
            ctx.fillStyle = palette.cardAltBg;
            ctx.fillRect(padX + 2, ry, contentWidth - 4, rowH);
          }

          const pillBg =
            p.mvpRank === 1
              ? EP_PURPLE
              : p.mvpRank <= 3
                ? EP_GREEN
                : palette.cardAltBg;
          const pillText = p.mvpRank <= 3 ? '#FFFFFF' : palette.textMuted;

          drawRoundedRect(ctx, padX + 26, midY - 15, 46, 30, 10);
          ctx.fillStyle = pillBg;
          ctx.fill();
          ctx.fillStyle = pillText;
          ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`#${p.mvpRank}`, padX + 49, midY);

          ctx.textAlign = 'left';
          ctx.fillStyle = palette.textPrimary;
          ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(truncateText(ctx, p.nickname, 265), padX + 122, midY);

          ctx.fillStyle = palette.textMuted;
          ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(truncateText(ctx, p.teamName, 210), padX + 410, midY);

          ctx.textAlign = 'right';
          ctx.fillText(String(p.matchesPlayed), width - padX - 235, midY);
          ctx.fillText(String(p.avgKills), width - padX - 135, midY);

          ctx.fillStyle = p.mvpRank === 1 ? EP_PURPLE : palette.textPrimary;
          ctx.font = '900 21px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(String(p.totalKills), width - padX - 28, midY);
          ctx.textAlign = 'left';
        });
      },
    );
  } else if (input.kind === 'ml_mvp') {
    const mlMvps = rankMlMvpPlayers(
      input.players ?? [],
      input.mlMatches ?? [],
      input.teams ?? [],
    );
    const topMlMvp = mlMvps[0];

    drawSpotlightCard((innerX, innerMaxW) => {
      if (!topMlMvp) {
        ctx.fillStyle = palette.textPrimary;
        ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.emptySpotMsg, innerX, spotlightY + spotlightH / 2);
        return;
      }

      ctx.textBaseline = 'top';
      ctx.fillStyle = EP_GREEN;
      ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('#1 TOP MVP MOBILE LEGENDS', innerX, spotlightY + 23);

      ctx.fillStyle = palette.textPrimary;
      ctx.font = '900 30px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, topMlMvp.nickname, innerMaxW - 210), innerX, spotlightY + 46);

      ctx.fillStyle = palette.textMuted;
      ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        truncateText(
          ctx,
          `${topMlMvp.teamName} · ${topMlMvp.roleInTeam}${
            topMlMvp.lastMvpMatchLabel ? ` · ${topMlMvp.lastMvpMatchLabel}` : ''
          }`,
          innerMaxW - 180,
        ),
        innerX,
        spotlightY + 82,
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = EP_PURPLE;
      ctx.font = '900 34px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${topMlMvp.mvpCount} MVP`, padX + contentWidth - 138, spotlightY + 38);
      ctx.textAlign = 'left';
    });

    drawMainTableCard(
      (midHeadY) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText('RANK', padX + 26, midHeadY);
        ctx.fillText('PEMAIN', padX + 122, midHeadY);
        ctx.fillText('TIM', padX + 380, midHeadY);
        ctx.fillText('ROLE', padX + 610, midHeadY);
        ctx.textAlign = 'right';
        ctx.fillText('MVP', width - padX - 155, midHeadY);
        ctx.fillText('SOROTAN', width - padX - 28, midHeadY);
        ctx.textAlign = 'left';
      },
      (bodyTopY, bodyH) => {
        const maxRows = input.aspect === 'square' ? 8 : 12;
        const rows = mlMvps.slice(0, maxRows);
        if (rows.length === 0) return;

        const rowH = Math.min(62, Math.floor((bodyH - 12) / rows.length));
        rows.forEach((p, index) => {
          const ry = bodyTopY + 6 + index * rowH;
          const midY = ry + rowH / 2;

          if (index % 2 === 1) {
            ctx.fillStyle = palette.cardAltBg;
            ctx.fillRect(padX + 2, ry, contentWidth - 4, rowH);
          }

          const hasWin = p.mvpCount > 0;
          const pillBg =
            p.mvpRank === 1 && hasWin
              ? EP_PURPLE
              : p.mvpRank <= 3 && hasWin
                ? EP_GREEN
                : palette.cardAltBg;
          const pillText = p.mvpRank <= 3 && hasWin ? '#FFFFFF' : palette.textMuted;

          drawRoundedRect(ctx, padX + 26, midY - 15, 46, 30, 10);
          ctx.fillStyle = pillBg;
          ctx.fill();
          ctx.fillStyle = pillText;
          ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`#${p.mvpRank}`, padX + 49, midY);

          ctx.textAlign = 'left';
          ctx.fillStyle = palette.textPrimary;
          ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(truncateText(ctx, p.nickname, 235), padX + 122, midY);

          ctx.fillStyle = palette.textMuted;
          ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(truncateText(ctx, p.teamName, 210), padX + 380, midY);
          ctx.fillText(truncateText(ctx, p.roleInTeam, 125), padX + 610, midY);

          ctx.textAlign = 'right';
          ctx.fillStyle = hasWin ? EP_PURPLE : palette.textMuted;
          ctx.font = '900 20px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(`${p.mvpCount}`, width - padX - 155, midY);

          ctx.fillStyle = p.lastMvpMatchLabel ? EP_GREEN : palette.textMuted;
          ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(
            truncateText(ctx, p.lastMvpMatchLabel ?? '—', 110),
            width - padX - 28,
            midY,
          );
          ctx.textAlign = 'left';
        });
      },
    );
  } else if (input.kind === 'ml_bracket') {
    const matches = input.mlMatches ?? [];
    const finalWinner = matches.find((m) => m.stage === 'FINAL' && m.winnerName);

    drawSpotlightCard((innerX, innerMaxW) => {
      if (finalWinner?.winnerName) {
        ctx.textBaseline = 'top';
        ctx.fillStyle = EP_GREEN;
        ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText('JUARA TURNAMEN MOBILE LEGENDS', innerX, spotlightY + 23);
        ctx.fillStyle = palette.textPrimary;
        ctx.font = '900 30px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(truncateText(ctx, finalWinner.winnerName, innerMaxW), innerX, spotlightY + 48);
      } else {
        ctx.fillStyle = palette.textPrimary;
        ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          matches.length > 0
            ? `${matches.length} Pertandingan Knockout Bracket Mobile Legends`
            : meta.emptySpotMsg,
          innerX,
          spotlightY + spotlightH / 2,
        );
      }
    });

    drawMainTableCard(
      (midHeadY) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText('BABAK', padX + 26, midHeadY);
        ctx.fillText('PERTANDINGAN', padX + 210, midHeadY);
        ctx.textAlign = 'right';
        ctx.fillText('SKOR', width - padX - 205, midHeadY);
        ctx.fillText('LOLOS / STATUS', width - padX - 28, midHeadY);
        ctx.textAlign = 'left';
      },
      (bodyTopY, bodyH) => {
        const maxRows = input.aspect === 'square' ? 7 : 10;
        const shown = matches.slice(0, maxRows);
        if (shown.length === 0) return;

        const rowH = Math.min(72, Math.floor((bodyH - 12) / shown.length));
        shown.forEach((m, idx) => {
          const ry = bodyTopY + 6 + idx * rowH;
          const midY = ry + rowH / 2;
          if (idx % 2 === 1) {
            ctx.fillStyle = palette.cardAltBg;
            ctx.fillRect(padX + 2, ry, contentWidth - 4, rowH);
          }

          ctx.textBaseline = 'middle';
          ctx.fillStyle = EP_PURPLE;
          ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(truncateText(ctx, `${m.stage}`, 165), padX + 26, midY - 9);
          ctx.fillStyle = palette.textMuted;
          ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(truncateText(ctx, `${m.matchLabel} · BO${m.bestOf}`, 165), padX + 26, midY + 11);

          ctx.fillStyle = palette.textPrimary;
          ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(
            truncateText(ctx, `${m.teamAName}  vs  ${m.teamBName}`, 360),
            padX + 210,
            midY,
          );

          ctx.textAlign = 'right';
          ctx.fillStyle = palette.textPrimary;
          ctx.font = '900 22px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(`${m.scoreA} - ${m.scoreB}`, width - padX - 205, midY);

          ctx.fillStyle = m.winnerName ? EP_GREEN : palette.textMuted;
          ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(
            truncateText(
              ctx,
              m.winnerName
                ? m.winnerName
                : m.status === 'LIVE'
                  ? 'LIVE'
                  : 'Menunggu',
              160,
            ),
            width - padX - 28,
            midY,
          );
          ctx.textAlign = 'left';
        });
      },
    );
  } else {
    // ml_result
    const match =
      input.selectedMlMatch ??
      (input.mlMatches ?? []).find((m) => Boolean(m.winnerName)) ??
      (input.mlMatches ?? [])[0] ??
      null;

    drawSpotlightCard((innerX, innerMaxW) => {
      if (!match) {
        ctx.fillStyle = palette.textPrimary;
        ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.emptySpotMsg, innerX, spotlightY + spotlightH / 2);
        return;
      }

      ctx.textBaseline = 'top';
      ctx.fillStyle = EP_GREEN;
      ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${match.stage} · ${match.matchLabel} · BO${match.bestOf}`, innerX, spotlightY + 23);

      ctx.fillStyle = palette.textPrimary;
      ctx.font = '900 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        truncateText(
          ctx,
          match.winnerName
            ? `Pemenang: ${match.winnerName}`
            : `${match.teamAName} vs ${match.teamBName}`,
          innerMaxW,
        ),
        innerX,
        spotlightY + 48,
      );

      if (match.mvpPlayerName) {
        ctx.fillStyle = EP_PURPLE;
        ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`Match MVP: ${match.mvpPlayerName}`, innerX, spotlightY + 82);
      }
    });

    drawMainTableCard(
      (midHeadY) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText('HASIL PERTANDINGAN', padX + 26, midHeadY);
        ctx.textAlign = 'right';
        ctx.fillText(
          match
            ? match.status === 'DONE'
              ? 'FINAL SCORE'
              : match.status === 'LIVE'
                ? 'LIVE'
                : 'TERJADWAL'
            : 'MENUNGGU',
          width - padX - 28,
          midHeadY,
        );
        ctx.textAlign = 'left';
      },
      (bodyTopY, bodyH) => {
        if (!match) return;
        const midY = bodyTopY + bodyH * 0.44;
        const colA = padX + contentWidth * 0.23;
        const colB = padX + contentWidth * 0.77;

        drawInitialEmblem(
          ctx,
          match.teamAName,
          colA - 62,
          midY - 115,
          124,
          30,
          match.winnerName === match.teamAName ? EP_PURPLE : palette.cardAltBg,
          match.winnerName === match.teamAName ? '#FFFFFF' : palette.textPrimary,
        );
        drawInitialEmblem(
          ctx,
          match.teamBName,
          colB - 62,
          midY - 115,
          124,
          30,
          match.winnerName === match.teamBName ? EP_PURPLE : palette.cardAltBg,
          match.winnerName === match.teamBName ? '#FFFFFF' : palette.textPrimary,
        );

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = palette.textPrimary;
        ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(truncateText(ctx, match.teamAName, 290), colA, midY + 42);
        ctx.fillText(truncateText(ctx, match.teamBName, 290), colB, midY + 42);

        ctx.fillStyle = EP_PURPLE;
        ctx.font = '900 80px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(`${match.scoreA}  :  ${match.scoreB}`, width / 2, midY - 36);

        if (match.winnerName || match.mvpPlayerName) {
          const boxY = bodyTopY + bodyH - 125;
          drawRoundedRect(ctx, padX + 44, boxY, contentWidth - 88, 86, 18);
          ctx.fillStyle = palette.cardAltBg;
          ctx.fill();
          ctx.fillStyle = EP_GREEN;
          ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(
            match.stage === 'FINAL' ? 'JUARA TURNAMEN' : 'LOLOS KE BABAK BERIKUTNYA',
            width / 2,
            boxY + 26,
          );
          ctx.fillStyle = palette.textPrimary;
          ctx.font = '900 26px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillText(
            truncateText(ctx, match.winnerName || match.mvpPlayerName || '', contentWidth - 130),
            width / 2,
            boxY + 58,
          );
        }
        ctx.textAlign = 'left';
      },
    );
  }

  // 6. Floating "LIVE REAL-TIME CLASSMENT" Pill Tab above Footer Right
  const livePillW = 304;
  const livePillH = 42;
  const livePillX = width - padX + 6 - livePillW;
  const livePillY = footerY - livePillH + 10;

  ctx.save();
  ctx.shadowColor = 'rgba(18, 22, 31, 0.08)';
  ctx.shadowBlur = 12;
  drawRoundedRect(ctx, livePillX, livePillY, livePillW, livePillH, 20);
  ctx.fillStyle = palette.pillBg;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, livePillX, livePillY, livePillW, livePillH, 20);
  ctx.strokeStyle = createCyanGreenGradient(ctx, livePillX, livePillY, livePillX + livePillW, livePillY);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = EP_GREEN;
  ctx.beginPath();
  ctx.arc(livePillX + 28, livePillY + livePillH / 2 - 2, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = EP_LIME;
  ctx.beginPath();
  ctx.arc(livePillX + 28, livePillY + livePillH / 2 - 2, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.textPrimary;
  ctx.font = 'italic 800 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('LIVE REAL-TIME CLASSMENT', livePillX + 46, livePillY + livePillH / 2 - 1);

  // 7. Bottom Rounded EP Gradient Footer Capsule
  const footW = width - footerMarginX * 2;
  ctx.save();
  ctx.shadowColor = 'rgba(59, 40, 204, 0.25)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(ctx, footerMarginX, footerY, footW, footerHeight, 24);
  const footGrad = ctx.createLinearGradient(footerMarginX, footerY, footerMarginX + footW, footerY);
  footGrad.addColorStop(0, '#7C3AED');
  footGrad.addColorStop(0.35, '#2E23B8');
  footGrad.addColorStop(0.7, '#0F766E');
  footGrad.addColorStop(1, '#00B878');
  ctx.fillStyle = footGrad;
  ctx.fill();
  ctx.restore();

  // Left Web Brand Logo (exact match with web header/footer) + Site Name + Website URL + Update Date
  const footerLogoSize = 52;
  const footerLogoY = footerY + (footerHeight - footerLogoSize) / 2;
  if (brandImg) {
    drawRoundedRect(ctx, footerMarginX + 18, footerLogoY, footerLogoSize, footerLogoSize, 14);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    drawCircularOrRoundedImage(
      ctx,
      brandImg,
      footerMarginX + 18,
      footerLogoY,
      footerLogoSize,
      footerLogoSize,
      14,
    );
    drawRoundedRect(ctx, footerMarginX + 18, footerLogoY, footerLogoSize, footerLogoSize, 14);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    drawFuturisticEpMonogram(ctx, footerMarginX + 18, footerY + 20, 0.72, true);
  }

  const divLeftX = footerMarginX + (brandImg ? 86 : 112);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(divLeftX, footerY + 16, 1.5, footerHeight - 32);

  const webHost = getPosterWebsiteHost();
  const dateStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, siteName, 224), divLeftX + 14, footerY + 13);

  drawGlobeIcon(ctx, divLeftX + 20, footerY + 43, 5.5, '#A7F3D0');
  ctx.fillStyle = '#ECFDF5';
  ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, webHost, 206), divLeftX + 30, footerY + 37);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = '500 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Update Resmi ${dateStr}`, divLeftX + 14, footerY + 58);

  // Right Social Badges (WhatsApp, YouTube, TikTok, Facebook from siteSettings)
  const socialItems: Array<{ platform: 'wa' | 'yt' | 'tt' | 'fb'; label: string }> = [
    {
      platform: 'wa',
      label: extractSocialHandle(input.siteSettings?.whatsappUrl, 'Esport Peninjauan'),
    },
    {
      platform: 'yt',
      label: extractSocialHandle(input.siteSettings?.youtubeUrl, 'Esportpeninjauan'),
    },
    {
      platform: 'tt',
      label: extractSocialHandle(input.siteSettings?.tiktokUrl, 'Esport.peninjauan'),
    },
    {
      platform: 'fb',
      label: extractSocialHandle(input.siteSettings?.facebookUrl, 'E-Sport Peninjauan'),
    },
  ];

  const socialAreaStartX = divLeftX + 242;
  const socialAreaEndX = footerMarginX + footW - 18;
  const slotWidth = Math.floor((socialAreaEndX - socialAreaStartX) / socialItems.length);
  const footMidY = footerY + footerHeight / 2;

  socialItems.forEach((item, idx) => {
    const slotX = socialAreaStartX + idx * slotWidth;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(slotX, footerY + 23, 1.2, footerHeight - 46);

    drawSocialBadge(ctx, item.platform, slotX + 24, footMidY, 13.5);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(
      truncateText(ctx, item.label, slotWidth - 46),
      slotX + 43,
      footMidY + 1,
    );
  });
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

  if (input.kind === 'ml_mvp') {
    const top3 = rankMlMvpPlayers(
      input.players ?? [],
      input.mlMatches ?? [],
      input.teams ?? [],
    ).slice(0, 3);
    const lines = top3.map(
      (p) => `#${p.mvpRank} ${p.nickname} (${p.teamName}) — ${p.mvpCount} Match MVP`,
    );
    return [
      `⭐ TOP MVP MOBILE LEGENDS`,
      `📌 ${seasonText}`,
      '',
      ...(lines.length > 0 ? lines : ['Menunggu catatan Match MVP Bracket.']),
      '',
      '#EsportPeninjauan #MLBB #MVPMobileLegends',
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

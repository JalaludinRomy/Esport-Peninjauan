const BUILTIN_STOCK_PHOTO_PREFIXES = [
  '/src/assets/images/player_portrait_',
  '/src/assets/images/crest_team_',
  '/src/assets/images/hero_',
  '/src/assets/images/og_share_banner_',
];

export function isBuiltInStockPhoto(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return BUILTIN_STOCK_PHOTO_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

export function sanitizeRealMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (
    !trimmed ||
    trimmed.startsWith('svg:') ||
    isBuiltInStockPhoto(trimmed) ||
    /[\u0000-\u001f\u007f]/.test(trimmed) ||
    /^(javascript|data|vbscript|file):/i.test(trimmed)
  ) {
    return null;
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
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== 'https:' &&
      parsed.protocol !== 'http:' &&
      parsed.protocol !== 'blob:'
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Generates clean 2-letter initials from a full name or nickname.
 * Examples:
 * - "Anis Berdi" -> "AB"
 * - "anis berdi pratama" -> "AB"
 * - "Jalaludin Romy" -> "JR"
 * - "Vortex" -> "VO"
 */
export function getInitials(rawName: string, fallback = ''): string {
  const cleaned = rawName
    .trim()
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }
  return words[0].slice(0, 2).toUpperCase();
}

import { useEffect, useState } from 'react';
import type { GameSlug, Season, SiteSettings } from '../../types/database.ts';
import { GAME_META } from '../../lib/assets.ts';
import {
  getGoogleDriveLegacyThumbnailUrl,
  isGoogleDriveFileId,
} from '../../lib/googleDrive.ts';
import { sanitizeRealMediaUrl } from '../../lib/initials.ts';
import { fetchCachedImageUrl } from '../../lib/storage.ts';
import { GameLogo } from './GameLogo.tsx';

export function getGameBannerSource(
  settings: SiteSettings | null | undefined,
  game: GameSlug,
): { url: string | null; fileId: string | null } {
  if (!settings) return { url: null, fileId: null };
  if (game === 'pubgm') {
    return {
      url: settings.pubgmBannerUrl ?? null,
      fileId: settings.pubgmBannerFileId ?? null,
    };
  }
  if (game === 'ml') {
    return {
      url: settings.mlBannerUrl ?? null,
      fileId: settings.mlBannerFileId ?? null,
    };
  }
  return {
    url: settings.ffBannerUrl ?? null,
    fileId: settings.ffBannerFileId ?? null,
  };
}

export function useResolvedBannerMedia(url?: string | null, fileId?: string | null) {
  const realUrl = sanitizeRealMediaUrl(url);
  const [resolved, setResolved] = useState<string | null>(realUrl);

  useEffect(() => {
    if (realUrl) {
      setResolved(realUrl);
      return;
    }
    if (!fileId) {
      setResolved(null);
      return;
    }
    let active = true;
    fetchCachedImageUrl(fileId)
      .then((objectUrl) => {
        if (active) setResolved(objectUrl);
      })
      .catch(() => {
        if (active) setResolved(null);
      });
    return () => {
      active = false;
    };
  }, [realUrl, fileId]);

  return resolved;
}

interface FeaturedGameBannerArtworkProps {
  game: GameSlug;
  season: Season | null | undefined;
  settings: SiteSettings | null | undefined;
  minHeightClass?: string;
}

export function FeaturedGameBannerArtwork({
  game,
  season,
  settings,
  minHeightClass = 'min-h-[196px]',
}: FeaturedGameBannerArtworkProps) {
  const gameMeta = GAME_META[game];
  const { url, fileId } = getGameBannerSource(settings, game);
  const resolvedUrl = useResolvedBannerMedia(url, fileId);
  const [fallbackStep, setFallbackStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    setFallbackStep(0);
  }, [resolvedUrl, url, fileId, game]);

  const effectiveSrc =
    fallbackStep === 0
      ? resolvedUrl
      : fallbackStep === 1 && fileId && isGoogleDriveFileId(fileId)
        ? getGoogleDriveLegacyThumbnailUrl(fileId)
        : null;

  const hasCustomImage = Boolean(effectiveSrc && fallbackStep < 2);

  return (
    <div
      className={`md:col-span-5 ep-hero-gradient rounded-2xl p-5 text-white relative overflow-hidden ${minHeightClass} aspect-[16/10] md:aspect-auto flex flex-col justify-between`}
    >
      {hasCustomImage ? (
        <>
          <img
            src={effectiveSrc!}
            alt={`Banner ${gameMeta.name}`}
            referrerPolicy="no-referrer"
            onError={() =>
              setFallbackStep((prev) =>
                prev === 0 && fileId && isGoogleDriveFileId(fileId) ? 1 : 2,
              )
            }
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1020]/85 via-[#0B1020]/25 to-[#0B1020]/45"
          />
        </>
      ) : (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-8 w-36 h-36 rounded-full bg-[#8652F0]/35 blur-xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-8 -bottom-10 w-36 h-36 rounded-full bg-[#20D8CF]/25 blur-xl"
          />
        </>
      )}

      <div className="flex items-center justify-between gap-2 relative z-10">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 text-[10px] font-bold tracking-wide uppercase backdrop-blur-xs border border-white/15">
          <GameLogo game={game} size="xs" className="rounded" />
          <span>{gameMeta.shortName}</span>
        </span>
        <span className="px-2.5 py-1 rounded-full bg-[#0B1020]/55 text-[#50F020] text-[10px] font-extrabold backdrop-blur-xs border border-[#50F020]/30">
          {season ? `SEASON ${season.seasonNumber}` : 'EP ARENA'}
        </span>
      </div>

      {!hasCustomImage && (
        <div className="flex items-center justify-center py-3 relative z-10">
          <div className="p-3 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-xs shadow-inner">
            <GameLogo game={game} size="xl" />
          </div>
        </div>
      )}

      <div className="space-y-0.5 relative z-10 text-center">
        <p className="text-base font-display font-extrabold leading-tight drop-shadow-sm">
          {gameMeta.name}
        </p>
        <p className="text-[11px] text-white/90 truncate drop-shadow-sm">
          {season ? season.name : 'Esport Peninjauan Arena'}
        </p>
      </div>
    </div>
  );
}

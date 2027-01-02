import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, Loader2, RotateCcw } from 'lucide-react';
import type { GameSlug, Season, SiteSettings } from '../../types/database.ts';
import { apiPatch } from '../../lib/api.ts';
import { GAME_META } from '../../lib/assets.ts';
import {
  getGoogleDriveLegacyThumbnailUrl,
  isGoogleDriveFileId,
} from '../../lib/googleDrive.ts';
import { sanitizeRealMediaUrl } from '../../lib/initials.ts';
import {
  fetchCachedImageUrl,
  uploadTournamentDocument,
  validateDocumentFile,
} from '../../lib/storage.ts';
import { useToast } from '../../lib/toast.tsx';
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

function buildSettingsPatchPayload(
  settings: SiteSettings | null | undefined,
  game: GameSlug,
  nextBanner: { fileId: string | null; url: string | null },
) {
  return {
    siteName: settings?.siteName ?? 'Esport Peninjauan',
    webLogoUrl: settings?.webLogoFileId ? null : settings?.webLogoUrl ?? null,
    webLogoFileId: settings?.webLogoFileId ?? null,
    faviconUrl: settings?.faviconFileId ? null : settings?.faviconUrl ?? null,
    faviconFileId: settings?.faviconFileId ?? null,
    pubgmBannerUrl:
      game === 'pubgm'
        ? nextBanner.url
        : settings?.pubgmBannerFileId
          ? null
          : settings?.pubgmBannerUrl ?? null,
    pubgmBannerFileId:
      game === 'pubgm' ? nextBanner.fileId : settings?.pubgmBannerFileId ?? null,
    mlBannerUrl:
      game === 'ml'
        ? nextBanner.url
        : settings?.mlBannerFileId
          ? null
          : settings?.mlBannerUrl ?? null,
    mlBannerFileId:
      game === 'ml' ? nextBanner.fileId : settings?.mlBannerFileId ?? null,
    ffBannerUrl:
      game === 'ff'
        ? nextBanner.url
        : settings?.ffBannerFileId
          ? null
          : settings?.ffBannerUrl ?? null,
    ffBannerFileId:
      game === 'ff' ? nextBanner.fileId : settings?.ffBannerFileId ?? null,
    whatsappUrl: settings?.whatsappUrl ?? null,
    youtubeUrl: settings?.youtubeUrl ?? null,
    tiktokUrl: settings?.tiktokUrl ?? null,
    facebookUrl: settings?.facebookUrl ?? null,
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
  canEdit?: boolean;
}

export function FeaturedGameBannerArtwork({
  game,
  season,
  settings,
  minHeightClass = 'min-h-[196px]',
  canEdit = false,
}: FeaturedGameBannerArtworkProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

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

  const handleBannerFileChange = async (file: File | undefined) => {
    if (!file) return;
    const validation = validateDocumentFile(file, true, true);
    if (!validation.valid) {
      toast.error(
        'Foto banner ditolak',
        validation.error ?? 'Format harus JPG/PNG/WebP maksimal 1 MB.',
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadTournamentDocument({
        file,
        category: 'brand_logo',
        folderType: 'web_logo',
        game,
        seasonId: season?.id ?? 'global',
        imageOnly: true,
        allowPng: true,
      });

      const saved = await apiPatch<SiteSettings>(
        '/api/admin/settings',
        buildSettingsPatchPayload(settings, game, {
          fileId: uploaded.fileId,
          url: null,
        }),
      );
      queryClient.setQueryData(['site_settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['site_settings'] });
      toast.success(
        `Foto Banner ${gameMeta.shortName} Diperbarui`,
        'Perubahan langsung tampil di portal publik dan dasbor.',
      );
    } catch (err) {
      toast.error(
        'Gagal Mengubah Foto Banner',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan banner.',
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetBanner = async () => {
    setUploading(true);
    try {
      const saved = await apiPatch<SiteSettings>(
        '/api/admin/settings',
        buildSettingsPatchPayload(settings, game, {
          fileId: null,
          url: null,
        }),
      );
      queryClient.setQueryData(['site_settings'], saved);
      void queryClient.invalidateQueries({ queryKey: ['site_settings'] });
      toast.info(
        `Banner ${gameMeta.shortName} Direset`,
        'Foto banner dikembalikan ke tampilan default.',
      );
    } catch (err) {
      toast.error(
        'Gagal Mereset Banner',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mereset banner.',
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className={`md:col-span-5 ep-hero-gradient rounded-2xl p-5 text-white relative overflow-hidden ${minHeightClass} aspect-[16/10] md:aspect-auto flex flex-col justify-between group`}
    >
      {hasCustomImage ? (
        <>
          <img
            src={effectiveSrc!}
            alt={`Banner ${gameMeta.name}`}
            referrerPolicy={effectiveSrc!.startsWith('blob:') ? undefined : 'no-referrer'}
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

      {/* Super Admin Quick Photo Upload / Reset Controls */}
      {canEdit && (
        <div className="absolute right-2.5 bottom-2.5 z-20 flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void handleBannerFileChange(e.target.files?.[0])}
          />
          {(fileId || url) && (
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleResetBanner()}
              title="Kembalikan banner default"
              aria-label={`Reset banner ${gameMeta.name}`}
              className="w-7 h-7 rounded-full bg-black/60 hover:bg-rose-600/90 border border-white/25 text-white flex items-center justify-center backdrop-blur-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            title={`Ubah foto banner ${gameMeta.name} (JPG/PNG/WebP maks. 1 MB)`}
            className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full bg-black/65 hover:bg-[#7B44EB] border border-white/30 text-white text-[10px] font-bold backdrop-blur-xs shadow-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Camera className="w-3 h-3" />
            )}
            <span>{uploading ? 'Mengunggah...' : 'Ubah Foto'}</span>
          </button>
        </div>
      )}
    </div>
  );
}


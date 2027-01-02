import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import {
  extractGoogleDriveId,
  getGoogleDriveLegacyThumbnailUrl,
  isGoogleDriveFileId,
} from '../../lib/googleDrive.ts';
import { getInitials, sanitizeRealMediaUrl } from '../../lib/initials.ts';
import { fetchCachedImageUrl, invalidateCachedImageUrl } from '../../lib/storage.ts';

interface TeamAvatarProps {
  name: string;
  shortTag?: string;
  crestUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 rounded-xl text-[11px]',
  md: 'w-10 h-10 rounded-2xl text-xs',
  lg: 'w-12 h-12 rounded-2xl text-sm',
};

function isStoredLogoId(val?: string | null): boolean {
  if (!val) return false;
  return isGoogleDriveFileId(val) || val.startsWith('doc_');
}

export function TeamAvatar({
  name,
  shortTag,
  crestUrl,
  size = 'md',
}: TeamAvatarProps) {
  const realUrl = sanitizeRealMediaUrl(crestUrl);
  const storedId = !realUrl && isStoredLogoId(crestUrl) ? crestUrl ?? null : null;
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(realUrl);
  const [fallbackStep, setFallbackStep] = useState(0);

  useEffect(() => {
    setFallbackStep(0);
    if (realUrl) {
      setResolvedUrl(realUrl);
      return;
    }
    if (!storedId) {
      setResolvedUrl(null);
      return;
    }
    let active = true;
    fetchCachedImageUrl(storedId)
      .then((url) => {
        if (active) setResolvedUrl(url);
      })
      .catch(() => {
        if (active) {
          setResolvedUrl(
            isGoogleDriveFileId(storedId)
              ? getGoogleDriveLegacyThumbnailUrl(storedId)
              : null,
          );
        }
      });
    return () => {
      active = false;
    };
  }, [realUrl, storedId]);

  const label = (shortTag?.trim() || getInitials(name)).slice(0, 4).toUpperCase();

  const handleImageError = () => {
    if (storedId && isGoogleDriveFileId(storedId)) {
      if (fallbackStep === 0) {
        const legacy = getGoogleDriveLegacyThumbnailUrl(storedId);
        if (legacy && legacy !== resolvedUrl) {
          setFallbackStep(1);
          setResolvedUrl(legacy);
          return;
        }
      }
      if (fallbackStep <= 1) {
        const driveId = extractGoogleDriveId(storedId);
        const directView = `https://drive.google.com/uc?export=view&id=${encodeURIComponent(driveId)}`;
        if (directView !== resolvedUrl) {
          setFallbackStep(2);
          setResolvedUrl(directView);
          return;
        }
      }
    } else if (storedId && storedId.startsWith('doc_') && fallbackStep === 0) {
      invalidateCachedImageUrl(storedId);
      setFallbackStep(1);
      fetchCachedImageUrl(storedId)
        .then((url) => setResolvedUrl(url))
        .catch(() => setFallbackStep(3));
      return;
    }
    setFallbackStep(3);
  };

  if (resolvedUrl && fallbackStep < 3) {
    const isBlobUrl = resolvedUrl.startsWith('blob:');
    return (
      <img
        src={resolvedUrl}
        alt={`Logo tim ${name}`}
        referrerPolicy={isBlobUrl ? undefined : 'no-referrer'}
        onError={handleImageError}
        className={`${SIZE_CLASSES[size]} object-cover bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] shrink-0`}
      />
    );
  }

  const badgeTone =
    crestUrl === 'svg:slate'
      ? 'bg-[#121826] text-[#20D8CF] border border-[#8652F0]/50'
      : crestUrl === 'svg:gold'
        ? 'bg-[#FEF3C7] dark:bg-[#F2A900]/20 text-[#92400E] dark:text-[#FCD34D] border border-[#F59E0B]/40'
        : crestUrl === 'svg:orange'
          ? 'bg-[#FFEDD5] dark:bg-[#EA580C]/20 text-[#9A3412] dark:text-[#FDBA74] border border-[#EA580C]/40'
          : 'bg-[#8652F0]/12 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD] border border-[#8652F0]/30';

  return (
    <div
      className={`${SIZE_CLASSES[size]} ${badgeTone} font-display font-bold flex items-center justify-center shrink-0 select-none`}
      title={name}
    >
      {label || <Shield className="w-4 h-4" />}
    </div>
  );
}

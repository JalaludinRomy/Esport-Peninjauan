import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import {
  getGoogleDriveLegacyThumbnailUrl,
  isGoogleDriveFileId,
} from '../../lib/googleDrive.ts';
import { getInitials, sanitizeRealMediaUrl } from '../../lib/initials.ts';
import { fetchCachedImageUrl } from '../../lib/storage.ts';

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
  const canTryLegacyDrive =
    fallbackStep === 0 && !realUrl && isGoogleDriveFileId(storedId);

  const handleImageError = () => {
    if (canTryLegacyDrive && storedId) {
      const legacy = getGoogleDriveLegacyThumbnailUrl(storedId);
      if (legacy && legacy !== resolvedUrl) {
        setFallbackStep(1);
        setResolvedUrl(legacy);
        return;
      }
    }
    setFallbackStep(2);
  };

  if (resolvedUrl && fallbackStep < 2) {
    return (
      <img
        src={resolvedUrl}
        alt={`Logo tim ${name}`}
        referrerPolicy="no-referrer"
        onError={handleImageError}
        className={`${SIZE_CLASSES[size]} object-cover bg-[#F3F5F8] dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#334155] shrink-0`}
      />
    );
  }

  const badgeTone =
    crestUrl === 'svg:slate'
      ? 'bg-[#12161F] text-[#F2A900] border border-[#F2A900]/40'
      : crestUrl === 'svg:gold'
        ? 'bg-[#FEF3C7] dark:bg-[#F2A900]/20 text-[#92400E] dark:text-[#FCD34D] border border-[#F59E0B]/40'
        : crestUrl === 'svg:orange'
          ? 'bg-[#FFEDD5] dark:bg-[#EA580C]/20 text-[#9A3412] dark:text-[#FDBA74] border border-[#EA580C]/40'
          : 'bg-[#EFF6FF] dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#3B82F6]/30';

  return (
    <div
      className={`${SIZE_CLASSES[size]} ${badgeTone} font-display font-bold flex items-center justify-center shrink-0 select-none`}
      title={name}
    >
      {label || <Shield className="w-4 h-4" />}
    </div>
  );
}

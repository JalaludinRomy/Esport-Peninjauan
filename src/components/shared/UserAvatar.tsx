import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import {
  getGoogleDriveLegacyThumbnailUrl,
  isGoogleDriveFileId,
} from '../../lib/googleDrive.ts';
import { getInitials, sanitizeRealMediaUrl } from '../../lib/initials.ts';
import { fetchCachedImageUrl } from '../../lib/storage.ts';

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  avatarFileId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'portrait';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-lg',
};

export function UserAvatar({
  name,
  avatarUrl,
  avatarFileId,
  size = 'sm',
  shape = 'circle',
  className = '',
}: UserAvatarProps) {
  const realAvatarUrl = sanitizeRealMediaUrl(avatarUrl);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(realAvatarUrl);
  const [fallbackStep, setFallbackStep] = useState(0);

  useEffect(() => {
    setFallbackStep(0);
    if (realAvatarUrl) {
      setResolvedUrl(realAvatarUrl);
      return;
    }
    if (!avatarFileId) {
      setResolvedUrl(null);
      return;
    }
    let active = true;
    fetchCachedImageUrl(avatarFileId)
      .then((objectUrl) => {
        if (active) setResolvedUrl(objectUrl);
      })
      .catch(() => {
        if (active) {
          setResolvedUrl(
            isGoogleDriveFileId(avatarFileId)
              ? getGoogleDriveLegacyThumbnailUrl(avatarFileId)
              : null,
          );
        }
      });
    return () => {
      active = false;
    };
  }, [realAvatarUrl, avatarFileId]);

  const initials = getInitials(name);
  const isPortrait = shape === 'portrait';
  const canTryLegacyDrive =
    fallbackStep === 0 && !realAvatarUrl && isGoogleDriveFileId(avatarFileId);

  const handleImageError = () => {
    if (canTryLegacyDrive && avatarFileId) {
      const legacy = getGoogleDriveLegacyThumbnailUrl(avatarFileId);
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
        alt={`Foto profil ${name}`}
        referrerPolicy="no-referrer"
        onError={handleImageError}
        className={
          isPortrait
            ? `w-full h-full object-cover object-top bg-white dark:bg-[#1A2430] ${className}`
            : `${SIZE_MAP[size]} rounded-full object-cover bg-white dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#334155] shrink-0 ${className}`
        }
      />
    );
  }

  return (
    <span
      className={
        isPortrait
          ? `w-full h-full bg-gradient-to-br from-[#1D4ED8] via-[#1E3A8A] to-[#12161F] text-[#FBBF24] font-display font-extrabold text-5xl tracking-wider flex items-center justify-center select-none ${className}`
          : `${SIZE_MAP[size]} rounded-full bg-gradient-to-br from-[#1D4ED8] to-[#12161F] text-[#FBBF24] border border-[#F2A900]/40 font-display font-bold flex items-center justify-center shrink-0 select-none ${className}`
      }
      title={name}
    >
      {initials || <User className={isPortrait ? 'w-12 h-12' : 'w-3.5 h-3.5'} />}
    </span>
  );
}

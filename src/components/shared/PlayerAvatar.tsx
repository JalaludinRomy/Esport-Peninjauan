import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import {
  getGoogleDriveLegacyThumbnailUrl,
  isGoogleDriveFileId,
} from '../../lib/googleDrive.ts';
import { getInitials, sanitizeRealMediaUrl } from '../../lib/initials.ts';
import { fetchCachedImageUrl } from '../../lib/storage.ts';

interface PlayerAvatarProps {
  nickname: string;
  photoUrl?: string | null;
  photoFileId?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  sm: 'w-9 h-9 rounded-xl text-xs',
  md: 'w-11 h-11 rounded-2xl text-xs',
  lg: 'w-14 h-14 rounded-2xl text-sm',
  xl: 'w-20 h-20 rounded-3xl text-lg',
};

export function PlayerAvatar({
  nickname,
  photoUrl,
  photoFileId,
  size = 'md',
}: PlayerAvatarProps) {
  const realPhotoUrl = sanitizeRealMediaUrl(photoUrl);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(realPhotoUrl);
  const [fallbackStep, setFallbackStep] = useState(0);

  useEffect(() => {
    setFallbackStep(0);
    if (realPhotoUrl) {
      setResolvedUrl(realPhotoUrl);
      return;
    }
    if (!photoFileId) {
      setResolvedUrl(null);
      return;
    }
    let active = true;
    fetchCachedImageUrl(photoFileId)
      .then((url) => {
        if (active) setResolvedUrl(url);
      })
      .catch(() => {
        if (active) {
          setResolvedUrl(
            isGoogleDriveFileId(photoFileId)
              ? getGoogleDriveLegacyThumbnailUrl(photoFileId)
              : null,
          );
        }
      });
    return () => {
      active = false;
    };
  }, [realPhotoUrl, photoFileId]);

  const initials = getInitials(nickname);
  const canTryLegacyDrive =
    fallbackStep === 0 && !realPhotoUrl && isGoogleDriveFileId(photoFileId);

  const handleImageError = () => {
    if (canTryLegacyDrive && photoFileId) {
      const legacy = getGoogleDriveLegacyThumbnailUrl(photoFileId);
      if (legacy && legacy !== resolvedUrl) {
        setFallbackStep(1);
        setResolvedUrl(legacy);
        return;
      }
    }
    setFallbackStep(2);
  };

  if (resolvedUrl && fallbackStep < 2) {
    const isBlobUrl = resolvedUrl.startsWith('blob:');
    return (
      <img
        src={resolvedUrl}
        alt={`Foto player ${nickname}`}
        referrerPolicy={isBlobUrl ? undefined : 'no-referrer'}
        onError={handleImageError}
        className={`${SIZE_MAP[size]} object-cover bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} bg-[#8652F0]/12 dark:bg-[#8652F0]/20 text-[#8652F0] dark:text-[#C4B5FD] border border-[#8652F0]/30 font-display font-bold flex items-center justify-center shrink-0 select-none`}
      title={nickname}
    >
      {initials || <User className="w-4 h-4" />}
    </div>
  );
}

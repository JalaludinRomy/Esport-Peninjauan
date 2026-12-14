import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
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
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(avatarUrl ?? null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (avatarUrl) {
      setResolvedUrl(avatarUrl);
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
        if (active) setResolvedUrl(null);
      });
    return () => {
      active = false;
    };
  }, [avatarUrl, avatarFileId]);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();

  const isPortrait = shape === 'portrait';

  if (resolvedUrl && !imgError) {
    return (
      <img
        src={resolvedUrl}
        alt={`Foto profil ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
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
          ? `w-full h-full bg-gradient-to-br from-[#1D4ED8] via-[#1E3A8A] to-[#12161F] text-[#FBBF24] font-display font-extrabold text-4xl flex items-center justify-center select-none ${className}`
          : `${SIZE_MAP[size]} rounded-full bg-gradient-to-br from-[#1D4ED8] to-[#12161F] text-[#FBBF24] border border-[#F2A900]/40 font-display font-bold flex items-center justify-center shrink-0 select-none ${className}`
      }
      title={name}
    >
      {initials || <User className={isPortrait ? 'w-12 h-12' : 'w-3.5 h-3.5'} />}
    </span>
  );
}

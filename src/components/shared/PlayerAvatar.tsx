import { useEffect, useState } from 'react';
import { User } from 'lucide-react';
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
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(photoUrl ?? null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (photoUrl) {
      setResolvedUrl(photoUrl);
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
        if (active) setResolvedUrl(null);
      });
    return () => {
      active = false;
    };
  }, [photoUrl, photoFileId]);

  const initials = nickname.slice(0, 2).toUpperCase();

  if (resolvedUrl && !imgError) {
    return (
      <img
        src={resolvedUrl}
        alt={`Foto player ${nickname}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${SIZE_MAP[size]} object-cover bg-[#EEF3F0] border border-[#DFE7E2] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} bg-[#EAF6ED] text-[#2D7A42] border border-[#CBE7D2] font-display font-bold flex items-center justify-center shrink-0 select-none`}
      title={nickname}
    >
      {initials || <User className="w-4 h-4" />}
    </div>
  );
}

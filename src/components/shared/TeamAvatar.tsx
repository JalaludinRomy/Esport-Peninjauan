import { useState } from 'react';
import { Shield } from 'lucide-react';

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

export function TeamAvatar({
  name,
  shortTag,
  crestUrl,
  size = 'md',
}: TeamAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const label = (shortTag || name.slice(0, 2)).slice(0, 4).toUpperCase();
  const isImage =
    crestUrl && !crestUrl.startsWith('svg:') && !imgError;

  if (isImage) {
    return (
      <img
        src={crestUrl}
        alt={`Logo tim ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${SIZE_CLASSES[size]} object-cover bg-[#F3F5F8] dark:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#334155] shrink-0`}
      />
    );
  }

  const isSlate = crestUrl === 'svg:slate';

  return (
    <div
      className={`${SIZE_CLASSES[size]} ${
        isSlate
          ? 'bg-[#12161F] text-[#F2A900] border border-[#F2A900]/40'
          : 'bg-[#EFF6FF] dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#3B82F6]/30'
      } font-display font-bold flex items-center justify-center shrink-0 select-none`}
      title={name}
    >
      {label || <Shield className="w-4 h-4" />}
    </div>
  );
}

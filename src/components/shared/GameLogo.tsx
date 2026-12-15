import { useEffect, useId, useState } from 'react';
import type { GameSlug } from '../../types/database.ts';
import {
  getGoogleDriveLegacyThumbnailUrl,
  isGoogleDriveFileId,
} from '../../lib/googleDrive.ts';
import { getInitials, sanitizeRealMediaUrl } from '../../lib/initials.ts';
import { fetchCachedImageUrl } from '../../lib/storage.ts';
import { useSiteSettingsRealtime } from '../../lib/tournamentHooks.ts';

interface GameLogoProps {
  game: GameSlug;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  overrideUrl?: string | null;
  overrideFileId?: string | null;
}

const SIZE_MAP = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-9 h-9',
  xl: 'w-12 h-12',
};

function useResolvedMedia(url?: string | null, fileId?: string | null) {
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

export function GameLogo({
  game,
  size = 'sm',
  className = '',
  overrideUrl,
  overrideFileId,
}: GameLogoProps) {
  const uid = useId().replace(/:/g, '');
  const pubgGradId = `pubgGold-${uid}`;
  const mlBlueId = `mlBlue-${uid}`;
  const mlGoldId = `mlGold-${uid}`;
  const ffFlameId = `ffFlame-${uid}`;
  const { data: settings } = useSiteSettingsRealtime();
  const dim = SIZE_MAP[size];

  const targetUrl =
    overrideUrl !== undefined
      ? overrideUrl
      : game === 'pubgm'
        ? settings?.pubgmLogoUrl
        : game === 'ml'
          ? settings?.mlLogoUrl
          : settings?.ffLogoUrl;

  const targetFileId =
    overrideFileId !== undefined
      ? overrideFileId
      : game === 'pubgm'
        ? settings?.pubgmLogoFileId
        : game === 'ml'
          ? settings?.mlLogoFileId
          : settings?.ffLogoFileId;

  const customSrc = useResolvedMedia(targetUrl, targetFileId);
  const [fallbackStep, setFallbackStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    setFallbackStep(0);
  }, [customSrc, targetFileId, targetUrl]);

  const effectiveSrc =
    fallbackStep === 0
      ? customSrc
      : fallbackStep === 1 && targetFileId && isGoogleDriveFileId(targetFileId)
        ? getGoogleDriveLegacyThumbnailUrl(targetFileId)
        : null;

  if (effectiveSrc && fallbackStep < 2) {
    return (
      <img
        src={effectiveSrc}
        alt={`Logo ${game.toUpperCase()}`}
        referrerPolicy="no-referrer"
        onError={() =>
          setFallbackStep((prev) =>
            prev === 0 && targetFileId && isGoogleDriveFileId(targetFileId) ? 1 : 2,
          )
        }
        className={`${dim} rounded-lg object-cover bg-white shrink-0 ${className}`}
      />
    );
  }

  if (game === 'pubgm') {
    // PUBG Mobile — Battleground Gold & Gunmetal Helmet + PUBGM Emblem
    return (
      <svg
        viewBox="0 0 40 40"
        className={`${dim} shrink-0 ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={pubgGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="10" fill="#121417" />
        <rect
          x="1.2"
          y="1.2"
          width="37.6"
          height="37.6"
          rx="8.8"
          fill="none"
          stroke={`url(#${pubgGradId})`}
          strokeWidth="1.4"
        />
        <path
          d="M11 16.5C11 11 14.9 7.5 20 7.5C25.1 7.5 29 11 29 16.5V26.2C29 27.6 27.9 28.6 26.5 28.6H13.5C12.1 28.6 11 27.6 11 26.2V16.5Z"
          fill="#23272D"
          stroke={`url(#${pubgGradId})`}
          strokeWidth="1.6"
        />
        <rect
          x="13"
          y="14.5"
          width="14"
          height="5.8"
          rx="2"
          fill="#0B0D10"
          stroke="#F2A900"
          strokeWidth="1.2"
        />
        <rect x="15.2" y="16.7" width="9.6" height="1.5" rx="0.75" fill="#F2A900" />
        <path d="M20 7.5V14.5" stroke="#F2A900" strokeWidth="1.4" />
        <text
          x="20"
          y="35"
          textAnchor="middle"
          fill="#F2A900"
          fontSize="6.5"
          fontWeight="900"
          fontFamily="sans-serif"
          letterSpacing="0.6"
        >
          PUBGM
        </text>
      </svg>
    );
  }

  if (game === 'ml') {
    // Mobile Legends: Bang Bang — Royal Blue, Celestial Gold & Crimson Shield Emblem
    return (
      <svg
        viewBox="0 0 40 40"
        className={`${dim} shrink-0 ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={mlBlueId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id={mlGoldId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="10" fill={`url(#${mlBlueId})`} />
        <path
          d="M20 5.5L31.5 10.5V19.2C31.5 25.8 26.8 30.8 20 33.2C13.2 30.8 8.5 25.8 8.5 19.2V10.5L20 5.5Z"
          fill="#0F2557"
          stroke={`url(#${mlGoldId})`}
          strokeWidth="1.8"
        />
        <path
          d="M12.5 23.5V13.8L17.2 18.8L20 13.4L22.8 18.8L27.5 13.8V23.5"
          fill="none"
          stroke="#FDE047"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M20 22.2L22.6 26L20 29.8L17.4 26L20 22.2Z" fill="#38BDF8" />
      </svg>
    );
  }

  // Free Fire — Blazing Flame Orange & Tactical Knife-Cut FF Emblem
  return (
    <svg
      viewBox="0 0 40 40"
      className={`${dim} shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ffFlameId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF6B00" />
          <stop offset="100%" stopColor="#DC2626" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill="#181210" />
      <rect
        x="1.2"
        y="1.2"
        width="37.6"
        height="37.6"
        rx="8.8"
        fill="none"
        stroke={`url(#${ffFlameId})`}
        strokeWidth="1.4"
      />
      <path
        d="M21 6C24.8 10 28.5 13.6 28.5 19.4C28.5 25.2 24.4 30.2 19.4 31C14.1 30.2 11.5 26 11.5 21C11.5 17.2 13.6 14 15.8 12C16 14.6 17.2 15.8 18.3 16.5C18 12.6 19.1 9 21 6Z"
        fill={`url(#${ffFlameId})`}
      />
      <path
        d="M20 14.5C22.4 17 24 19.3 24 22.2C24 25.2 22 27.8 19.5 28.5C17.1 27.8 15.8 25.6 15.8 23C15.8 20.8 17 19.1 18.2 18C18.4 19.4 19.1 20.1 19.8 20.5C19.5 18.4 19.7 16.4 20 14.5Z"
        fill="#FACC15"
      />
      <path d="M19.8 8.5L21.6 31.2H18L19.8 8.5Z" fill="#FFFFFF" fillOpacity="0.28" />
    </svg>
  );
}

export function WebBrandLogo({
  size = 'md',
  className = '',
  overrideUrl,
  overrideFileId,
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  overrideUrl?: string | null;
  overrideFileId?: string | null;
}) {
  const { data: settings } = useSiteSettingsRealtime();
  const dim = SIZE_MAP[size];
  const url = overrideUrl !== undefined ? overrideUrl : settings?.webLogoUrl;
  const fileId =
    overrideFileId !== undefined ? overrideFileId : settings?.webLogoFileId;
  const customSrc = useResolvedMedia(url, fileId);
  const [fallbackStep, setFallbackStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    setFallbackStep(0);
  }, [customSrc, fileId, url]);

  const effectiveSrc =
    fallbackStep === 0
      ? customSrc
      : fallbackStep === 1 && fileId && isGoogleDriveFileId(fileId)
        ? getGoogleDriveLegacyThumbnailUrl(fileId)
        : null;

  if (effectiveSrc && fallbackStep < 2) {
    return (
      <img
        src={effectiveSrc}
        alt={settings?.siteName ?? 'Logo Web'}
        referrerPolicy="no-referrer"
        onError={() =>
          setFallbackStep((prev) =>
            prev === 0 && fileId && isGoogleDriveFileId(fileId) ? 1 : 2,
          )
        }
        className={`${dim} rounded-2xl object-cover border border-[#E2E7EF] bg-white shrink-0 ${className}`}
      />
    );
  }

  const initials = getInitials(settings?.siteName ?? 'Esport Peninjauan', 'EP');

  return (
    <span
      className={`${dim} rounded-2xl bg-gradient-to-br from-[#1E3A8A] via-[#12161F] to-[#EA580C] text-white flex items-center justify-center font-display font-extrabold text-sm border border-[#F2A900]/50 shrink-0 ${className}`}
    >
      {initials}
    </span>
  );
}

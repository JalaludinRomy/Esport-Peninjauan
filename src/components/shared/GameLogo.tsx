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
}: GameLogoProps) {
  const uid = useId().replace(/:/g, '');
  const ffGoldId = `ffGold-${uid}`;
  const dim = SIZE_MAP[size];

  if (game === 'pubgm') {
    // PUBG Mobile — Official White Level-3 Spetsnaz Helmet SVG on Dark Badge
    return (
      <svg
        viewBox="0 0 100 100"
        className={`${dim} shrink-0 ${className}`}
        aria-hidden="true"
      >
        <rect width="100" height="100" rx="22" fill="#0B0C0F" />
        {/* Top Helmet Dome & Ear Shield */}
        <path
          d="M 27 29 C 34 16, 48 11, 63 13 C 81 16, 93 30, 93 52 C 93 66, 91 74, 83 79 C 76 83, 68 80, 64 75 L 77 56 C 79 52, 77 48, 72 46 L 27 29 Z"
          fill="#FFFFFF"
        />
        {/* Back Helmet Strap Bracket Cutout */}
        <path
          d="M 88 57 L 93 57 L 93 68 L 88 67 Z"
          fill="none"
          stroke="#0B0C0F"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Curved Brow Visor Band */}
        <path
          d="M 20 31 C 21 26, 25 25, 31 27 L 75 43 C 79 45, 81 48, 79 51 C 78 53, 76 53, 73 51 L 24 33 C 21 32, 20 31, 20 31 Z"
          fill="#FFFFFF"
        />
        {/* Main Faceplate Shield */}
        <path
          d="M 10 41 C 10 35, 16 33, 24 35 L 73 52 C 77 53, 80 55, 79 59 C 78 62, 75 63, 72 62 L 62 84 C 58 91, 47 93, 35 89 L 17 82 C 13 80, 11 76, 12 71 L 14 60 L 11 58 C 8 56, 8 46, 10 41 Z"
          fill="#FFFFFF"
        />
        {/* Hinge Pivot Ring + Center Dot */}
        <circle cx="75.5" cy="56.5" r="5.5" fill="#FFFFFF" stroke="#0B0C0F" strokeWidth="2.2" />
        <circle cx="75.5" cy="56.5" r="1.8" fill="#0B0C0F" />
        {/* Eye-Slit Cutout */}
        <path
          d="M 11 40 L 45 50 L 43 61 L 10 51 Z"
          fill="#0B0C0F"
        />
        {/* Faceplate Twin Rivets */}
        <circle cx="51.5" cy="55" r="2.1" fill="#0B0C0F" />
        <circle cx="49.5" cy="63" r="2.1" fill="#0B0C0F" />
        {/* Lower Chin Breathing Cutout */}
        <path
          d="M 15 69 Q 35 73 53 81"
          fill="none"
          stroke="#0B0C0F"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Lower Neck / Jaw Guard C-Strap */}
        <path
          d="M 11 57 C 5 59, 4 68, 9 74 C 14 80, 24 85, 36 88 L 33 93 C 19 89, 8 83, 4 75 C 0 67, 2 55, 11 53 Z"
          fill="#FFFFFF"
        />
        {/* Bottom Left Collar Tip */}
        <path
          d="M 9 77 L 24 83 L 22 88 L 7 82 Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (game === 'ml') {
    // Mobile Legends — Geometric Black Stencil 'M' Emblem SVG
    return (
      <svg
        viewBox="0 0 100 100"
        className={`${dim} shrink-0 ${className}`}
        aria-hidden="true"
      >
        <rect
          width="100"
          height="100"
          rx="22"
          fill="#F8FAFC"
          stroke="#E2E8F0"
          strokeWidth="2"
        />
        {/* Top-Right Corner Triangle */}
        <path d="M 69 14 L 86 14 L 86 31 Z" fill="#0B0D12" />
        {/* Bottom-Left Corner Triangle */}
        <path d="M 14 69 L 14 86 L 31 86 Z" fill="#0B0D12" />
        {/* Upper Band forming Top V of M */}
        <path
          d="M 21 14 L 58 14 Q 63 14 67 18 L 82 33 Q 86 37 86 42 L 86 76 L 74 64 L 74 44 Q 74 41 72 39 L 62 29 L 50 41 Z"
          fill="#0B0D12"
        />
        {/* Lower M Body */}
        <path
          d="M 14 23 L 26 35 L 26 56 L 36 66 L 36 42 L 50 56 L 64 42 L 64 67 L 83 86 L 44 86 Q 38 86 34 82 L 18 66 Q 14 62 14 56 Z"
          fill="#0B0D12"
        />
      </svg>
    );
  }

  // Free Fire — Golden-Amber Slanted Serrated 'F' Emblem SVG
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${dim} shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ffGoldId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC700" />
          <stop offset="100%" stopColor="#FFA200" />
        </linearGradient>
      </defs>
      {/* Left Serrated Blade Accent */}
      <path
        d="M 23 13 Q 24 9 28 9 L 87 9 L 82 17 L 36 17 Q 31 17 29 22 L 17 85 L 7 87 L 13 58 L 21 50 L 13 50 L 22 41 L 15 41 L 24 32 L 17 32 Z"
        fill={`url(#${ffGoldId})`}
      />
      {/* Main Slanted 'F' */}
      <path
        d="M 36 22 Q 37 19 41 19 L 94 19 L 85 35 L 51 35 Q 47 35 46 39 Q 45 43 49 43 L 88 43 L 79 58 L 44 58 L 35 87 Q 34 91 29 91 L 19 92 L 34 26 Z"
        fill={`url(#${ffGoldId})`}
      />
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
        className={`${dim} rounded-2xl object-cover border border-[#E6EAF2] dark:border-[#1F273B] bg-white shrink-0 ${className}`}
      />
    );
  }

  const initials = getInitials(settings?.siteName ?? 'Esport Peninjauan', 'EP');

  return (
    <span
      className={`${dim} rounded-2xl ep-brand-badge text-white flex items-center justify-center font-display font-extrabold text-sm border border-white/25 shadow-sm shrink-0 ${className}`}
    >
      {initials}
    </span>
  );
}

export function getOfficialGameLogoDataUrl(game: GameSlug): string {
  let svg = '';
  if (game === 'pubgm') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect width="100" height="100" rx="22" fill="#0B0C0F"/>
      <path d="M 27 29 C 34 16, 48 11, 63 13 C 81 16, 93 30, 93 52 C 93 66, 91 74, 83 79 C 76 83, 68 80, 64 75 L 77 56 C 79 52, 77 48, 72 46 L 27 29 Z" fill="#FFFFFF"/>
      <path d="M 88 57 L 93 57 L 93 68 L 88 67 Z" fill="none" stroke="#0B0C0F" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M 20 31 C 21 26, 25 25, 31 27 L 75 43 C 79 45, 81 48, 79 51 C 78 53, 76 53, 73 51 L 24 33 C 21 32, 20 31, 20 31 Z" fill="#FFFFFF"/>
      <path d="M 10 41 C 10 35, 16 33, 24 35 L 73 52 C 77 53, 80 55, 79 59 C 78 62, 75 63, 72 62 L 62 84 C 58 91, 47 93, 35 89 L 17 82 C 13 80, 11 76, 12 71 L 14 60 L 11 58 C 8 56, 8 46, 10 41 Z" fill="#FFFFFF"/>
      <circle cx="75.5" cy="56.5" r="5.5" fill="#FFFFFF" stroke="#0B0C0F" stroke-width="2.2"/>
      <circle cx="75.5" cy="56.5" r="1.8" fill="#0B0C0F"/>
      <path d="M 11 40 L 45 50 L 43 61 L 10 51 Z" fill="#0B0C0F"/>
      <circle cx="51.5" cy="55" r="2.1" fill="#0B0C0F"/>
      <circle cx="49.5" cy="63" r="2.1" fill="#0B0C0F"/>
      <path d="M 15 69 Q 35 73 53 81" fill="none" stroke="#0B0C0F" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M 11 57 C 5 59, 4 68, 9 74 C 14 80, 24 85, 36 88 L 33 93 C 19 89, 8 83, 4 75 C 0 67, 2 55, 11 53 Z" fill="#FFFFFF"/>
      <path d="M 9 77 L 24 83 L 22 88 L 7 82 Z" fill="#FFFFFF"/>
    </svg>`;
  } else if (game === 'ml') {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect width="100" height="100" rx="22" fill="#F8FAFC" stroke="#E2E8F0" stroke-width="2"/>
      <path d="M 69 14 L 86 14 L 86 31 Z" fill="#0B0D12"/>
      <path d="M 14 69 L 14 86 L 31 86 Z" fill="#0B0D12"/>
      <path d="M 21 14 L 58 14 Q 63 14 67 18 L 82 33 Q 86 37 86 42 L 86 76 L 74 64 L 74 44 Q 74 41 72 39 L 62 29 L 50 41 Z" fill="#0B0D12"/>
      <path d="M 14 23 L 26 35 L 26 56 L 36 66 L 36 42 L 50 56 L 64 42 L 64 67 L 83 86 L 44 86 Q 38 86 34 82 L 18 66 Q 14 62 14 56 Z" fill="#0B0D12"/>
    </svg>`;
  } else {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFC700"/><stop offset="100%" stop-color="#FFA200"/></linearGradient></defs>
      <path d="M 23 13 Q 24 9 28 9 L 87 9 L 82 17 L 36 17 Q 31 17 29 22 L 17 85 L 7 87 L 13 58 L 21 50 L 13 50 L 22 41 L 15 41 L 24 32 L 17 32 Z" fill="url(#g)"/>
      <path d="M 36 22 Q 37 19 41 19 L 94 19 L 85 35 L 51 35 Q 47 35 46 39 Q 45 43 49 43 L 88 43 L 79 58 L 44 58 L 35 87 Q 34 91 29 91 L 19 92 L 34 26 Z" fill="url(#g)"/>
    </svg>`;
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}


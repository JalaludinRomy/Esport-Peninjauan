import type { GameSlug } from '../../types/database.ts';

interface GameLogoProps {
  game: GameSlug;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
};

export function GameLogo({ game, size = 'sm', className = '' }: GameLogoProps) {
  const dim = SIZE_MAP[size];

  if (game === 'pubgm') {
    // PUBG Mobile — Iconic Level-3 Spetsnaz Helmet Crest
    return (
      <svg
        viewBox="0 0 32 32"
        className={`${dim} shrink-0 ${className}`}
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill="#1A1D1F" />
        <path
          d="M8.5 14.5C8.5 9.8 11.8 6.5 16 6.5C20.2 6.5 23.5 9.8 23.5 14.5V22.5C23.5 23.9 22.4 25 21 25H11C9.6 25 8.5 23.9 8.5 22.5V14.5Z"
          fill="#2D3236"
          stroke="#F59E0B"
          strokeWidth="1.6"
        />
        <rect
          x="10.2"
          y="13.2"
          width="11.6"
          height="5.2"
          rx="1.8"
          fill="#111315"
          stroke="#FBBF24"
          strokeWidth="1.2"
        />
        <rect x="12" y="15.1" width="8" height="1.4" rx="0.7" fill="#F59E0B" />
        <path d="M16 6.5V13.2" stroke="#F59E0B" strokeWidth="1.4" />
        <path d="M12.5 21.3H19.5" stroke="#9CA3AF" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    );
  }

  if (game === 'ml') {
    // Mobile Legends — Iconic Royal Shield & Diamond Crest
    return (
      <svg
        viewBox="0 0 32 32"
        className={`${dim} shrink-0 ${className}`}
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill="#1E3A8A" />
        <path
          d="M16 5.2L24.8 9.2V16.4C24.8 21.3 21.1 25 16 26.8C10.9 25 7.2 21.3 7.2 16.4V9.2L16 5.2Z"
          fill="#2563EB"
          stroke="#FBBF24"
          strokeWidth="1.6"
        />
        <path
          d="M16 9.5L20 15.8L16 22.2L12 15.8L16 9.5Z"
          fill="#FDE047"
        />
        <path
          d="M16 9.5L20 15.8H16V9.5Z"
          fill="#F59E0B"
        />
        <circle cx="16" cy="15.8" r="1.4" fill="#1E3A8A" />
      </svg>
    );
  }

  // Free Fire — Iconic Tactical Flame & Dagger Emblem
  return (
    <svg
      viewBox="0 0 32 32"
      className={`${dim} shrink-0 ${className}`}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#1F1410" />
      <path
        d="M16.8 5.5C19.6 8.8 22.8 11.7 22.8 16.2C22.8 20.8 19.7 24.8 15.6 25.5C11.4 24.9 9.2 21.6 9.2 17.6C9.2 14.3 11 11.8 12.6 10.2C12.7 12.3 13.7 13.4 14.6 14C14.3 10.7 15.2 7.8 16.8 5.5Z"
        fill="#EA580C"
      />
      <path
        d="M16.2 12.2C18.1 14.3 19.3 16.1 19.3 18.6C19.3 21.1 17.7 23.2 15.6 23.8C13.7 23.2 12.6 21.4 12.6 19.2C12.6 17.4 13.6 16 14.5 15.1C14.7 16.2 15.3 16.8 15.8 17.1C15.6 15.3 15.8 13.6 16.2 12.2Z"
        fill="#FACC15"
      />
      <path
        d="M16 7.5L17.4 24.2H14.6L16 7.5Z"
        fill="#FFFFFF"
        fillOpacity="0.22"
      />
    </svg>
  );
}

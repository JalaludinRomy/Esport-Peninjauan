import type { GameSlug } from '../types/database.ts';

export const TEAM_CREST_PRESETS = [
  {
    id: 'svg-sage',
    label: 'Emblem Ungu EP',
    url: 'svg:sage',
  },
  {
    id: 'svg-slate',
    label: 'Emblem Gelap',
    url: 'svg:slate',
  },
  {
    id: 'svg-gold',
    label: 'Emblem Emas',
    url: 'svg:gold',
  },
  {
    id: 'svg-orange',
    label: 'Emblem Oranye',
    url: 'svg:orange',
  },
];

export const GAME_META: Record<
  GameSlug,
  {
    name: string;
    shortName: string;
    winLabel: string;
    unitLabel: string;
    maps: string[];
    roles: string[];
  }
> = {
  pubgm: {
    name: 'PUBG Mobile',
    shortName: 'PUBGM',
    winLabel: 'WWCD',
    unitLabel: 'Match',
    maps: ['Erangel', 'Miramar', 'Sanhok', 'Vikendi', 'Rondo'],
    roles: ['IGL', 'Fragger', 'Support', 'Sniper', 'Scout'],
  },
  ml: {
    name: 'Mobile Legends',
    shortName: 'MLBB',
    winLabel: 'Match Win',
    unitLabel: 'Series',
    maps: ['Land of Dawn'],
    roles: ['Jungler', 'Gold Laner', 'EXP Laner', 'Mid Laner', 'Roamer'],
  },
  ff: {
    name: 'Free Fire',
    shortName: 'Free Fire',
    winLabel: 'Booyah',
    unitLabel: 'Round',
    maps: ['Bermuda', 'Purgatory', 'Kalahari', 'Alpine', 'NeXTerra'],
    roles: ['Rusher', 'Support', 'Sniper', 'Flanker', 'Shotcaller'],
  },
};

export const GAME_THEME: Record<
  GameSlug,
  {
    activePill: string;
    softBadge: string;
    borderAccent: string;
    ringColor: string;
  }
> = {
  pubgm: {
    activePill:
      'bg-[#181A1F] text-[#F2A900] border border-[#F2A900]/50 shadow-sm',
    softBadge:
      'bg-[#FEF3C7] dark:bg-[#F2A900]/15 text-[#92400E] dark:text-[#FCD34D]',
    borderAccent: 'border-[#F59E0B]/40',
    ringColor: '#F2A900',
  },
  ml: {
    activePill:
      'bg-[#1D4ED8] text-white border border-[#FBBF24]/50 shadow-sm',
    softBadge:
      'bg-[#DBEAFE] dark:bg-[#2563EB]/20 text-[#1E40AF] dark:text-[#93C5FD]',
    borderAccent: 'border-[#2563EB]/40',
    ringColor: '#2563EB',
  },
  ff: {
    activePill:
      'bg-[#EA580C] text-white border border-[#FACC15]/50 shadow-sm',
    softBadge:
      'bg-[#FFEDD5] dark:bg-[#EA580C]/20 text-[#9A3412] dark:text-[#FDBA74]',
    borderAccent: 'border-[#EA580C]/40',
    ringColor: '#EA580C',
  },
};

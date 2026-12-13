import type { GameSlug } from '../types/database.ts';

export const GAME_HERO_IMAGES: Record<GameSlug, string> = {
  pubgm: '/src/assets/images/hero_pubgm_mvp_1797170229248.jpg',
  ml: '/src/assets/images/hero_ml_mvp_1797170230311.jpg',
  ff: '/src/assets/images/hero_ff_mvp_1797170231619.jpg',
};

export const OG_SHARE_BANNER_URL =
  '/src/assets/images/og_share_banner_1797172726639.jpg';

export const PLAYER_PORTRAIT_PRESETS = [
  {
    id: 'p1',
    label: 'Pro Player 1',
    url: '/src/assets/images/player_portrait_1_1797172722987.jpg',
  },
  {
    id: 'p2',
    label: 'Pro Player 2',
    url: '/src/assets/images/player_portrait_2_1797172722403.jpg',
  },
  {
    id: 'p3',
    label: 'Pro Player 3',
    url: '/src/assets/images/player_portrait_3_1797172724676.jpg',
  },
  {
    id: 'p4',
    label: 'Pro Player 4',
    url: '/src/assets/images/player_portrait_4_1797172723765.jpg',
  },
];

export const TEAM_CREST_PRESETS = [
  {
    id: 'alpha',
    label: 'Wolf Crest',
    url: '/src/assets/images/crest_team_alpha_1797170228346.jpg',
  },
  {
    id: 'viper',
    label: 'Falcon Crest',
    url: '/src/assets/images/crest_team_viper_1797170231899.jpg',
  },
  {
    id: 'phoenix',
    label: 'Crown Shield',
    url: '/src/assets/images/crest_team_phoenix_1797170231217.jpg',
  },
  {
    id: 'svg-sage',
    label: 'Sage Monogram',
    url: 'svg:sage',
  },
  {
    id: 'svg-slate',
    label: 'Slate Monogram',
    url: 'svg:slate',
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

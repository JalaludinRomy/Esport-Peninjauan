import {
  OG_SHARE_BANNER_URL,
  PLAYER_PORTRAIT_PRESETS,
  TEAM_CREST_PRESETS,
} from '../src/lib/assets.ts';
import { calculateMatchTotalPoints } from '../src/lib/scoring.ts';
import type {
  ActivityFeedItem,
  MatchResult,
  MlBracketMatch,
  Player,
  Post,
  Season,
  Team,
} from '../src/types/database.ts';

export interface SeedDataset {
  seasons: Season[];
  posts: Post[];
  teams: Team[];
  players: Player[];
  matchResults: MatchResult[];
  mlBrackets: MlBracketMatch[];
  activityFeed: ActivityFeedItem[];
}

export function buildSampleDataset(actorId: string): SeedDataset {
  const nowIso = new Date().toISOString();
  const season3Id = 'season_3_2026';
  const season2Id = 'season_2_2025';

  const crests = TEAM_CREST_PRESETS.map((c) => c.url);
  const portraits = PLAYER_PORTRAIT_PRESETS.map((p) => p.url);

  const seasons: Season[] = [
    {
      id: season3Id,
      name: 'Esport Peninjauan — Season 3',
      seasonNumber: 3,
      status: 'ACTIVE',
      prizePool: 'Rp 25.000.000',
      maxTeamsPerGame: 16,
      startDate: '2026-12-01',
      endDate: '2026-12-28',
      skFileId: null,
      skFileName: null,
      skMimeType: null,
      createdBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: season2Id,
      name: 'Esport Peninjauan — Season 2',
      seasonNumber: 2,
      status: 'ARCHIVED',
      prizePool: 'Rp 15.000.000',
      maxTeamsPerGame: 16,
      startDate: '2026-06-10',
      endDate: '2026-07-15',
      skFileId: null,
      skFileName: null,
      skMimeType: null,
      createdBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const posts: Post[] = [
    {
      id: 'post_s3_1',
      seasonId: season3Id,
      game: 'all',
      title: 'Grand Final Pekan Penentu Esport Peninjauan Season 3 Resmi Dibuka!',
      content:
        'Seluruh tim yang lolos dari babak penyisihan wajib melakukan check-in 30 menit sebelum jadwal dimulai melalui panitia cabang masing-masing. Klasemen PUBG Mobile, Free Fire, dan Sket Mobile Legends diperbarui otomatis setiap selesai pertandingan.',
      category: 'PENGUMUMAN',
      coverImageUrl: OG_SHARE_BANNER_URL,
      coverFileId: null,
      pinned: true,
      authorName: 'Panitia Pusat & Super Admin',
      createdBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'post_s3_2',
      seasonId: season3Id,
      game: 'ml',
      title: 'Jadwal Grand Final Mobile Legends: Alpha Esport vs Viper Legends (BO5)',
      content:
        'Pertandingan puncak Best of 5 antara Alpha Esport dan Viper Legends digelar pukul 19.30 WIB. Tim pemenang berhak atas piala bergilir Season 3 dan porsi utama prize pool Rp 25.000.000.',
      category: 'JADWAL',
      coverImageUrl: null,
      coverFileId: null,
      pinned: false,
      authorName: 'Super Admin',
      createdBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const teams: Team[] = [];
  const players: Player[] = [];
  const matchResults: MatchResult[] = [];

  const pubgmDefs = [
    {
      id: 'team_pubgm_alpha',
      name: 'Alpha Sentinel',
      shortTag: 'ALPH',
      crestUrl: crests[0],
      roster: [
        { id: 'pl_pubgm_a1', nickname: 'KaelVortex', igId: '51904421', role: 'Fragger', kills: 14, photo: portraits[0] },
        { id: 'pl_pubgm_a2', nickname: 'RakaIGL', igId: '51904422', role: 'IGL', kills: 7, photo: portraits[1] },
        { id: 'pl_pubgm_a3', nickname: 'ZennScope', igId: '51904423', role: 'Sniper', kills: 11, photo: portraits[3] },
        { id: 'pl_pubgm_a4', nickname: 'DivoSupport', igId: '51904424', role: 'Support', kills: 6, photo: portraits[2] },
      ],
    },
    {
      id: 'team_pubgm_viper',
      name: 'Viper Talon',
      shortTag: 'VIPR',
      crestUrl: crests[1],
      roster: [
        { id: 'pl_pubgm_v1', nickname: 'NoxStrike', igId: '52904411', role: 'Fragger', kills: 12, photo: portraits[1] },
        { id: 'pl_pubgm_v2', nickname: 'BimaRush', igId: '52904412', role: 'Scout', kills: 8, photo: portraits[0] },
        { id: 'pl_pubgm_v3', nickname: 'ReyMarks', igId: '52904413', role: 'Sniper', kills: 9, photo: portraits[3] },
        { id: 'pl_pubgm_v4', nickname: 'TamaGuard', igId: '52904414', role: 'Support', kills: 4, photo: portraits[2] },
      ],
    },
    {
      id: 'team_pubgm_phoenix',
      name: 'Phoenix Crown',
      shortTag: 'PHNX',
      crestUrl: crests[2],
      roster: [
        { id: 'pl_pubgm_p1', nickname: 'ArkaZero', igId: '53904401', role: 'Fragger', kills: 10, photo: portraits[3] },
        { id: 'pl_pubgm_p2', nickname: 'FajarLead', igId: '53904402', role: 'IGL', kills: 5, photo: portraits[0] },
        { id: 'pl_pubgm_p3', nickname: 'YudaSniper', igId: '53904403', role: 'Sniper', kills: 8, photo: portraits[1] },
        { id: 'pl_pubgm_p4', nickname: 'GibranSup', igId: '53904404', role: 'Support', kills: 5, photo: portraits[2] },
      ],
    },
    {
      id: 'team_pubgm_sage',
      name: 'Peninjauan Squad',
      shortTag: 'PNJN',
      crestUrl: crests[3],
      roster: [
        { id: 'pl_pubgm_s1', nickname: 'HendraClutch', igId: '54904401', role: 'Fragger', kills: 9, photo: portraits[2] },
        { id: 'pl_pubgm_s2', nickname: 'BagasNav', igId: '54904402', role: 'IGL', kills: 4, photo: portraits[1] },
        { id: 'pl_pubgm_s3', nickname: 'KikiShot', igId: '54904403', role: 'Sniper', kills: 6, photo: portraits[0] },
        { id: 'pl_pubgm_s4', nickname: 'IlhamMed', igId: '54904404', role: 'Support', kills: 3, photo: portraits[3] },
      ],
    },
  ];

  for (const t of pubgmDefs) {
    teams.push({
      id: t.id,
      seasonId: season3Id,
      game: 'pubgm',
      name: t.name,
      shortTag: t.shortTag,
      crestUrl: t.crestUrl,
      status: 'VERIFIED',
      playerNames: t.roster.map((p) => p.nickname),
      docFileId: null,
      docFileName: null,
      docMimeType: null,
      createdBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    for (const p of t.roster) {
      players.push({
        id: p.id,
        seasonId: season3Id,
        teamId: t.id,
        teamName: t.name,
        game: 'pubgm',
        nickname: p.nickname,
        inGameId: p.igId,
        roleInTeam: p.role,
        photoUrl: p.photo,
        photoFileId: null,
        totalKills: p.kills,
        matchesPlayed: 3,
        createdBy: actorId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  const pubgmMatches = [
    { id: 'mr_pubgm_m1_a', match: 1, map: 'Erangel', team: pubgmDefs[0], placement: 1, kills: 14 },
    { id: 'mr_pubgm_m1_v', match: 1, map: 'Erangel', team: pubgmDefs[1], placement: 2, kills: 11 },
    { id: 'mr_pubgm_m1_p', match: 1, map: 'Erangel', team: pubgmDefs[2], placement: 3, kills: 9 },
    { id: 'mr_pubgm_m1_s', match: 1, map: 'Erangel', team: pubgmDefs[3], placement: 5, kills: 7 },
    { id: 'mr_pubgm_m2_a', match: 2, map: 'Miramar', team: pubgmDefs[0], placement: 2, kills: 12 },
    { id: 'mr_pubgm_m2_v', match: 2, map: 'Miramar', team: pubgmDefs[1], placement: 1, kills: 13 },
    { id: 'mr_pubgm_m2_p', match: 2, map: 'Miramar', team: pubgmDefs[2], placement: 4, kills: 8 },
    { id: 'mr_pubgm_m2_s', match: 2, map: 'Miramar', team: pubgmDefs[3], placement: 3, kills: 8 },
    { id: 'mr_pubgm_m3_a', match: 3, map: 'Sanhok', team: pubgmDefs[0], placement: 1, kills: 12 },
    { id: 'mr_pubgm_m3_v', match: 3, map: 'Sanhok', team: pubgmDefs[1], placement: 3, kills: 9 },
    { id: 'mr_pubgm_m3_p', match: 3, map: 'Sanhok', team: pubgmDefs[2], placement: 2, kills: 11 },
    { id: 'mr_pubgm_m3_s', match: 3, map: 'Sanhok', team: pubgmDefs[3], placement: 4, kills: 7 },
  ];

  for (const m of pubgmMatches) {
    const calc = calculateMatchTotalPoints('pubgm', m.placement, m.kills);
    matchResults.push({
      id: m.id,
      seasonId: season3Id,
      game: 'pubgm',
      matchNumber: m.match,
      mapName: m.map,
      teamId: m.team.id,
      teamName: m.team.name,
      placement: m.placement,
      placementPoints: calc.placementPoints,
      teamKills: calc.killPoints,
      totalPoints: calc.totalPoints,
      isWinner: calc.isWinner,
      status: 'DONE',
      recordedBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const mlDefs = [
    { id: 'team_ml_alpha', name: 'Alpha Esport', shortTag: 'ALPH', crestUrl: crests[0], mvp: 'SanzKing', photo: portraits[1] },
    { id: 'team_ml_viper', name: 'Viper Legends', shortTag: 'VIPR', crestUrl: crests[1], mvp: 'KairiShadow', photo: portraits[0] },
    { id: 'team_ml_phoenix', name: 'Phoenix Nine', shortTag: 'PHNX', crestUrl: crests[2], mvp: 'CikuBlade', photo: portraits[3] },
    { id: 'team_ml_garuda', name: 'Garuda Force', shortTag: 'GRDA', crestUrl: crests[4], mvp: 'VynnRoam', photo: portraits[2] },
  ];

  for (const t of mlDefs) {
    teams.push({
      id: t.id,
      seasonId: season3Id,
      game: 'ml',
      name: t.name,
      shortTag: t.shortTag,
      crestUrl: t.crestUrl,
      status: 'VERIFIED',
      playerNames: [t.mvp, `${t.shortTag}Jungler`, `${t.shortTag}Exp`, `${t.shortTag}Gold`, `${t.shortTag}Mid`],
      docFileId: null,
      docFileName: null,
      docMimeType: null,
      createdBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    players.push({
      id: `pl_${t.id}_mvp`,
      seasonId: season3Id,
      teamId: t.id,
      teamName: t.name,
      game: 'ml',
      nickname: t.mvp,
      inGameId: `ML-${t.shortTag}01`,
      roleInTeam: 'Mid Laner',
      photoUrl: t.photo,
      photoFileId: null,
      totalKills: t.mvp === 'SanzKing' ? 24 : 18,
      matchesPlayed: 3,
      createdBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  const mlBrackets: MlBracketMatch[] = [
    {
      id: 'ml_s3_sf1',
      seasonId: season3Id,
      stage: 'SEMIFINAL',
      roundOrder: 1,
      slotIndex: 0,
      matchLabel: 'Semi Final 1',
      bestOf: 3,
      scheduleTime: '2026-12-13 18:30 WIB',
      teamAId: mlDefs[0].id,
      teamAName: mlDefs[0].name,
      teamBId: mlDefs[3].id,
      teamBName: mlDefs[3].name,
      scoreA: 2,
      scoreB: 1,
      winnerId: mlDefs[0].id,
      winnerName: mlDefs[0].name,
      nextMatchId: 'ml_s3_gf',
      nextSlot: 'A',
      status: 'DONE',
      mvpPlayerName: 'SanzKing',
      updatedBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ml_s3_sf2',
      seasonId: season3Id,
      stage: 'SEMIFINAL',
      roundOrder: 1,
      slotIndex: 1,
      matchLabel: 'Semi Final 2',
      bestOf: 3,
      scheduleTime: '2026-12-13 20:00 WIB',
      teamAId: mlDefs[1].id,
      teamAName: mlDefs[1].name,
      teamBId: mlDefs[2].id,
      teamBName: mlDefs[2].name,
      scoreA: 2,
      scoreB: 0,
      winnerId: mlDefs[1].id,
      winnerName: mlDefs[1].name,
      nextMatchId: 'ml_s3_gf',
      nextSlot: 'B',
      status: 'DONE',
      mvpPlayerName: 'KairiShadow',
      updatedBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'ml_s3_gf',
      seasonId: season3Id,
      stage: 'FINAL',
      roundOrder: 2,
      slotIndex: 0,
      matchLabel: 'Grand Final',
      bestOf: 5,
      scheduleTime: '2026-12-14 19:30 WIB',
      teamAId: mlDefs[0].id,
      teamAName: mlDefs[0].name,
      teamBId: mlDefs[1].id,
      teamBName: mlDefs[1].name,
      scoreA: 2,
      scoreB: 1,
      winnerId: null,
      winnerName: null,
      nextMatchId: null,
      nextSlot: null,
      status: 'LIVE',
      mvpPlayerName: 'SanzKing',
      updatedBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const ffDefs = [
    {
      id: 'team_ff_phoenix',
      name: 'Phoenix Blaze',
      shortTag: 'PHBX',
      crestUrl: crests[2],
      roster: [
        { id: 'pl_ff_p1', nickname: 'RasyahOne', igId: '77012201', role: 'Rusher', kills: 15, photo: portraits[3] },
        { id: 'pl_ff_p2', nickname: 'KenzShot', igId: '77012202', role: 'Sniper', kills: 9, photo: portraits[0] },
        { id: 'pl_ff_p3', nickname: 'DikaFlank', igId: '77012203', role: 'Flanker', kills: 7, photo: portraits[1] },
        { id: 'pl_ff_p4', nickname: 'AditSup', igId: '77012204', role: 'Support', kills: 5, photo: portraits[2] },
      ],
    },
    {
      id: 'team_ff_alpha',
      name: 'Alpha Booyah',
      shortTag: 'ALPB',
      crestUrl: crests[0],
      roster: [
        { id: 'pl_ff_a1', nickname: 'MikoRush', igId: '78012201', role: 'Rusher', kills: 11, photo: portraits[0] },
        { id: 'pl_ff_a2', nickname: 'RizkyAWM', igId: '78012202', role: 'Sniper', kills: 8, photo: portraits[3] },
        { id: 'pl_ff_a3', nickname: 'AldoLead', igId: '78012203', role: 'Shotcaller', kills: 6, photo: portraits[1] },
        { id: 'pl_ff_a4', nickname: 'NikoSup', igId: '78012204', role: 'Support', kills: 4, photo: portraits[2] },
      ],
    },
    {
      id: 'team_ff_viper',
      name: 'Viper Flare',
      shortTag: 'VPFL',
      crestUrl: crests[1],
      roster: [
        { id: 'pl_ff_v1', nickname: 'ZakiFire', igId: '79012201', role: 'Rusher', kills: 9, photo: portraits[1] },
        { id: 'pl_ff_v2', nickname: 'FikriSnipe', igId: '79012202', role: 'Sniper', kills: 6, photo: portraits[3] },
        { id: 'pl_ff_v3', nickname: 'GilangFlank', igId: '79012203', role: 'Flanker', kills: 5, photo: portraits[0] },
        { id: 'pl_ff_v4', nickname: 'RioMed', igId: '79012204', role: 'Support', kills: 3, photo: portraits[2] },
      ],
    },
  ];

  for (const t of ffDefs) {
    teams.push({
      id: t.id,
      seasonId: season3Id,
      game: 'ff',
      name: t.name,
      shortTag: t.shortTag,
      crestUrl: t.crestUrl,
      status: 'VERIFIED',
      playerNames: t.roster.map((p) => p.nickname),
      docFileId: null,
      docFileName: null,
      docMimeType: null,
      createdBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    for (const p of t.roster) {
      players.push({
        id: p.id,
        seasonId: season3Id,
        teamId: t.id,
        teamName: t.name,
        game: 'ff',
        nickname: p.nickname,
        inGameId: p.igId,
        roleInTeam: p.role,
        photoUrl: p.photo,
        photoFileId: null,
        totalKills: p.kills,
        matchesPlayed: 2,
        createdBy: actorId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  const ffRounds = [
    { id: 'mr_ff_r1_p', round: 1, map: 'Bermuda', team: ffDefs[0], placement: 1, kills: 19 },
    { id: 'mr_ff_r1_a', round: 1, map: 'Bermuda', team: ffDefs[1], placement: 2, kills: 14 },
    { id: 'mr_ff_r1_v', round: 1, map: 'Bermuda', team: ffDefs[2], placement: 3, kills: 11 },
    { id: 'mr_ff_r2_p', round: 2, map: 'Purgatory', team: ffDefs[0], placement: 2, kills: 17 },
    { id: 'mr_ff_r2_a', round: 2, map: 'Purgatory', team: ffDefs[1], placement: 1, kills: 15 },
    { id: 'mr_ff_r2_v', round: 2, map: 'Purgatory', team: ffDefs[2], placement: 4, kills: 12 },
  ];

  for (const r of ffRounds) {
    const calc = calculateMatchTotalPoints('ff', r.placement, r.kills);
    matchResults.push({
      id: r.id,
      seasonId: season3Id,
      game: 'ff',
      matchNumber: r.round,
      mapName: r.map,
      teamId: r.team.id,
      teamName: r.team.name,
      placement: r.placement,
      placementPoints: calc.placementPoints,
      teamKills: calc.killPoints,
      totalPoints: calc.totalPoints,
      isWinner: calc.isWinner,
      status: 'DONE',
      recordedBy: actorId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  // Season 2 Archive champion
  teams.push({
    id: 'team_s2_champ_pubgm',
    seasonId: season2Id,
    game: 'pubgm',
    name: 'Viper Talon (S2)',
    shortTag: 'VIPR',
    crestUrl: crests[1],
    status: 'VERIFIED',
    playerNames: ['NoxStrike', 'BimaRush', 'ReyMarks', 'TamaGuard'],
    docFileId: null,
    docFileName: null,
    docMimeType: null,
    createdBy: actorId,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  matchResults.push({
    id: 'mr_s2_pubgm_final',
    seasonId: season2Id,
    game: 'pubgm',
    matchNumber: 1,
    mapName: 'Erangel',
    teamId: 'team_s2_champ_pubgm',
    teamName: 'Viper Talon (S2)',
    placement: 1,
    placementPoints: 10,
    teamKills: 18,
    totalPoints: 28,
    isWinner: true,
    status: 'DONE',
    recordedBy: actorId,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const activityFeed: ActivityFeedItem[] = [
    {
      id: 'feed_s3_1',
      seasonId: season3Id,
      game: 'pubgm',
      title: 'Match 3 Sanhok — WWCD Alpha Sentinel',
      subtitle: 'Placement #1 (10 pts) + 12 Kills = 22 Pts',
      teamName: 'Alpha Sentinel',
      crestUrl: crests[0],
      status: 'DONE',
      actorRoleLabel: 'Panitia PUBGM',
      createdBy: actorId,
      createdAt: nowIso,
    },
    {
      id: 'feed_s3_2',
      seasonId: season3Id,
      game: 'ml',
      title: 'Grand Final MLBB sedang berlangsung (2 - 1)',
      subtitle: 'Alpha Esport vs Viper Legends · Best of 5',
      teamName: 'Alpha Esport',
      crestUrl: crests[0],
      status: 'LIVE',
      actorRoleLabel: 'Panitia ML',
      createdBy: actorId,
      createdAt: nowIso,
    },
    {
      id: 'feed_s3_3',
      seasonId: season3Id,
      game: 'ff',
      title: 'Round 2 Purgatory — Booyah Alpha Booyah',
      subtitle: 'Placement #1 (12 pts) + 15 Kills = 27 Pts',
      teamName: 'Alpha Booyah',
      crestUrl: crests[0],
      status: 'DONE',
      actorRoleLabel: 'Panitia Free Fire',
      createdBy: actorId,
      createdAt: nowIso,
    },
    {
      id: 'feed_s3_4',
      seasonId: season3Id,
      game: 'ml',
      title: 'Jadwal Perebutan Juara 3',
      subtitle: 'Garuda Force vs Phoenix Nine · Menunggu giliran',
      teamName: 'Garuda Force',
      crestUrl: crests[4],
      status: 'WAITING',
      actorRoleLabel: 'Panitia ML',
      createdBy: actorId,
      createdAt: nowIso,
    },
  ];

  return {
    seasons,
    posts,
    teams,
    players,
    matchResults,
    mlBrackets,
    activityFeed,
  };
}

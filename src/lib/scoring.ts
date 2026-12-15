import type {
  MatchResult,
  Player,
  RankedPlayer,
  Team,
  TeamStandingRow,
} from '../types/database.ts';

// Official PUBG Mobile Esports Scoring Matrix (2023-2026)
export const PUBGM_PLACEMENT_POINTS: Record<number, number> = {
  1: 10,
  2: 6,
  3: 5,
  4: 4,
  5: 3,
  6: 2,
  7: 1,
  8: 1,
};

// Official Free Fire Esports Scoring Matrix
export const FF_PLACEMENT_POINTS: Record<number, number> = {
  1: 12,
  2: 9,
  3: 8,
  4: 7,
  5: 6,
  6: 5,
  7: 4,
  8: 3,
  9: 2,
  10: 1,
};

export function calculatePlacementPoints(game: 'pubgm' | 'ff', placement: number): number {
  const cleanPlacement = Math.max(1, Math.floor(placement));
  if (game === 'pubgm') {
    return PUBGM_PLACEMENT_POINTS[cleanPlacement] ?? 0;
  }
  return FF_PLACEMENT_POINTS[cleanPlacement] ?? 0;
}

export function calculateMatchTotalPoints(
  game: 'pubgm' | 'ff',
  placement: number,
  teamKills: number,
): {
  placementPoints: number;
  killPoints: number;
  totalPoints: number;
  isWinner: boolean;
} {
  const placementPoints = calculatePlacementPoints(game, placement);
  const killPoints = Math.max(0, Math.floor(teamKills));
  return {
    placementPoints,
    killPoints,
    totalPoints: placementPoints + killPoints,
    isWinner: Math.floor(placement) === 1,
  };
}

interface InternalStandingAccumulator extends TeamStandingRow {
  lastMatchNumber: number;
}

export function aggregateStandings(
  teams: Team[],
  results: MatchResult[],
): TeamStandingRow[] {
  const map = new Map<string, InternalStandingAccumulator>();

  for (const team of teams) {
    map.set(team.id, {
      rank: 0,
      teamId: team.id,
      teamName: team.name,
      shortTag: team.shortTag,
      crestUrl: team.crestUrl,
      matchesPlayed: 0,
      winsCount: 0,
      placementPoints: 0,
      killPoints: 0,
      totalPoints: 0,
      avgPoints: 0,
      bestMatchPoints: 0,
      bestPlacement: 999,
      lastMatchPlacement: 999,
      lastMatchNumber: -1,
      isTied: false,
    });
  }

  for (const r of results) {
    const existing = map.get(r.teamId) ?? {
      rank: 0,
      teamId: r.teamId,
      teamName: r.teamName,
      shortTag: r.teamName.slice(0, 4).toUpperCase(),
      crestUrl: 'svg:sage',
      matchesPlayed: 0,
      winsCount: 0,
      placementPoints: 0,
      killPoints: 0,
      totalPoints: 0,
      avgPoints: 0,
      bestMatchPoints: 0,
      bestPlacement: 999,
      lastMatchPlacement: 999,
      lastMatchNumber: -1,
      isTied: false,
    };

    existing.matchesPlayed += 1;
    existing.winsCount += r.isWinner ? 1 : 0;
    existing.placementPoints += r.placementPoints;
    existing.killPoints += r.teamKills;
    existing.totalPoints += r.totalPoints;
    existing.avgPoints =
      existing.matchesPlayed > 0
        ? Number((existing.totalPoints / existing.matchesPlayed).toFixed(1))
        : 0;

    if (r.totalPoints > (existing.bestMatchPoints ?? 0)) {
      existing.bestMatchPoints = r.totalPoints;
    }
    if (r.placement < (existing.bestPlacement ?? 999)) {
      existing.bestPlacement = r.placement;
    }
    if (r.matchNumber >= existing.lastMatchNumber) {
      existing.lastMatchNumber = r.matchNumber;
      existing.lastMatchPlacement = r.placement;
    }

    map.set(r.teamId, existing);
  }

  const sorted = Array.from(map.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.winsCount !== a.winsCount) return b.winsCount - a.winsCount;
    if (b.placementPoints !== a.placementPoints) return b.placementPoints - a.placementPoints;
    if (b.killPoints !== a.killPoints) return b.killPoints - a.killPoints;
    if ((b.bestMatchPoints ?? 0) !== (a.bestMatchPoints ?? 0)) {
      return (b.bestMatchPoints ?? 0) - (a.bestMatchPoints ?? 0);
    }
    if ((a.bestPlacement ?? 999) !== (b.bestPlacement ?? 999)) {
      return (a.bestPlacement ?? 999) - (b.bestPlacement ?? 999);
    }
    if ((a.lastMatchPlacement ?? 999) !== (b.lastMatchPlacement ?? 999)) {
      return (a.lastMatchPlacement ?? 999) - (b.lastMatchPlacement ?? 999);
    }
    return a.teamName.localeCompare(b.teamName);
  });

  const isSameStandingTier = (
    a: InternalStandingAccumulator,
    b: InternalStandingAccumulator,
  ): boolean => {
    if (a.matchesPlayed === 0 || b.matchesPlayed === 0) return false;
    return (
      a.totalPoints === b.totalPoints &&
      a.winsCount === b.winsCount &&
      a.placementPoints === b.placementPoints &&
      a.killPoints === b.killPoints &&
      (a.bestMatchPoints ?? 0) === (b.bestMatchPoints ?? 0) &&
      (a.bestPlacement ?? 999) === (b.bestPlacement ?? 999) &&
      (a.lastMatchPlacement ?? 999) === (b.lastMatchPlacement ?? 999)
    );
  };

  const ranked: TeamStandingRow[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const { lastMatchNumber: _ignored, ...row } = sorted[i];
    if (i > 0 && isSameStandingTier(sorted[i - 1], sorted[i])) {
      ranked[i - 1].isTied = true;
      ranked.push({
        ...row,
        rank: ranked[i - 1].rank,
        isTied: true,
      });
    } else {
      ranked.push({
        ...row,
        rank: i + 1,
        isTied: false,
      });
    }
  }

  return ranked;
}

export function rankMvpPlayers(
  players: Player[],
  standings: TeamStandingRow[] = [],
): RankedPlayer[] {
  const teamStandingMap = new Map<string, { points: number; wins: number }>();
  for (const row of standings) {
    teamStandingMap.set(row.teamId, {
      points: row.totalPoints,
      wins: row.winsCount,
    });
  }

  const enriched: RankedPlayer[] = players.map((p) => {
    const teamStat = teamStandingMap.get(p.teamId);
    const avgKills =
      p.matchesPlayed > 0
        ? Number((p.totalKills / p.matchesPlayed).toFixed(2))
        : 0;
    return {
      ...p,
      mvpRank: 0,
      isTied: false,
      avgKills,
      teamPoints: teamStat?.points ?? 0,
      teamWins: teamStat?.wins ?? 0,
    };
  });

  enriched.sort((a, b) => {
    if (b.totalKills !== a.totalKills) return b.totalKills - a.totalKills;
    if (b.avgKills !== a.avgKills) return b.avgKills - a.avgKills;
    if (b.teamPoints !== a.teamPoints) return b.teamPoints - a.teamPoints;
    if (b.teamWins !== a.teamWins) return b.teamWins - a.teamWins;
    if (b.matchesPlayed !== a.matchesPlayed) return b.matchesPlayed - a.matchesPlayed;
    return a.nickname.localeCompare(b.nickname);
  });

  const isSameMvpTier = (a: RankedPlayer, b: RankedPlayer): boolean => {
    if (a.totalKills <= 0 || b.totalKills <= 0) return false;
    return (
      a.totalKills === b.totalKills &&
      a.avgKills === b.avgKills &&
      a.teamPoints === b.teamPoints &&
      a.teamWins === b.teamWins
    );
  };

  for (let i = 0; i < enriched.length; i += 1) {
    if (i > 0 && isSameMvpTier(enriched[i - 1], enriched[i])) {
      enriched[i - 1].isTied = true;
      enriched[i].isTied = true;
      enriched[i].mvpRank = enriched[i - 1].mvpRank;
    } else {
      enriched[i].mvpRank = i + 1;
      enriched[i].isTied = false;
    }
  }

  return enriched;
}

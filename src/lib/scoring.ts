import type { MatchResult, Team, TeamStandingRow } from '../types/database.ts';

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

export function aggregateStandings(
  teams: Team[],
  results: MatchResult[],
): TeamStandingRow[] {
  const map = new Map<string, TeamStandingRow>();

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

    map.set(r.teamId, existing);
  }

  const sorted = Array.from(map.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.winsCount !== a.winsCount) return b.winsCount - a.winsCount;
    if (b.placementPoints !== a.placementPoints) return b.placementPoints - a.placementPoints;
    if (b.killPoints !== a.killPoints) return b.killPoints - a.killPoints;
    return a.teamName.localeCompare(b.teamName);
  });

  return sorted.map((row, index) => ({
    ...row,
    rank: index + 1,
  }));
}

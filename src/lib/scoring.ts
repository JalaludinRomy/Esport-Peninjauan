import type {
  MatchResult,
  MlBracketMatch,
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
  teamCreatedAt: string;
}

/**
 * Aggregates Battle Royale standings with strict multi-tier tie-breakers
 * so every team gets an unambiguous, non-colliding rank (no SERI ties):
 * 1. Total Points (DESC)
 * 2. WWCD / Booyah Count (DESC)
 * 3. Total Placement Points (DESC)
 * 4. Total Kill Points (DESC)
 * 5. Best Single-Match Points (DESC)
 * 6. Best Single-Match Placement (ASC)
 * 7. Last Match Placement (ASC)
 * 8. Last Match Kills (DESC)
 * 9. Last Match Points (DESC)
 * 10. Average Points / Match (DESC)
 * 11. Registration Order (ASC) -> Team Name -> Team ID
 */
function computeStandingsCore(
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
      lastMatchKills: 0,
      lastMatchPoints: 0,
      lastMatchNumber: -1,
      teamCreatedAt: team.createdAt ?? '',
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
      lastMatchKills: 0,
      lastMatchPoints: 0,
      lastMatchNumber: -1,
      teamCreatedAt: r.createdAt ?? '',
      isTied: false,
    };

    existing.matchesPlayed += 1;
    existing.winsCount += r.isWinner ? 1 : 0;
    existing.placementPoints += r.placementPoints;
    existing.killPoints += r.teamKills;
    existing.totalPoints += r.totalPoints;
    existing.avgPoints =
      existing.matchesPlayed > 0
        ? Number((existing.totalPoints / existing.matchesPlayed).toFixed(2))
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
      existing.lastMatchKills = r.teamKills;
      existing.lastMatchPoints = r.totalPoints;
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
    if ((b.lastMatchKills ?? 0) !== (a.lastMatchKills ?? 0)) {
      return (b.lastMatchKills ?? 0) - (a.lastMatchKills ?? 0);
    }
    if ((b.lastMatchPoints ?? 0) !== (a.lastMatchPoints ?? 0)) {
      return (b.lastMatchPoints ?? 0) - (a.lastMatchPoints ?? 0);
    }
    if (b.avgPoints !== a.avgPoints) return b.avgPoints - a.avgPoints;
    if (a.teamCreatedAt && b.teamCreatedAt && a.teamCreatedAt !== b.teamCreatedAt) {
      return a.teamCreatedAt.localeCompare(b.teamCreatedAt);
    }
    const nameDiff = a.teamName.localeCompare(b.teamName);
    if (nameDiff !== 0) return nameDiff;
    return a.teamId.localeCompare(b.teamId);
  });

  return sorted.map((item, idx) => {
    const { lastMatchNumber: _ln, teamCreatedAt: _tc, ...row } = item;
    return {
      ...row,
      rank: idx + 1,
      isTied: false,
    };
  });
}

export function aggregateStandings(
  teams: Team[],
  results: MatchResult[],
): TeamStandingRow[] {
  const current = computeStandingsCore(teams, results);

  const matchNumbers = Array.from(
    new Set(
      results
        .map((r) => r.matchNumber)
        .filter((n) => Number.isFinite(n) && n > 0),
    ),
  ).sort((a, b) => a - b);

  if (matchNumbers.length < 2) {
    return current.map((row) => ({
      ...row,
      previousRank: row.matchesPlayed > 0 ? row.rank : null,
      rankDelta: 0,
    }));
  }

  const latestMatch = matchNumbers[matchNumbers.length - 1];
  const prevResults = results.filter((r) => r.matchNumber < latestMatch);
  const prevActiveTeamIds = new Set(prevResults.map((r) => r.teamId));
  const prevActiveTeams = teams.filter((t) => prevActiveTeamIds.has(t.id));
  const prevStandings = computeStandingsCore(prevActiveTeams, prevResults);

  const prevRankMap = new Map<string, number>();
  for (const prevRow of prevStandings) {
    prevRankMap.set(prevRow.teamId, prevRow.rank);
  }

  return current.map((row) => {
    const previousRank = prevRankMap.get(row.teamId) ?? null;
    if (previousRank === null || row.matchesPlayed === 0) {
      return {
        ...row,
        previousRank,
        rankDelta: null,
      };
    }
    return {
      ...row,
      previousRank,
      rankDelta: previousRank - row.rank,
    };
  });
}

/**
 * Ranks individual MVP players without rank collisions (zero-tie):
 * 1. Total Kills (DESC)
 * 2. Average Kills / Match (DESC)
 * 3. Team Total Points (DESC)
 * 4. Team WWCD / Booyah Wins (DESC)
 * 5. Team Placement Points (DESC)
 * 6. Team Standings Rank (ASC)
 * 7. Matches Played (DESC)
 * 8. Nickname -> Player ID
 */
export function rankMvpPlayers(
  players: Player[],
  standings: TeamStandingRow[] = [],
): RankedPlayer[] {
  const teamStandingMap = new Map<
    string,
    { points: number; wins: number; placementPoints: number; rank: number }
  >();
  for (const row of standings) {
    teamStandingMap.set(row.teamId, {
      points: row.totalPoints,
      wins: row.winsCount,
      placementPoints: row.placementPoints,
      rank: row.rank > 0 ? row.rank : 999,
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
      teamPlacementPoints: teamStat?.placementPoints ?? 0,
      teamRank: teamStat?.rank ?? 999,
    };
  });

  enriched.sort((a, b) => {
    if (b.totalKills !== a.totalKills) return b.totalKills - a.totalKills;
    if (b.avgKills !== a.avgKills) return b.avgKills - a.avgKills;
    if (b.teamPoints !== a.teamPoints) return b.teamPoints - a.teamPoints;
    if (b.teamWins !== a.teamWins) return b.teamWins - a.teamWins;
    if ((b.teamPlacementPoints ?? 0) !== (a.teamPlacementPoints ?? 0)) {
      return (b.teamPlacementPoints ?? 0) - (a.teamPlacementPoints ?? 0);
    }
    if ((a.teamRank ?? 999) !== (b.teamRank ?? 999)) {
      return (a.teamRank ?? 999) - (b.teamRank ?? 999);
    }
    if (b.matchesPlayed !== a.matchesPlayed) return b.matchesPlayed - a.matchesPlayed;
    const nickDiff = a.nickname.localeCompare(b.nickname);
    if (nickDiff !== 0) return nickDiff;
    return a.id.localeCompare(b.id);
  });

  return enriched.map((item, idx) => ({
    ...item,
    mvpRank: idx + 1,
    isTied: false,
  }));
}

export interface MlMvpRow {
  id: string;
  mvpRank: number;
  nickname: string;
  teamId: string;
  teamName: string;
  roleInTeam: string;
  photoUrl?: string | null;
  photoFileId?: string | null;
  mvpCount: number;
  teamWins: number;
  matchesPlayed: number;
  matchLabels: string[];
  lastMvpMatchLabel: string | null;
}

/**
 * Computes Mobile Legends MVP standings from recorded MlBracketMatch.mvpPlayerName awards
 * combined with registered ML roster players.
 */
export function rankMlMvpPlayers(
  players: Player[],
  mlMatches: MlBracketMatch[] = [],
  teams: Team[] = [],
): MlMvpRow[] {
  const teamWinsById = new Map<string, number>();
  const teamWinsByName = new Map<string, number>();
  const teamMatchesById = new Map<string, number>();
  const teamMatchesByName = new Map<string, number>();
  const mvpAwardsByNick = new Map<
    string,
    { displayNick: string; count: number; matchLabels: string[]; hintedTeamName: string }
  >();

  for (const m of mlMatches) {
    if (m.teamAId) {
      teamMatchesById.set(m.teamAId, (teamMatchesById.get(m.teamAId) ?? 0) + 1);
    }
    if (m.teamBId) {
      teamMatchesById.set(m.teamBId, (teamMatchesById.get(m.teamBId) ?? 0) + 1);
    }
    if (m.teamAName) {
      const k = m.teamAName.trim().toLowerCase();
      teamMatchesByName.set(k, (teamMatchesByName.get(k) ?? 0) + 1);
    }
    if (m.teamBName) {
      const k = m.teamBName.trim().toLowerCase();
      teamMatchesByName.set(k, (teamMatchesByName.get(k) ?? 0) + 1);
    }

    if (m.status === 'DONE') {
      if (m.winnerId) {
        teamWinsById.set(m.winnerId, (teamWinsById.get(m.winnerId) ?? 0) + 1);
      }
      if (m.winnerName) {
        const k = m.winnerName.trim().toLowerCase();
        teamWinsByName.set(k, (teamWinsByName.get(k) ?? 0) + 1);
      }
    }

    const rawMvp = (m.mvpPlayerName ?? '').trim();
    if (rawMvp) {
      const key = rawMvp.toLowerCase();
      const existing = mvpAwardsByNick.get(key) ?? {
        displayNick: rawMvp,
        count: 0,
        matchLabels: [],
        hintedTeamName: m.winnerName || m.teamAName || 'Tim MLBB',
      };
      existing.count += 1;
      existing.matchLabels.push(m.matchLabel || m.stage);
      if (m.winnerName) {
        existing.hintedTeamName = m.winnerName;
      }
      mvpAwardsByNick.set(key, existing);
    }
  }

  const teamNameById = new Map<string, string>(teams.map((t) => [t.id, t.name]));
  const mlPlayers = players.filter((p) => p.game === 'ml');
  const seenNicks = new Set<string>();
  const rows: MlMvpRow[] = [];

  for (const p of mlPlayers) {
    const key = p.nickname.trim().toLowerCase();
    seenNicks.add(key);
    const award = mvpAwardsByNick.get(key);
    const resolvedTeamName =
      p.teamName || teamNameById.get(p.teamId) || 'Tim MLBB';
    const teamWins =
      teamWinsById.get(p.teamId) ??
      teamWinsByName.get(resolvedTeamName.trim().toLowerCase()) ??
      0;
    const matchesPlayed = Math.max(
      p.matchesPlayed,
      teamMatchesById.get(p.teamId) ??
        teamMatchesByName.get(resolvedTeamName.trim().toLowerCase()) ??
        0,
    );

    rows.push({
      id: p.id,
      mvpRank: 0,
      nickname: p.nickname,
      teamId: p.teamId,
      teamName: resolvedTeamName,
      roleInTeam: p.roleInTeam || 'Pemain',
      photoUrl: p.photoUrl,
      photoFileId: p.photoFileId,
      mvpCount: award?.count ?? 0,
      teamWins,
      matchesPlayed,
      matchLabels: award?.matchLabels ?? [],
      lastMvpMatchLabel:
        award && award.matchLabels.length > 0
          ? award.matchLabels[award.matchLabels.length - 1]
          : null,
    });
  }

  // Also include Match MVP names entered directly on bracket matches even if not registered in roster yet
  for (const [key, award] of mvpAwardsByNick.entries()) {
    if (seenNicks.has(key)) continue;
    rows.push({
      id: `ml-mvp-${key}`,
      mvpRank: 0,
      nickname: award.displayNick,
      teamId: '',
      teamName: award.hintedTeamName,
      roleInTeam: 'Match MVP',
      photoUrl: null,
      photoFileId: null,
      mvpCount: award.count,
      teamWins: teamWinsByName.get(award.hintedTeamName.trim().toLowerCase()) ?? 0,
      matchesPlayed: award.count,
      matchLabels: award.matchLabels,
      lastMvpMatchLabel: award.matchLabels[award.matchLabels.length - 1] ?? null,
    });
  }

  rows.sort((a, b) => {
    if (b.mvpCount !== a.mvpCount) return b.mvpCount - a.mvpCount;
    if (b.teamWins !== a.teamWins) return b.teamWins - a.teamWins;
    if (b.matchesPlayed !== a.matchesPlayed) return b.matchesPlayed - a.matchesPlayed;
    const nickDiff = a.nickname.localeCompare(b.nickname);
    if (nickDiff !== 0) return nickDiff;
    return a.id.localeCompare(b.id);
  });

  return rows.map((row, idx) => ({
    ...row,
    mvpRank: idx + 1,
  }));
}


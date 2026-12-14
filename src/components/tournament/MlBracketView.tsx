import { Calendar, Trophy } from 'lucide-react';
import type { MlBracketMatch, Team } from '../../types/database.ts';
import { StatusBadge } from '../shared/StatusBadge.tsx';
import { GameLogo } from '../shared/GameLogo.tsx';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';

interface MlBracketViewProps {
  matches: MlBracketMatch[];
  teams: Team[];
}

const STAGE_LABEL: Record<string, string> = {
  GROUP: 'Fase Grup',
  QUARTERFINAL: 'Perempat Final',
  SEMIFINAL: 'Semi Final',
  THIRD_PLACE: 'Perebutan Juara 3',
  FINAL: 'Grand Final',
};

export function MlBracketView({ matches, teams }: MlBracketViewProps) {
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const roundsMap = new Map<number, MlBracketMatch[]>();
  for (const m of matches) {
    const arr = roundsMap.get(m.roundOrder) ?? [];
    arr.push(m);
    roundsMap.set(m.roundOrder, arr);
  }

  const rounds = Array.from(roundsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([roundOrder, list]) => ({
      roundOrder,
      stageTitle: STAGE_LABEL[list[0]?.stage ?? ''] ?? `Babak ${roundOrder}`,
      matches: [...list].sort((a, b) => a.slotIndex - b.slotIndex),
    }));

  const finalWinner = matches.find(
    (m) => m.stage === 'FINAL' && m.status === 'DONE' && m.winnerName,
  );

  return (
    <div className="bg-white rounded-3xl p-6 border border-[#E2E7EF] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <GameLogo game="ml" size="lg" />
          <div>
            <h2 className="text-base font-display font-bold text-[#12161F]">
              Sket & Bagan Turnamen Mobile Legends
            </h2>
            <p className="text-xs text-[#64748B]">
              Progres pertandingan real-time dengan kelolosan otomatis ke babak berikutnya
            </p>
          </div>
        </div>

        {finalWinner && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1D4ED8] text-white border border-[#FBBF24]/50 text-xs font-bold whitespace-nowrap">
            <Trophy className="w-4 h-4 text-[#FBBF24]" />
            <span>Juara Season: {finalWinner.winnerName}</span>
          </div>
        )}
      </div>

      {rounds.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#64748B] bg-[#F8FAFC] rounded-2xl border border-dashed border-[#CBD5E1]">
          Sket pertandingan Mobile Legends belum disusun oleh Panitia ML.
        </div>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="flex items-stretch gap-6 min-w-max">
            {rounds.map((round) => (
              <div
                key={round.roundOrder}
                className="w-72 flex flex-col gap-4 shrink-0"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-display font-bold text-[#1D4ED8]">
                    {round.stageTitle}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#64748B]">
                    {round.matches.length} Match
                  </span>
                </div>

                <div className="flex-1 flex flex-col justify-around gap-4">
                  {round.matches.map((match) => {
                    const teamA = match.teamAId ? teamMap.get(match.teamAId) : undefined;
                    const teamB = match.teamBId ? teamMap.get(match.teamBId) : undefined;
                    const aWon =
                      match.status === 'DONE' &&
                      ((match.winnerId && match.winnerId === match.teamAId) ||
                        match.scoreA > match.scoreB);
                    const bWon =
                      match.status === 'DONE' &&
                      ((match.winnerId && match.winnerId === match.teamBId) ||
                        match.scoreB > match.scoreA);

                    return (
                      <div
                        key={match.id}
                        className="rounded-2xl border border-[#E2E7EF] bg-[#F8FAFC] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#12161F] truncate">
                            {match.matchLabel} · BO{match.bestOf}
                          </span>
                          <StatusBadge status={match.status} />
                        </div>

                        <div className="space-y-1.5">
                          {/* Team A */}
                          <div
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                              aWon
                                ? 'bg-[#DBEAFE] border-[#93C5FD]'
                                : 'bg-white border-[#E2E7EF]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <TeamAvatar
                                name={match.teamAName}
                                shortTag={teamA?.shortTag}
                                crestUrl={teamA?.crestUrl}
                                size="sm"
                              />
                              <span
                                className={`text-xs truncate ${
                                  aWon
                                    ? 'font-bold text-[#1E3A8A]'
                                    : 'font-semibold text-[#12161F]'
                                }`}
                              >
                                {match.teamAName}
                              </span>
                            </div>
                            <span className="font-mono-tabular text-sm font-extrabold text-[#12161F] shrink-0">
                              {match.scoreA}
                            </span>
                          </div>

                          {/* Team B */}
                          <div
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                              bWon
                                ? 'bg-[#DBEAFE] border-[#93C5FD]'
                                : 'bg-white border-[#E2E7EF]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <TeamAvatar
                                name={match.teamBName}
                                shortTag={teamB?.shortTag}
                                crestUrl={teamB?.crestUrl}
                                size="sm"
                              />
                              <span
                                className={`text-xs truncate ${
                                  bWon
                                    ? 'font-bold text-[#1E3A8A]'
                                    : 'font-semibold text-[#12161F]'
                                }`}
                              >
                                {match.teamBName}
                              </span>
                            </div>
                            <span className="font-mono-tabular text-sm font-extrabold text-[#12161F] shrink-0">
                              {match.scoreB}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B] pt-0.5">
                          <span className="inline-flex items-center gap-1 truncate">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span className="truncate">{match.scheduleTime}</span>
                          </span>
                          {match.mvpPlayerName && (
                            <span className="font-semibold text-[#B45309] truncate">
                              MVP: {match.mvpPlayerName}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

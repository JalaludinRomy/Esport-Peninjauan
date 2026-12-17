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
    <div className="bg-white dark:bg-[#121826] rounded-3xl p-6 border border-[#E6EAF2] dark:border-[#1F273B] shadow-[0_6px_24px_rgba(18,22,31,0.04)] space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <GameLogo game="ml" size="lg" />
          <div>
            <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              Sket & Bagan Turnamen Mobile Legends
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Progres pertandingan real-time dengan kelolosan otomatis ke babak berikutnya
            </p>
          </div>
        </div>

        {finalWinner ? (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full ep-btn-gradient text-white border border-white/25 text-xs font-bold whitespace-nowrap shadow-sm">
            <Trophy className="w-4 h-4 text-[#50F020]" />
            <span>Juara Season: {finalWinner.winnerName}</span>
          </div>
        ) : rounds.length === 0 ? (
          <span className="px-3.5 py-1.5 rounded-full bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
            Belum ada match terisi · Struktur bracket tetap
          </span>
        ) : null}
      </div>

      {rounds.length === 0 ? (
        <div className="h-[460px] min-h-[460px] max-h-[460px] overflow-x-auto overflow-y-auto pb-2">
          <div className="flex items-stretch gap-6 min-w-max">
            {[
              {
                title: 'Perempat Final',
                slots: ['QF 1', 'QF 2', 'QF 3', 'QF 4'],
              },
              {
                title: 'Semi Final',
                slots: ['SF 1', 'SF 2'],
              },
              {
                title: 'Grand Final',
                slots: ['Final'],
              },
            ].map((col) => (
              <div
                key={col.title}
                className="w-72 flex flex-col gap-4 shrink-0"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-display font-bold text-[#8652F0] dark:text-[#20D8CF]">
                    {col.title}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
                    {col.slots.length} Match
                  </span>
                </div>

                <div className="flex-1 flex flex-col justify-around gap-4">
                  {col.slots.map((slotLabel) => (
                    <div
                      key={slotLabel}
                      className="rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA] dark:bg-[#1B2336] p-3.5 space-y-2.5 opacity-80"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                          {slotLabel} · BO3
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#E6EAF2] dark:bg-[#121826] text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                          MENUNGGU
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {['Tim A (TBD)', 'Tim B (TBD)'].map((placeholderTeam) => (
                          <div
                            key={placeholderTeam}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border bg-white dark:bg-[#121826] border-[#E6EAF2] dark:border-[#1F273B]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-7 h-7 rounded-lg bg-[#F4F5FA] dark:bg-[#1B2336] border border-[#E6EAF2] dark:border-[#1F273B] shrink-0" />
                              <span className="text-xs font-medium text-[#94A3B8] dark:text-[#64748B] truncate">
                                {placeholderTeam}
                              </span>
                            </div>
                            <span className="font-mono-tabular text-sm font-bold text-[#94A3B8] dark:text-[#64748B] shrink-0">
                              0
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8] dark:text-[#64748B] pt-0.5">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span className="truncate">Menunggu jadwal</span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="h-[460px] min-h-[460px] max-h-[460px] overflow-x-auto overflow-y-auto pb-2">
          <div className="flex items-stretch gap-6 min-w-max">
            {rounds.map((round) => (
              <div
                key={round.roundOrder}
                className="w-72 flex flex-col gap-4 shrink-0"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-display font-bold text-[#8652F0] dark:text-[#20D8CF]">
                    {round.stageTitle}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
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
                        className="rounded-2xl border border-[#E6EAF2] dark:border-[#1F273B] bg-[#F4F5FA] dark:bg-[#1B2336] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                            {match.matchLabel} · BO{match.bestOf}
                          </span>
                          <StatusBadge status={match.status} />
                        </div>

                        <div className="space-y-1.5">
                          <div
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                              aWon
                                ? 'bg-[#00B878]/12 dark:bg-[#00B878]/20 border-[#00B878]/45 dark:border-[#00B878]/50'
                                : 'bg-white dark:bg-[#121826] border-[#E6EAF2] dark:border-[#1F273B]'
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
                                title={match.teamAName}
                                className={`text-xs truncate ${
                                  aWon
                                    ? 'font-bold text-[#008C5B] dark:text-[#4ADE80]'
                                    : 'font-semibold text-[#12161F] dark:text-[#F1F5F9]'
                                }`}
                              >
                                {match.teamAName}
                              </span>
                            </div>
                            <span className="font-mono-tabular text-sm font-extrabold text-[#12161F] dark:text-[#F1F5F9] shrink-0">
                              {match.scoreA}
                            </span>
                          </div>

                          <div
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                              bWon
                                ? 'bg-[#00B878]/12 dark:bg-[#00B878]/20 border-[#00B878]/45 dark:border-[#00B878]/50'
                                : 'bg-white dark:bg-[#121826] border-[#E6EAF2] dark:border-[#1F273B]'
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
                                title={match.teamBName}
                                className={`text-xs truncate ${
                                  bWon
                                    ? 'font-bold text-[#008C5B] dark:text-[#4ADE80]'
                                    : 'font-semibold text-[#12161F] dark:text-[#F1F5F9]'
                                }`}
                              >
                                {match.teamBName}
                              </span>
                            </div>
                            <span className="font-mono-tabular text-sm font-extrabold text-[#12161F] dark:text-[#F1F5F9] shrink-0">
                              {match.scoreB}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8] pt-0.5">
                          <span className="inline-flex items-center gap-1 truncate">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span className="truncate">{match.scheduleTime}</span>
                          </span>
                          {match.mvpPlayerName && (
                            <span className="font-semibold text-[#8652F0] dark:text-[#C4B5FD] truncate">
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

import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  ChevronDown,
  Crosshair,
  FileText,
  Megaphone,
  Pin,
  Plus,
  Share2,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import type { GameSlug, PostCategory, Season } from '../types/database.ts';
import { GAME_META, GAME_THEME } from '../lib/assets.ts';
import { parseTimestampMillis } from '../lib/date.ts';
import { aggregateStandings } from '../lib/scoring.ts';
import { fetchCachedImageUrl } from '../lib/storage.ts';
import {
  useActivityFeedRealtime,
  useMatchResultsRealtime,
  useMlBracketsRealtime,
  usePlayersRealtime,
  usePostsRealtime,
  useTeamsRealtime,
} from '../lib/tournamentHooks.ts';
import { RightActivitySidebar } from '../components/layout/RightActivitySidebar.tsx';
import { FilePreviewModal } from '../components/shared/FilePreviewModal.tsx';
import { GameLogo } from '../components/shared/GameLogo.tsx';
import { PlayerAvatar } from '../components/shared/PlayerAvatar.tsx';
import { LeaderboardTable } from '../components/tournament/LeaderboardTable.tsx';
import { MlBracketView } from '../components/tournament/MlBracketView.tsx';

interface PublicHomeProps {
  seasons: Season[];
  seasonsLoadError?: string | null;
  activeGame: GameSlug;
  isAuthorized: boolean;
  onSelectGame: (game: GameSlug) => void;
  onOpenInputAction: () => void;
}

const POST_CATEGORY_STYLE: Record<PostCategory, { label: string; badge: string }> = {
  PENGUMUMAN: {
    label: 'Pengumuman',
    badge: 'bg-[#FEF3C7] dark:bg-amber-500/20 text-[#92400E] dark:text-amber-300',
  },
  JADWAL: {
    label: 'Jadwal Match',
    badge: 'bg-[#DBEAFE] dark:bg-[#1D4ED8]/25 text-[#1E40AF] dark:text-[#93C5FD]',
  },
  HASIL: {
    label: 'Rekap Hasil',
    badge: 'bg-[#FFEDD5] dark:bg-orange-500/20 text-[#9A3412] dark:text-orange-300',
  },
  ATURAN: {
    label: 'Regulasi',
    badge: 'bg-[#F1F4F8] dark:bg-[#1A2430] text-[#12161F] dark:text-[#E2E8F0]',
  },
};

function PostCoverImage({
  title,
  coverImageUrl,
  coverFileId,
}: {
  title: string;
  coverImageUrl?: string | null;
  coverFileId?: string | null;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(coverImageUrl ?? null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    if (coverImageUrl) {
      setResolvedUrl(coverImageUrl);
      return;
    }
    if (!coverFileId) {
      setResolvedUrl(null);
      return;
    }
    let active = true;
    fetchCachedImageUrl(coverFileId)
      .then((url) => {
        if (active) setResolvedUrl(url);
      })
      .catch(() => {
        if (active) setResolvedUrl(null);
      });
    return () => {
      active = false;
    };
  }, [coverImageUrl, coverFileId]);

  if (!resolvedUrl || imgError) return null;

  return (
    <div className="rounded-2xl overflow-hidden aspect-[16/9] bg-[#F4F6F5] dark:bg-[#1A2430] border border-[#E6EBE8] dark:border-[#243242]">
      <img
        src={resolvedUrl}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}

export function PublicHome({
  seasons,
  seasonsLoadError,
  activeGame,
  isAuthorized,
  onSelectGame,
  onOpenInputAction,
}: PublicHomeProps) {
  const activeSeason = useMemo(
    () => seasons.find((s) => s.status === 'ACTIVE') ?? seasons[0] ?? null,
    [seasons],
  );
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const currentSeason = useMemo(() => {
    if (selectedSeasonId) {
      return seasons.find((s) => s.id === selectedSeasonId) ?? activeSeason;
    }
    return activeSeason;
  }, [seasons, selectedSeasonId, activeSeason]);

  const seasonId = currentSeason?.id ?? null;

  const { data: teams = [] } = useTeamsRealtime(seasonId, activeGame);
  const { data: allSeasonTeams = [] } = useTeamsRealtime(seasonId);
  const { data: players = [] } = usePlayersRealtime(seasonId, activeGame);
  const { data: posts = [] } = usePostsRealtime(seasonId);
  const { data: pubgmResults = [] } = useMatchResultsRealtime(
    activeGame === 'pubgm' ? seasonId : null,
    'pubgm',
  );
  const { data: ffResults = [] } = useMatchResultsRealtime(
    activeGame === 'ff' ? seasonId : null,
    'ff',
  );
  const { data: mlMatches = [] } = useMlBracketsRealtime(
    activeGame === 'ml' ? seasonId : null,
  );
  const { data: feedItems = [] } = useActivityFeedRealtime(seasonId);

  const gameMeta = GAME_META[activeGame];
  const gameTheme = GAME_THEME[activeGame];
  const brResults = activeGame === 'pubgm' ? pubgmResults : ffResults;

  const standings = useMemo(() => {
    if (activeGame === 'ml') return [];
    return aggregateStandings(teams, brResults);
  }, [activeGame, teams, brResults]);

  const topMvpPlayers = useMemo(
    () => [...players].sort((a, b) => b.totalKills - a.totalKills),
    [players],
  );

  const mlLiveOrDoneWinner = useMemo(() => {
    const finalDone = mlMatches.find(
      (m) => m.stage === 'FINAL' && m.status === 'DONE' && m.winnerName,
    );
    if (finalDone) return finalDone;
    return mlMatches.find((m) => m.mvpPlayerName) ?? mlMatches[0] ?? null;
  }, [mlMatches]);

  const handleSharePage = async () => {
    const shareTitle = currentSeason
      ? `${currentSeason.name} — Esport Peninjauan`
      : 'Esport Peninjauan — Klasemen Turnamen Live';
    const shareText = currentSeason
      ? `Pantau klasemen real-time, bracket, dan MVP ${currentSeason.name} (${gameMeta.name}) di Esport Peninjauan.`
      : 'Platform klasemen turnamen Esports PUBG Mobile, Mobile Legends, dan Free Fire.';
    const shareUrl = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy if user cancels or share fails
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setShareCopied(false);
    }
  };

  const filteredFeed = useMemo(
    () =>
      feedItems.filter(
        (item) => item.game === activeGame || item.game === 'all',
      ),
    [feedItems, activeGame],
  );

  const visiblePosts = useMemo(() => {
    return [...posts].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const aMatch = a.game === activeGame || a.game === 'all';
      const bMatch = b.game === activeGame || b.game === 'all';
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
      const ta = parseTimestampMillis(a.createdAt);
      const tb = parseTimestampMillis(b.createdAt);
      return tb - ta;
    });
  }, [posts, activeGame]);

  const leaderName =
    activeGame === 'ml'
      ? mlLiveOrDoneWinner?.winnerName ?? mlLiveOrDoneWinner?.teamAName ?? 'Belum Ada'
      : standings[0]?.teamName ?? 'Belum Ada';

  const leaderPointsLabel =
    activeGame === 'ml'
      ? mlLiveOrDoneWinner?.winnerName
        ? 'Juara Bracket'
        : `${mlMatches.filter((m) => m.status === 'LIVE').length} Match Live`
      : standings[0]
        ? `${standings[0].totalPoints} Poin · ${standings[0].winsCount} ${gameMeta.winLabel}`
        : 'Menunggu Skor';

  return (
    <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pb-14 pt-3 space-y-6">
      {/* Sub-header Title & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] flex-wrap">
            <span>
              {currentSeason?.status === 'ARCHIVED'
                ? 'Arsip Season'
                : 'Season Aktif'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#12161F] dark:text-[#F1F5F9]">
              <GameLogo game={activeGame} size="xs" className="rounded" />
              {gameMeta.name}
            </span>
            {currentSeason && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {currentSeason.startDate} s/d {currentSeason.endDate}
                </span>
              </>
            )}
          </div>
          <h1 className="text-2xl sm:text-4xl font-display font-extrabold tracking-tight text-[#12161F] dark:text-[#F1F5F9] text-balance">
            {currentSeason ? currentSeason.name : 'Esport Peninjauan'}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Mobile Game Switcher */}
          <div className="flex md:hidden items-center gap-1 p-1 bg-white dark:bg-[#131C26] rounded-full border border-[#E2E7EF] dark:border-[#243242]">
            {(['pubgm', 'ml', 'ff'] as GameSlug[]).map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => onSelectGame(slug)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${
                  activeGame === slug
                    ? GAME_THEME[slug].activePill
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                <GameLogo game={slug} size="xs" className="rounded" />
                <span>{GAME_META[slug].shortName}</span>
              </button>
            ))}
          </div>

          {/* Archive Season Dropdown */}
          {seasons.length > 0 && (
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Pilih Season"
                value={currentSeason?.id ?? ''}
                onChange={(e) => setSelectedSeasonId(e.target.value)}
                className="appearance-none pl-9 pr-9 py-2.5 rounded-full bg-white dark:bg-[#131C26] border border-[#E2E7EF] dark:border-[#243242] hover:border-[#CBD5E1] dark:hover:border-[#334155] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer"
              >
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    Season {s.seasonNumber} ({s.status === 'ACTIVE' ? 'Aktif' : 'Arsip'})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          {currentSeason?.skFileId && (
            <button
              type="button"
              onClick={() => setPreviewFileId(currentSeason.skFileId!)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white dark:bg-[#131C26] hover:bg-[#F8FAFC] dark:hover:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
              <span>SK Panitia</span>
            </button>
          )}

          {!isAuthorized && (
            <button
              type="button"
              onClick={() => void handleSharePage()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white dark:bg-[#131C26] hover:bg-[#F8FAFC] dark:hover:bg-[#1A2430] border border-[#E2E7EF] dark:border-[#243242] text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {shareCopied ? (
                <Check className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-[#EA580C]" />
              )}
              <span>{shareCopied ? 'Link Tersalin' : 'Bagikan Link'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenInputAction}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>{isAuthorized ? 'Input Data' : 'Portal Panitia'}</span>
          </button>
        </div>
      </div>

      {/* Empty State if no seasons created yet */}
      {seasons.length === 0 ? (
        <div className="bg-white dark:bg-[#131C26] rounded-3xl p-10 border border-[#E2E7EF] dark:border-[#243242] text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] dark:bg-amber-500/20 text-[#92400E] dark:text-amber-300 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="text-lg font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
              {seasonsLoadError
                ? 'Database Turnamen Sedang Disiapkan'
                : 'Belum Ada Season Turnamen Aktif'}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              {seasonsLoadError
                ? 'Koneksi ke database sedang menunggu konfigurasi tabel SQL di Supabase. Silakan masuk sebagai Admin untuk menjalankan Skema SQL dan menguji koneksi.'
                : 'Admin belum mengaktifkan Season turnamen di platform ini. Silakan login sebagai Admin atau Panitia untuk membuat Season baru dan mempublikasikan jadwal serta klasemen.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenInputAction}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#12161F] hover:bg-[#1E293B] text-[#F2A900] text-xs font-bold cursor-pointer"
          >
            {isAuthorized ? 'Buka Panel Admin / Panitia' : 'Login Admin / Panitia'}
          </button>
        </div>
      ) : (
        <>
          {/* Informasi Turnamen Summary Strip */}
          {currentSeason && (
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-[#131C26] rounded-3xl p-5 border border-[#E2E7EF] dark:border-[#243242] flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] dark:bg-amber-500/20 text-[#B45309] dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Total Prize Pool
                  </p>
                  <p className="text-sm font-display font-bold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] truncate">
                    {currentSeason.prizePool}
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-[#131C26] rounded-3xl p-5 border border-[#E2E7EF] dark:border-[#243242] flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-[#DBEAFE] dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Periode Turnamen
                  </p>
                  <p className="text-sm font-display font-bold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] truncate">
                    {currentSeason.startDate} — {currentSeason.endDate}
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-[#131C26] rounded-3xl p-5 border border-[#E2E7EF] dark:border-[#243242] flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-[#FFEDD5] dark:bg-orange-500/20 text-[#EA580C] dark:text-orange-300 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Tim {gameMeta.shortName}
                  </p>
                  <p className="text-sm font-display font-bold font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] truncate">
                    {teams.length} / {currentSeason.maxTeamsPerGame} Slot Terisi
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-[#131C26] rounded-3xl p-5 border border-[#E2E7EF] dark:border-[#243242] flex items-center gap-3.5">
                <GameLogo game={activeGame} size="lg" className="rounded-xl" />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                    Format {gameMeta.shortName}
                  </p>
                  <p className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                    {activeGame === 'ml'
                      ? 'Eliminasi Bracket (BO3/BO5)'
                      : `Klasemen Poin (${gameMeta.winLabel})`}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* MVP & Postingan Admin + Sidebar Aktivitas */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-8 space-y-5">
              {/* Sorotan MVP & Foto Player Grid */}
              {topMvpPlayers.length > 0 && (
                <div
                  className={`bg-white dark:bg-[#131C26] rounded-3xl p-6 border ${gameTheme.borderAccent} space-y-4`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <GameLogo game={activeGame} size="lg" />
                      <div className="min-w-0">
                        <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                          Kandidat MVP & Foto Roster — {gameMeta.name}
                        </h2>
                        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                          {activeGame === 'ml'
                            ? 'Pemain kunci dan MVP pertandingan pada Bracket Mobile Legends'
                            : 'Top pemain berdasarkan akumulasi eliminasi real-time Season ini'}
                        </p>
                      </div>
                    </div>
                    <Award className="w-5 h-5 text-[#F2A900] shrink-0" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {topMvpPlayers.slice(0, 4).map((player, idx) => {
                      const isMlMatchMvp =
                        activeGame === 'ml' &&
                        mlLiveOrDoneWinner?.mvpPlayerName &&
                        player.nickname.toLowerCase() ===
                          mlLiveOrDoneWinner.mvpPlayerName.toLowerCase();
                      const isHighlight = idx === 0 || isMlMatchMvp;
                      return (
                        <div
                          key={player.id}
                          className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
                            isHighlight
                              ? `${gameTheme.borderAccent} bg-[#F8FAFC] dark:bg-[#1A2430]`
                              : 'bg-[#F8FAFC] dark:bg-[#1A2430] border-[#E2E7EF] dark:border-[#243242]'
                          }`}
                        >
                          <PlayerAvatar
                            nickname={player.nickname}
                            photoUrl={player.photoUrl}
                            photoFileId={player.photoFileId}
                            size="lg"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-tabular shrink-0 ${
                                  isHighlight
                                    ? gameTheme.activePill
                                    : 'bg-[#E2E8F0] dark:bg-[#243242] text-[#475569] dark:text-[#CBD5E1]'
                                }`}
                              >
                                {isMlMatchMvp ? 'MVP' : `#${idx + 1}`}
                              </span>
                              <p
                                title={player.nickname}
                                className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                              >
                                {player.nickname}
                              </p>
                            </div>
                            <p
                              title={player.teamName}
                              className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate"
                            >
                              {player.teamName}
                            </p>
                            <div className="flex items-center justify-between text-[11px] font-medium pt-0.5">
                              <span className="text-[#1D4ED8] dark:text-[#60A5FA] truncate">
                                {player.roleInTeam}
                              </span>
                              {activeGame !== 'ml' && (
                                <span className="inline-flex items-center gap-1 font-mono-tabular font-bold text-[#EA580C] shrink-0">
                                  <Crosshair className="w-3 h-3" />
                                  {player.totalKills} Kills
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Postingan & Informasi Resmi Admin */}
              <div className="bg-white dark:bg-[#131C26] rounded-3xl p-6 border border-[#E2E7EF] dark:border-[#243242] space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9]">
                      Postingan & Informasi Turnamen Resmi
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Pengumuman jadwal pertandingan, aturan room, dan berita terbaru dari Admin
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-[#FFEDD5] dark:bg-orange-500/20 text-[#EA580C] dark:text-orange-300 flex items-center justify-center shrink-0">
                    <Megaphone className="w-4 h-4" />
                  </div>
                </div>

                {visiblePosts.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#64748B] dark:text-[#94A3B8] bg-[#F8FAFC] dark:bg-[#1A2430] rounded-2xl">
                    Belum ada postingan pengumuman untuk Season ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[680px] overflow-y-auto pr-1">
                    {visiblePosts.map((post) => {
                      const catStyle = POST_CATEGORY_STYLE[post.category];
                      return (
                        <article
                          key={post.id}
                          className="rounded-2xl border border-[#E2E7EF] dark:border-[#243242] bg-[#F8FAFC] dark:bg-[#1A2430] p-4 flex flex-col justify-between gap-3.5"
                        >
                          <div className="space-y-3 min-w-0">
                            <PostCoverImage
                              title={post.title}
                              coverImageUrl={post.coverImageUrl}
                              coverFileId={post.coverFileId}
                            />

                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${catStyle.badge}`}
                              >
                                {catStyle.label}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                                {post.game !== 'all' && (
                                  <GameLogo game={post.game} size="xs" className="rounded" />
                                )}
                                {post.game === 'all'
                                  ? 'Semua Divisi'
                                  : GAME_META[post.game].shortName}
                              </span>
                              {post.pinned && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                  <Pin className="w-2.5 h-2.5" />
                                  Penting
                                </span>
                              )}
                            </div>

                            <h3
                              title={post.title}
                              className="text-sm font-display font-bold text-[#12161F] dark:text-[#F1F5F9] leading-snug line-clamp-2"
                            >
                              {post.title}
                            </h3>

                            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed whitespace-pre-line max-h-32 overflow-y-auto pr-1">
                              {post.content}
                            </p>
                          </div>

                          <div className="pt-3 border-t border-[#E2E7EF] dark:border-[#243242] flex items-center justify-between text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            <span className="font-semibold text-[#12161F] dark:text-[#F1F5F9] truncate">
                              {post.authorName}
                            </span>
                            <span className="font-mono-tabular shrink-0">
                              {post.createdAt
                                ? new Date(post.createdAt).toLocaleDateString('id-ID', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })
                                : 'Terbaru'}
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Activity Sidebar */}
            <div className="xl:col-span-4">
              <RightActivitySidebar
                season={currentSeason}
                feedItems={filteredFeed.length > 0 ? filteredFeed : feedItems}
                totalTeams={allSeasonTeams.length}
                leaderName={leaderName}
                leaderPointsLabel={leaderPointsLabel}
                onPreviewSk={(fileId) => setPreviewFileId(fileId)}
              />
            </div>
          </section>

          {/* Full-Width Live Standings or Interactive Bracket */}
          <section>
            {activeGame === 'ml' ? (
              <MlBracketView matches={mlMatches} teams={teams} />
            ) : (
              <LeaderboardTable
                game={activeGame}
                standings={standings}
                players={players}
                winLabel={gameMeta.winLabel}
              />
            )}
          </section>
        </>
      )}

      <FilePreviewModal
        fileId={previewFileId}
        onClose={() => setPreviewFileId(null)}
      />
    </main>
  );
}

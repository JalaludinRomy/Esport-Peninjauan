import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock3,
  Columns2,
  Download,
  Eye,
  FileWarning,
  ImagePlus,
  MoreHorizontal,
  Plus,
  Search,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { GameSlug, Player, Team } from '../../types/database.ts';
import { GAME_META } from '../../lib/assets.ts';
import { isGoogleDriveFileId } from '../../lib/googleDrive.ts';
import { PlayerAvatar } from '../shared/PlayerAvatar.tsx';
import { TeamAvatar } from '../shared/TeamAvatar.tsx';

type DocFilterKey = 'ALL' | 'VERIFIED' | 'PENDING_FILE' | 'NO_FILE';
type DirectoryViewMode = 'teams' | 'players' | 'split';
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

interface TeamRosterDirectoryProps {
  game: GameSlug;
  seasonName: string;
  teams: Team[];
  players: Player[];
  updatingPlayerPhotoId: string | null;
  updatingPlayerTeamId?: string | null;
  addingPlayer?: boolean;
  uploadingTeamDocId: string | null;
  uploadingTeamLogoId?: string | null;
  bulkApproving: boolean;
  onOpenRegisterModal: () => void;
  onDeleteTeam: (teamId: string) => void | Promise<void>;
  onUpdatePlayerPhoto: (player: Player, file: File | undefined) => void | Promise<void>;
  onAddPlayer?: (input: {
    teamId: string;
    nickname: string;
    inGameId: string;
    roleInTeam: string;
    photoFile?: File;
  }) => void | boolean | Promise<void | boolean>;
  onChangePlayerTeam?: (player: Player, nextTeamId: string) => void | Promise<void>;
  onUpdateTeamLogo?: (team: Team, file: File | undefined) => void | Promise<void>;
  onPreviewFile: (fileId: string) => void;
  onToggleTeamStatus: (team: Team, nextStatus: 'VERIFIED' | 'PENDING') => void | Promise<void>;
  onReuploadTeamDoc: (team: Team, file: File | undefined) => void | Promise<void>;
  onBulkApproveTeams: (teamIds: string[]) => void | Promise<void>;
}

/** Neutralizes spreadsheet formula injection before RFC-4180 CSV quoting. */
function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function getTeamDocState(team: Team): Exclude<DocFilterKey, 'ALL'> {
  if (!team.docFileId) return 'NO_FILE';
  if (team.status === 'VERIFIED') return 'VERIFIED';
  return 'PENDING_FILE';
}

function getDocFormatLabel(team: Team): string {
  if (team.docMimeType === 'application/pdf') return 'PDF';
  if (team.docMimeType === 'image/png') return 'PNG';
  return 'JPG';
}

function getTargetRosterSize(game: GameSlug): number {
  return game === 'ml' ? 5 : 4;
}

export function TeamRosterDirectory({
  game,
  seasonName,
  teams,
  players,
  updatingPlayerPhotoId,
  updatingPlayerTeamId = null,
  addingPlayer = false,
  uploadingTeamDocId,
  uploadingTeamLogoId = null,
  bulkApproving,
  onOpenRegisterModal,
  onDeleteTeam,
  onUpdatePlayerPhoto,
  onAddPlayer,
  onChangePlayerTeam,
  onUpdateTeamLogo,
  onPreviewFile,
  onToggleTeamStatus,
  onReuploadTeamDoc,
  onBulkApproveTeams,
}: TeamRosterDirectoryProps) {
  const [viewMode, setViewMode] = useState<DirectoryViewMode>('teams');
  const [search, setSearch] = useState('');
  const [docFilter, setDocFilter] = useState<DocFilterKey>('ALL');
  const [playerTeamFilter, setPlayerTeamFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState<number>(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openMenuTeamId, setOpenMenuTeamId] = useState<string | null>(null);
  const [showAddPlayerForm, setShowAddPlayerForm] = useState(false);
  const [newPlayerTeamId, setNewPlayerTeamId] = useState('');
  const [newPlayerNickname, setNewPlayerNickname] = useState('');
  const [newPlayerInGameId, setNewPlayerInGameId] = useState('');
  const [newPlayerRole, setNewPlayerRole] = useState<string>(GAME_META[game].roles[0] ?? 'Player');
  const [newPlayerPhotoFile, setNewPlayerPhotoFile] = useState<File | undefined>(undefined);
  const [newPlayerPhotoPreview, setNewPlayerPhotoPreview] = useState<string | null>(null);

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const logoInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setNewPlayerRole(GAME_META[game].roles[0] ?? 'Player');
    setNewPlayerTeamId((prev) => {
      if (teams.some((t) => t.id === prev)) return prev;
      return teams[0]?.id ?? '';
    });
  }, [game, teams]);

  useEffect(() => {
    if (!newPlayerPhotoFile) {
      setNewPlayerPhotoPreview(null);
      return;
    }
    const objUrl = URL.createObjectURL(newPlayerPhotoFile);
    setNewPlayerPhotoPreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [newPlayerPhotoFile]);

  const handleSubmitNewPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddPlayer) return;
    const resolvedTeamId =
      newPlayerTeamId || (playerTeamFilter !== 'ALL' ? playerTeamFilter : teams[0]?.id ?? '');
    if (!resolvedTeamId || newPlayerNickname.trim().length < 2) return;
    const result = await onAddPlayer({
      teamId: resolvedTeamId,
      nickname: newPlayerNickname.trim(),
      inGameId: newPlayerInGameId.trim(),
      roleInTeam: newPlayerRole || GAME_META[game].roles[0] || 'Player',
      photoFile: newPlayerPhotoFile,
    });
    if (result !== false) {
      setNewPlayerNickname('');
      setNewPlayerInGameId('');
      setNewPlayerPhotoFile(undefined);
      setShowAddPlayerForm(false);
    }
  };

  const targetRosterSize = getTargetRosterSize(game);

  const playersByTeam = useMemo(() => {
    const map = new Map<string, Player[]>();
    for (const p of players) {
      const list = map.get(p.teamId);
      if (list) list.push(p);
      else map.set(p.teamId, [p]);
    }
    return map;
  }, [players]);

  const counts = useMemo(() => {
    let verified = 0;
    let pendingFile = 0;
    let noFile = 0;
    for (const t of teams) {
      const state = getTeamDocState(t);
      if (state === 'VERIFIED') verified += 1;
      else if (state === 'PENDING_FILE') pendingFile += 1;
      else noFile += 1;
    }
    return { all: teams.length, verified, pendingFile, noFile };
  }, [teams]);

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teams.filter((t) => {
      const state = getTeamDocState(t);
      if (docFilter !== 'ALL' && state !== docFilter) return false;
      if (!q) return true;
      if (
        t.name.toLowerCase().includes(q) ||
        t.shortTag.toLowerCase().includes(q)
      ) {
        return true;
      }
      const roster = playersByTeam.get(t.id) ?? [];
      if (roster.some((p) => p.nickname.toLowerCase().includes(q) || p.inGameId.toLowerCase().includes(q))) {
        return true;
      }
      return t.playerNames.some((n) => n.toLowerCase().includes(q));
    });
  }, [teams, docFilter, search, playersByTeam]);

  const totalPages = Math.max(1, Math.ceil(filteredTeams.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [game, docFilter, search, rowsPerPage]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  // Keep selectedIds pruned to teams that are still eligible pending-with-file
  useEffect(() => {
    setSelectedIds((prev) =>
      prev.filter((id) => {
        const found = teams.find((t) => t.id === id);
        return Boolean(found && found.docFileId && found.status !== 'VERIFIED');
      }),
    );
  }, [teams]);

  // Close dropdown menu when clicking outside
  useEffect(() => {
    if (!openMenuTeamId) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenuTeamId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenuTeamId]);

  const pagedTeams = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredTeams.slice(start, start + rowsPerPage);
  }, [filteredTeams, safePage, rowsPerPage]);

  const approvableAllIds = useMemo(
    () =>
      teams
        .filter((t) => Boolean(t.docFileId) && t.status !== 'VERIFIED')
        .map((t) => t.id),
    [teams],
  );

  const effectiveBulkIds =
    selectedIds.length > 0 ? selectedIds : approvableAllIds;

  const toggleSelection = (teamId: string) => {
    setSelectedIds((prev) =>
      prev.includes(teamId)
        ? prev.filter((id) => id !== teamId)
        : [...prev, teamId],
    );
  };

  const handleTriggerUpload = (teamId: string) => {
    fileInputRefs.current[teamId]?.click();
  };

  const handleTriggerLogoUpload = (teamId: string) => {
    logoInputRefs.current[teamId]?.click();
  };

  const teamById = useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (playerTeamFilter !== 'ALL' && p.teamId !== playerTeamFilter) return false;
      if (!q) return true;
      return (
        p.nickname.toLowerCase().includes(q) ||
        p.inGameId.toLowerCase().includes(q) ||
        p.roleInTeam.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q)
      );
    });
  }, [players, playerTeamFilter, search]);

  const handleExportPlayersCsv = () => {
    const headers = ['No', 'Nickname', 'ID Game', 'Role', 'Nama Tim', 'Tag', 'Match', 'Total Kills'];
    const rows = filteredPlayers.map((p, idx) => {
      const team = teamById.get(p.teamId);
      return [
        idx + 1,
        p.nickname,
        p.inGameId,
        p.roleInTeam,
        team?.name ?? p.teamName,
        team?.shortTag ?? '',
        p.matchesPlayed,
        p.totalKills,
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = ['\uFEFF' + headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = seasonName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'season';
    link.href = url;
    link.download = `daftar-pemain-${game}-${safeSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const headers = [
      'No',
      'Nama Tim',
      'Tag',
      'Cabang Game',
      'Season',
      'Status Verifikasi',
      'Status Berkas',
      'Nama Berkas',
      'Format',
      'Jumlah Pemain',
      'Daftar Roster (IGN - Role - ID)',
      'Total Kill',
    ];
    const rows = filteredTeams.map((t, idx) => {
      const roster = playersByTeam.get(t.id) ?? [];
      const docState = getTeamDocState(t);
      const docLabel =
        docState === 'VERIFIED'
          ? 'Terverifikasi'
          : docState === 'PENDING_FILE'
            ? 'Menunggu Cek'
            : 'Belum Upload';
      const rosterSummary =
        roster.length > 0
          ? roster
              .map(
                (p) =>
                  `${p.nickname} (${p.roleInTeam}${p.inGameId ? `, ID: ${p.inGameId}` : ''})`,
              )
              .join(' | ')
          : t.playerNames.join(' | ');
      const totalKills = roster.reduce((sum, p) => sum + (p.totalKills || 0), 0);

      return [
        idx + 1,
        t.name,
        t.shortTag,
        GAME_META[t.game].name,
        seasonName,
        t.status,
        docLabel,
        t.docFileName ?? '',
        t.docFileId ? getDocFormatLabel(t) : '',
        roster.length > 0 ? roster.length : t.playerNames.length,
        rosterSummary,
        totalKills,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csv = ['\uFEFF' + headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = seasonName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'season';
    link.href = url;
    link.download = `roster-${game}-${safeSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      ref={menuContainerRef}
      className="bg-white dark:bg-[#101829] rounded-3xl p-5 sm:p-6 border border-[#8652F0]/25 dark:border-[#20D8CF]/28 shadow-[0_8px_28px_rgba(18,22,31,0.06)] dark:shadow-[0_10px_30px_rgba(0,0,0,0.32)] flex flex-col gap-4"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#8652F0]/18 via-[#20D8CF]/16 to-[#00B878]/18 border border-[#8652F0]/30 dark:border-[#20D8CF]/35 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-[#6B35D9] dark:text-[#20D8CF]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-display font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
              Daftar Tim &amp; Roster — {GAME_META[game].name} ({teams.length})
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              {seasonName} · Kelengkapan roster ({targetRosterSize} inti), verifikasi berkas PDF/JPEG/PNG via Google Drive
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={bulkApproving || effectiveBulkIds.length === 0}
            onClick={() => void onBulkApproveTeams(effectiveBulkIds)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00B878] hover:bg-[#009E67] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>
              {bulkApproving
                ? 'Memverifikasi...'
                : selectedIds.length > 0
                  ? `Setujui Terpilih (${selectedIds.length})`
                  : `Bulk Approve (${approvableAllIds.length})`}
            </span>
          </button>

          <button
            type="button"
            disabled={filteredTeams.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#162136] hover:bg-[#8652F0]/10 dark:hover:bg-[#20D8CF]/15 disabled:opacity-50 disabled:cursor-not-allowed text-[#12161F] dark:text-[#E2E8F0] border border-[#8652F0]/30 dark:border-[#20D8CF]/35 text-xs font-bold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#20D8CF]" />
            <span>Ekspor CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenRegisterModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ep-btn-gradient text-white text-xs font-bold cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 text-[#50F020]" />
            <span>Tambah Tim</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher: Daftar Tim / Daftar Nama Pemain / Pisah Berdampingan */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 w-fit">
          {(
            [
              { id: 'teams', label: `Daftar Tim (${teams.length})`, icon: Shield },
              { id: 'players', label: `Nama Player (${players.length})`, icon: Users },
              { id: 'split', label: 'Pisah Berdampingan', icon: Columns2 },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-[#7B44EB] to-[#00A86D] text-white shadow-xs'
                    : 'text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {(viewMode === 'players' || viewMode === 'split') && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Filter pemain berdasarkan tim"
              value={playerTeamFilter}
              onChange={(e) => {
                const next = e.target.value;
                setPlayerTeamFilter(next);
                if (next !== 'ALL') setNewPlayerTeamId(next);
              }}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/25 dark:border-[#20D8CF]/30 text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer"
            >
              <option value="ALL">Semua Tim ({players.length} Pemain)</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.shortTag})
                </option>
              ))}
            </select>
            {onAddPlayer && (
              <button
                type="button"
                onClick={() => {
                  if (teams.length === 0) {
                    onOpenRegisterModal();
                    return;
                  }
                  if (playerTeamFilter !== 'ALL') setNewPlayerTeamId(playerTeamFilter);
                  setShowAddPlayerForm((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl ep-btn-gradient text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#50F020]" />
                <span>{showAddPlayerForm ? 'Tutup Form' : 'Tambah Player'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={filteredPlayers.length === 0}
              onClick={handleExportPlayersCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#162136] hover:bg-[#8652F0]/10 disabled:opacity-50 text-[#12161F] dark:text-[#E2E8F0] border border-[#8652F0]/28 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#0EB8B0]" />
              <span>CSV Pemain</span>
            </button>
          </div>
        )}
      </div>

      {/* Inline Add Player Form with Team Picker & Create New Team Shortcut */}
      {showAddPlayerForm && (viewMode === 'players' || viewMode === 'split') && onAddPlayer && (
        <form
          onSubmit={(e) => void handleSubmitNewPlayer(e)}
          className="rounded-2xl p-4 bg-gradient-to-r from-[#8652F0]/8 via-[#20D8CF]/6 to-[#00B878]/8 dark:from-[#8652F0]/18 dark:via-[#20D8CF]/12 dark:to-[#00B878]/14 border border-[#8652F0]/30 dark:border-[#20D8CF]/32 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-display font-bold text-[#12161F] dark:text-[#F1F5F9] flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-[#7B44EB] dark:text-[#20D8CF]" />
              Tambah Player ke Tim
            </p>
            <button
              type="button"
              onClick={() => setShowAddPlayerForm(false)}
              aria-label="Tutup form tambah player"
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[#64748B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-1 flex justify-center sm:justify-start">
              <label
                title="Pilih Foto Profil Player (.png / .jpg)"
                className="relative inline-block cursor-pointer group"
              >
                <PlayerAvatar
                  nickname={newPlayerNickname || 'PL'}
                  photoUrl={newPlayerPhotoPreview}
                  size="md"
                />
                <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#7B44EB] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <Camera className="w-2.5 h-2.5" />
                </span>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) setNewPlayerPhotoFile(f);
                  }}
                />
              </label>
            </div>

            <div className="lg:col-span-3 space-y-1">
              <label className="text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1]">
                Pilih Tim
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  required
                  value={newPlayerTeamId}
                  onChange={(e) => setNewPlayerTeamId(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/25 dark:border-[#20D8CF]/30 text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.shortTag})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onOpenRegisterModal}
                  title="Buat / Tambah Tim Baru"
                  className="p-2 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/30 dark:border-[#20D8CF]/35 text-[#7B44EB] dark:text-[#20D8CF] hover:bg-[#8652F0]/10 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-3 space-y-1">
              <label className="text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1]">
                Nama Player (IGN)
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={newPlayerNickname}
                onChange={(e) => setNewPlayerNickname(e.target.value)}
                placeholder="Contoh: RyzenEP"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/25 dark:border-[#20D8CF]/30 text-xs text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1]">
                ID Game
              </label>
              <input
                type="text"
                value={newPlayerInGameId}
                onChange={(e) => setNewPlayerInGameId(e.target.value)}
                placeholder="Opsional"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/25 dark:border-[#20D8CF]/30 text-xs font-mono-tabular text-[#12161F] dark:text-[#F1F5F9] outline-none"
              />
            </div>

            <div className="lg:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1]">
                Role
              </label>
              <select
                value={newPlayerRole}
                onChange={(e) => setNewPlayerRole(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/25 dark:border-[#20D8CF]/30 text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] outline-none cursor-pointer"
              >
                {GAME_META[game].roles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-1">
              <button
                type="submit"
                disabled={addingPlayer || !newPlayerTeamId || newPlayerNickname.trim().length < 2}
                className="w-full py-2 px-3 rounded-xl bg-[#00B878] hover:bg-[#009E67] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {addingPlayer ? '...' : 'Simpan'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Status Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-2xl bg-gradient-to-r from-[#8652F0]/6 via-[#20D8CF]/6 to-[#00B878]/6 dark:from-[#8652F0]/14 dark:via-[#20D8CF]/10 dark:to-[#00B878]/12 border border-[#8652F0]/22 dark:border-[#20D8CF]/25">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[#6B35D9] dark:text-[#20D8CF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              viewMode === 'players'
                ? 'Cari nickname, ID game, role, atau nama tim...'
                : 'Cari nama tim, tag, atau IGN pemain...'
            }
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/25 dark:border-[#20D8CF]/30 focus:border-[#8652F0] dark:focus:border-[#20D8CF] text-xs text-[#12161F] dark:text-[#F1F5F9] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] outline-none transition-colors"
          />
        </div>

        {viewMode !== 'players' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: `Semua (${counts.all})` },
                { key: 'VERIFIED', label: `Terverifikasi (${counts.verified})` },
                { key: 'PENDING_FILE', label: `Menunggu Cek (${counts.pendingFile})` },
                { key: 'NO_FILE', label: `Belum Upload (${counts.noFile})` },
              ] as const
            ).map((f) => {
              const active = docFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setDocFilter(f.key)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer border ${
                    active
                      ? 'bg-gradient-to-r from-[#8652F0] to-[#00B878] text-white border-transparent shadow-xs'
                      : 'bg-white dark:bg-[#0D1424] text-[#334155] dark:text-[#CBD5E1] border-[#8652F0]/22 dark:border-[#20D8CF]/25 hover:border-[#8652F0]/50 dark:hover:border-[#20D8CF]/50'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* DEDICATED SEPARATED PLAYER NAMES TABLE (when viewMode === 'players') */}
      {viewMode === 'players' && (
        <div className="h-[460px] min-h-[460px] max-h-[460px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#8652F0]/25 dark:border-[#20D8CF]/28">
          <table className="w-full min-w-[660px] table-fixed text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/25 dark:border-[#20D8CF]/28">
              <tr className="text-[11px] font-bold text-[#334155] dark:text-[#E2E8F0] whitespace-nowrap">
                <th className="w-12 py-3 pl-4 pr-1 text-center">#</th>
                <th className="py-3 px-2">Nama Pemain (IGN)</th>
                <th className="w-32 py-3 px-2">ID Game</th>
                <th className="w-28 py-3 px-2">Role</th>
                <th className="w-56 py-3 px-2">Tim</th>
                <th className="w-16 py-3 pl-2 pr-4 text-center">Match</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#20D8CF]/14">
              {filteredPlayers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Belum ada nama pemain yang cocok dengan pencarian/filter.
                  </td>
                </tr>
              ) : (
                filteredPlayers.map((pl, idx) => {
                  const tMeta = teamById.get(pl.teamId);
                  const isUploadingPhoto = updatingPlayerPhotoId === pl.id;
                  const isUpdatingTeam = updatingPlayerTeamId === pl.id;
                  return (
                    <tr
                      key={pl.id}
                      className={`transition-colors hover:bg-[#8652F0]/8 dark:hover:bg-[#20D8CF]/10 ${
                        idx % 2 === 1
                          ? 'bg-[#8652F0]/[0.025] dark:bg-[#20D8CF]/[0.035]'
                          : 'bg-white dark:bg-transparent'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-1 text-center font-mono-tabular font-bold text-[#64748B]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <label
                            title="Ganti / Tambah Foto Player (.jpg / .jpeg / .png)"
                            className={`relative shrink-0 cursor-pointer group ${isUploadingPhoto ? 'opacity-60 pointer-events-none' : ''}`}
                          >
                            <PlayerAvatar
                              nickname={pl.nickname}
                              photoUrl={pl.photoUrl}
                              photoFileId={pl.photoFileId}
                              size="sm"
                            />
                            <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#7B44EB] text-white flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform">
                              <Camera className="w-2.5 h-2.5" />
                            </span>
                            <input
                              type="file"
                              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                void onUpdatePlayerPhoto(pl, f);
                              }}
                            />
                          </label>
                          <span className="font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                            {pl.nickname}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 font-mono-tabular text-[#475569] dark:text-[#CBD5E1] truncate">
                        {pl.inGameId}
                      </td>
                      <td className="py-2.5 px-2 text-[#475569] dark:text-[#CBD5E1] truncate">
                        {pl.roleInTeam}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamAvatar
                            name={tMeta?.name ?? pl.teamName}
                            shortTag={tMeta?.shortTag}
                            crestUrl={tMeta?.crestUrl}
                            size="sm"
                          />
                          {onChangePlayerTeam && teams.length > 0 ? (
                            <select
                              aria-label={`Pilih tim untuk ${pl.nickname}`}
                              disabled={isUpdatingTeam}
                              value={pl.teamId}
                              onChange={(e) => void onChangePlayerTeam(pl, e.target.value)}
                              className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 text-xs font-semibold text-[#12161F] dark:text-[#E2E8F0] outline-none cursor-pointer disabled:opacity-50"
                            >
                              {teams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name} ({t.shortTag})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="font-semibold text-[#12161F] dark:text-[#E2E8F0] truncate">
                              {tMeta?.name ?? pl.teamName}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-center font-mono-tabular font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {pl.matchesPlayed}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* SIDE-BY-SIDE SPLIT VIEW (Daftar Tim on Left, Daftar Nama Pemain on Right) */}
      {viewMode === 'split' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-5 h-[460px] overflow-y-auto pr-1 space-y-2 rounded-2xl border border-[#8652F0]/22 dark:border-[#20D8CF]/25 p-3 bg-[#F7F8FD]/70 dark:bg-[#152036]/55">
            {filteredTeams.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-xs text-[#64748B]">
                Belum ada tim yang cocok.
              </div>
            ) : (
              filteredTeams.map((t, idx) => {
                const isSelected = playerTeamFilter === t.id;
                const count = (playersByTeam.get(t.id) ?? []).length || t.playerNames.length;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      setPlayerTeamFilter((prev) => (prev === t.id ? 'ALL' : t.id))
                    }
                    className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between gap-2.5 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#7B44EB]/14 to-[#00B878]/12 border-[#7B44EB]'
                        : 'bg-white dark:bg-[#0D1424] border-[#8652F0]/18 dark:border-[#20D8CF]/20 hover:border-[#7B44EB]/45'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-[#EEF2F9] dark:bg-[#1B263F] font-mono-tabular text-[11px] font-bold text-[#475569] dark:text-[#CBD5E1] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <TeamAvatar
                        name={t.name}
                        shortTag={t.shortTag}
                        crestUrl={t.crestUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate">
                          {t.name}
                        </p>
                        <p className="text-[10px] font-mono-tabular text-[#64748B] dark:text-[#94A3B8]">
                          {t.shortTag} · {count} Pemain
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-[#007A50] dark:text-[#4ADE80] shrink-0">
                      {t.status === 'VERIFIED' ? 'Resmi' : 'Cek'}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="xl:col-span-7 h-[460px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#8652F0]/22 dark:border-[#20D8CF]/25">
            <table className="w-full min-w-[460px] table-fixed text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/22 dark:border-[#20D8CF]/26">
                <tr className="text-[11px] font-bold text-[#334155] dark:text-[#E2E8F0]">
                  <th className="w-10 py-2.5 pl-3 pr-1 text-center">#</th>
                  <th className="py-2.5 px-2">Nama Pemain</th>
                  <th className="w-24 py-2.5 px-2">Role</th>
                  <th className="w-28 py-2.5 pl-1 pr-3">Tim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#20D8CF]/14">
                {filteredPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-xs text-[#64748B]">
                      Tidak ada pemain pada filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredPlayers.map((pl, idx) => {
                    const tMeta = teamById.get(pl.teamId);
                    const isUploadingPhoto = updatingPlayerPhotoId === pl.id;
                    const isUpdatingTeam = updatingPlayerTeamId === pl.id;
                    return (
                      <tr key={pl.id} className="hover:bg-[#8652F0]/6">
                        <td className="py-2.5 pl-3 pr-1 text-center font-mono-tabular font-bold text-[#64748B]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <label
                              title="Ganti / Tambah Foto Player (.jpg / .jpeg / .png)"
                              className={`relative shrink-0 cursor-pointer group ${isUploadingPhoto ? 'opacity-60 pointer-events-none' : ''}`}
                            >
                              <PlayerAvatar
                                nickname={pl.nickname}
                                photoUrl={pl.photoUrl}
                                photoFileId={pl.photoFileId}
                                size="sm"
                              />
                              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#7B44EB] text-white flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform">
                                <Camera className="w-2.5 h-2.5" />
                              </span>
                              <input
                                type="file"
                                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  void onUpdatePlayerPhoto(pl, f);
                                }}
                              />
                            </label>
                            <div className="min-w-0">
                              <p className="font-bold text-[#12161F] dark:text-white truncate">
                                {pl.nickname}
                              </p>
                              <p className="text-[10px] font-mono-tabular text-[#64748B] truncate">
                                {pl.inGameId}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-[#475569] dark:text-[#CBD5E1] truncate">
                          {pl.roleInTeam}
                        </td>
                        <td className="py-2.5 pl-1 pr-3">
                          {onChangePlayerTeam && teams.length > 0 ? (
                            <select
                              aria-label={`Pilih tim untuk ${pl.nickname}`}
                              disabled={isUpdatingTeam}
                              value={pl.teamId}
                              onChange={(e) => void onChangePlayerTeam(pl, e.target.value)}
                              className="w-full px-1.5 py-1 rounded-lg bg-[#F3F5FC] dark:bg-[#16223A] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 text-[11px] font-semibold text-[#12161F] dark:text-[#E2E8F0] outline-none cursor-pointer disabled:opacity-50"
                            >
                              {teams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.shortTag}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="font-semibold text-[#12161F] dark:text-[#E2E8F0] truncate">
                              {tMeta?.shortTag || pl.teamName}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Locked-Height Team Cards Grid (when viewMode === 'teams') */}
      {viewMode === 'teams' && filteredTeams.length === 0 ? (
        <div className="h-[460px] min-h-[460px] max-h-[460px] overflow-y-auto overflow-x-auto rounded-2xl border border-[#8652F0]/25 dark:border-[#20D8CF]/28">
          <table className="w-full min-w-[680px] table-fixed text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 ep-table-head border-b border-[#8652F0]/25 dark:border-[#20D8CF]/28">
              <tr className="text-[11px] font-bold text-[#334155] dark:text-[#E2E8F0]">
                <th className="w-14 py-3 pl-4 pr-2">No</th>
                <th className="w-56 py-3 px-2">Nama Tim</th>
                <th className="w-24 py-3 px-2">Tag</th>
                <th className="py-3 px-2">Roster Pemain &amp; Foto</th>
                <th className="w-36 py-3 px-2">Berkas</th>
                <th className="w-28 py-3 pl-2 pr-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#8652F0]/12 dark:divide-[#20D8CF]/14">
              {[1, 2, 3, 4, 5, 6, 7].map((slotIdx) => (
                <tr
                  key={`empty-team-${slotIdx}`}
                  className={
                    slotIdx % 2 === 0
                      ? 'bg-[#8652F0]/[0.03] dark:bg-[#20D8CF]/[0.04]'
                      : 'bg-white dark:bg-[#0F172A]/60'
                  }
                >
                  <td className="py-3.5 pl-4 pr-2 font-mono-tabular font-bold text-[#64748B] dark:text-[#94A3B8]">
                    #{slotIdx}
                  </td>
                  <td className="py-3.5 px-2 font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
                    {slotIdx === 1
                      ? teams.length === 0
                        ? `Belum ada tim ${GAME_META[game].shortName}`
                        : 'Tidak ada tim yang cocok dengan filter'
                      : `Slot Tim #${slotIdx}`}
                  </td>
                  <td className="py-3.5 px-2 font-mono-tabular text-[#94A3B8]">—</td>
                  <td className="py-3.5 px-2 text-[#64748B] dark:text-[#94A3B8] truncate">
                    {slotIdx === 1
                      ? teams.length === 0
                        ? 'Daftarkan tim untuk mengisi roster & foto pemain'
                        : 'Coba ubah kata kunci pencarian atau filter status'
                      : 'Menunggu pendaftaran roster'}
                  </td>
                  <td className="py-3.5 px-2 text-[#94A3B8]">—</td>
                  <td className="py-3.5 pl-2 pr-4 text-right text-[#94A3B8]">Kosong</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : viewMode === 'teams' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 content-start h-[460px] min-h-[460px] max-h-[460px] overflow-y-auto pr-1">
          {pagedTeams.map((t) => {
            const teamPlayers = playersByTeam.get(t.id) ?? [];
            const rosterCount = teamPlayers.length > 0 ? teamPlayers.length : t.playerNames.length;
            const reserveCount = Math.max(0, rosterCount - targetRosterSize);
            const rosterComplete = rosterCount >= targetRosterSize;
            const docState = getTeamDocState(t);
            const docFormatLabel = getDocFormatLabel(t);
            const isSelectable = Boolean(t.docFileId) && t.status !== 'VERIFIED';
            const isSelected = selectedIds.includes(t.id);
            const isMenuOpen = openMenuTeamId === t.id;
            const isUploadingDoc = uploadingTeamDocId === t.id;

            return (
              <div
                key={t.id}
                className={`relative p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-[#00B878] bg-[#ECFDF5]/60 dark:bg-[#00B878]/12 shadow-[0_0_0_1px_rgba(0,184,120,0.4)]'
                    : 'border-[#8652F0]/22 dark:border-[#20D8CF]/24 bg-[#F7F8FD] dark:bg-[#152036] hover:border-[#8652F0]/45 dark:hover:border-[#20D8CF]/45'
                }`}
              >
                {/* Hidden Re-upload File Input (strict PDF/JPEG/PNG) */}
                <input
                  ref={(el) => {
                    fileInputRefs.current[t.id] = el;
                  }}
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    void onReuploadTeamDoc(t, f);
                  }}
                />

                {/* Hidden Re-upload Logo Input (.png / .jpg) */}
                {onUpdateTeamLogo && (
                  <input
                    ref={(el) => {
                      logoInputRefs.current[t.id] = el;
                    }}
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void onUpdateTeamLogo(t, f);
                    }}
                  />
                )}

                {/* Card Top Header: Checkbox + Avatar (clickable logo upload) + Single ... Action Menu */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {isSelectable && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelection(t.id)}
                        aria-label={`Pilih tim ${t.name} untuk verifikasi massal`}
                        className="mt-1.5 w-4 h-4 accent-[#00B878] rounded cursor-pointer shrink-0"
                      />
                    )}
                    <div className="relative shrink-0 group">
                      <TeamAvatar
                        name={t.name}
                        shortTag={t.shortTag}
                        crestUrl={t.crestUrl}
                        size="md"
                      />
                      {onUpdateTeamLogo && (
                        <button
                          type="button"
                          disabled={uploadingTeamLogoId === t.id}
                          onClick={() => handleTriggerLogoUpload(t.id)}
                          title="Ganti Logo Tim (.png / .jpg)"
                          className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#7B44EB] text-white flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer disabled:opacity-50"
                        >
                          <Camera className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p
                        title={t.name}
                        className="text-sm font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                      >
                        {t.name}
                      </p>
                      <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                        <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-[#8652F0]/12 dark:bg-[#8652F0]/25 text-[#6B35D9] dark:text-[#C4B5FD]">
                          {t.shortTag}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                            rosterComplete
                              ? 'bg-[#00B878]/12 dark:bg-[#00B878]/22 text-[#007A50] dark:text-[#4ADE80] border-[#00B878]/30'
                              : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/35'
                          }`}
                        >
                          {Math.min(rosterCount, targetRosterSize)}/{targetRosterSize} Inti
                          {reserveCount > 0 ? ` +${reserveCount} Cad` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Single Consolidated Action Menu (...) */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuTeamId((prev) => (prev === t.id ? null : t.id))
                      }
                      aria-label={`Menu aksi tim ${t.name}`}
                      className="w-8 h-8 rounded-xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 text-[#475569] dark:text-[#CBD5E1] hover:text-[#6B35D9] dark:hover:text-[#20D8CF] flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {isMenuOpen && (
                      <div className="absolute right-0 top-9 z-30 w-48 rounded-2xl bg-white dark:bg-[#0D1424] border border-[#8652F0]/30 dark:border-[#20D8CF]/35 shadow-xl p-1.5 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuTeamId(null);
                            void onToggleTeamStatus(
                              t,
                              t.status === 'VERIFIED' ? 'PENDING' : 'VERIFIED',
                            );
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] hover:bg-[#00B878]/12 dark:hover:bg-[#00B878]/20 cursor-pointer text-left"
                        >
                          {t.status === 'VERIFIED' ? (
                            <>
                              <Clock3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span>Tandai Menunggu Cek</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#00B878] dark:text-[#4ADE80] shrink-0" />
                              <span>Setujui Verifikasi</span>
                            </>
                          )}
                        </button>

                        {t.docFileId && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTeamId(null);
                              onPreviewFile(t.docFileId!);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] hover:bg-[#8652F0]/12 dark:hover:bg-[#8652F0]/25 cursor-pointer text-left"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#8652F0] dark:text-[#C4B5FD] shrink-0" />
                            <span>Pratinjau Berkas ({docFormatLabel})</span>
                          </button>
                        )}

                        {onUpdateTeamLogo && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTeamId(null);
                              handleTriggerLogoUpload(t.id);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] hover:bg-[#8652F0]/12 dark:hover:bg-[#8652F0]/25 cursor-pointer text-left"
                          >
                            <ImagePlus className="w-3.5 h-3.5 text-[#7B44EB] dark:text-[#C4B5FD] shrink-0" />
                            <span>
                              {uploadingTeamLogoId === t.id ? 'Mengunggah Logo...' : 'Ganti Logo Tim'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuTeamId(null);
                            handleTriggerUpload(t.id);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#12161F] dark:text-[#F1F5F9] hover:bg-[#20D8CF]/15 dark:hover:bg-[#20D8CF]/20 cursor-pointer text-left"
                        >
                          <Upload className="w-3.5 h-3.5 text-[#0891B2] dark:text-[#20D8CF] shrink-0" />
                          <span>{t.docFileId ? 'Unggah Ulang Berkas' : 'Unggah Berkas'}</span>
                        </button>

                        <div className="my-1 border-t border-[#E6EAF2] dark:border-[#1F273B]" />

                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuTeamId(null);
                            void onDeleteTeam(t.id);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 cursor-pointer text-left"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Hapus Tim</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Player Roster List with Camera Overlay on Profile Photo */}
                <div className="space-y-1.5 max-h-[195px] overflow-y-auto pr-0.5">
                  {teamPlayers.length > 0 ? (
                    teamPlayers.map((pl) => {
                      const isUploadingPhoto = updatingPlayerPhotoId === pl.id;
                      return (
                        <div
                          key={pl.id}
                          className="flex items-center gap-2.5 bg-white dark:bg-[#0D1424] px-2.5 py-1.5 rounded-xl border border-[#8652F0]/15 dark:border-[#20D8CF]/18"
                        >
                          <label
                            title="Ganti / Tambah Foto Player (.jpg / .jpeg / .png)"
                            className={`relative shrink-0 cursor-pointer group ${isUploadingPhoto ? 'opacity-60 pointer-events-none' : ''}`}
                          >
                            <PlayerAvatar
                              nickname={pl.nickname}
                              photoUrl={pl.photoUrl}
                              photoFileId={pl.photoFileId}
                              size="sm"
                            />
                            <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#7B44EB] text-white flex items-center justify-center shadow-xs group-hover:scale-110 transition-transform">
                              <Camera className="w-2.5 h-2.5" />
                            </span>
                            <input
                              type="file"
                              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                void onUpdatePlayerPhoto(pl, f);
                              }}
                            />
                          </label>
                          <div className="min-w-0 flex-1">
                            <p
                              title={pl.nickname}
                              className="text-xs font-bold text-[#12161F] dark:text-[#F1F5F9] truncate"
                            >
                              {pl.nickname}
                            </p>
                            <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                              {pl.roleInTeam}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-xs text-[#475569] dark:text-[#94A3B8] bg-white dark:bg-[#0D1424] rounded-xl p-2.5 border border-[#8652F0]/15 dark:border-[#20D8CF]/18">
                      <span className="font-semibold text-[#12161F] dark:text-[#F1F5F9]">
                        Roster:{' '}
                      </span>
                      {t.playerNames.join(', ')}
                    </div>
                  )}
                </div>

                {/* Interactive Google Drive Document Verification Bar */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#8652F0]/18 dark:border-[#20D8CF]/20">
                  {docState === 'VERIFIED' ? (
                    <button
                      type="button"
                      onClick={() => onPreviewFile(t.docFileId!)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#00B878]/15 dark:bg-[#00B878]/25 text-[#007A50] dark:text-[#4ADE80] border border-[#00B878]/35 text-[11px] font-bold hover:brightness-95 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Terverifikasi · {docFormatLabel}</span>
                    </button>
                  ) : docState === 'PENDING_FILE' ? (
                    <button
                      type="button"
                      onClick={() => onPreviewFile(t.docFileId!)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[11px] font-bold hover:brightness-95 cursor-pointer"
                    >
                      <Clock3 className="w-3.5 h-3.5 shrink-0" />
                      <span>Menunggu Cek · {docFormatLabel}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleTriggerUpload(t.id)}
                      disabled={isUploadingDoc}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#0D1424] text-slate-700 dark:text-slate-300 border border-dashed border-amber-500/60 dark:border-amber-400/50 text-[11px] font-bold hover:border-[#8652F0] hover:text-[#6B35D9] dark:hover:text-[#C4B5FD] cursor-pointer"
                    >
                      <FileWarning className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>{isUploadingDoc ? 'Mengunggah...' : 'Belum Upload'}</span>
                    </button>
                  )}

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isGoogleDriveFileId(t.docFileId) && (
                      <span className="px-1.5 py-0.5 rounded bg-[#00B878]/12 dark:bg-[#00B878]/20 text-[10px] font-extrabold text-[#007A50] dark:text-[#50F020]">
                        Drive
                      </span>
                    )}
                    {t.docFileId && (
                      <button
                        type="button"
                        onClick={() => onPreviewFile(t.docFileId!)}
                        title="Pratinjau PDF / JPEG / PNG"
                        className="p-1.5 rounded-lg bg-white dark:bg-[#0D1424] border border-[#8652F0]/22 dark:border-[#20D8CF]/25 text-[#6B35D9] dark:text-[#C4B5FD] hover:bg-[#8652F0]/12 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isUploadingDoc}
                      onClick={() => handleTriggerUpload(t.id)}
                      title={t.docFileId ? 'Unggah ulang berkas PDF/JPEG/PNG' : 'Unggah berkas PDF/JPEG/PNG'}
                      className="p-1.5 rounded-lg bg-white dark:bg-[#0D1424] border border-[#20D8CF]/35 dark:border-[#20D8CF]/30 text-[#0E7490] dark:text-[#20D8CF] hover:bg-[#20D8CF]/15 disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* EP Pagination & Rows Per Page Bar (Teams mode) / Summary Bar (Players & Split modes) */}
      {viewMode === 'teams' ? (
        <div className="ep-pagination-bar rounded-2xl border border-[#8652F0]/25 dark:border-[#20D8CF]/28 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#334155] dark:text-[#CBD5E1] font-semibold">
            <span>
              Menampilkan{' '}
              <strong className="font-mono-tabular text-[#12161F] dark:text-white">
                {filteredTeams.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}
                –
                {Math.min(safePage * rowsPerPage, filteredTeams.length)}
              </strong>{' '}
              dari{' '}
              <strong className="font-mono-tabular text-[#12161F] dark:text-white">
                {filteredTeams.length}
              </strong>{' '}
              tim
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage(1)}
                aria-label="Halaman pertama"
                className="w-7 h-7 rounded-lg border border-[#8652F0]/25 dark:border-[#20D8CF]/28 bg-white dark:bg-[#0D1424] flex items-center justify-center text-[#334155] dark:text-[#E2E8F0] hover:border-[#8652F0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronsLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Halaman sebelumnya"
                className="w-7 h-7 rounded-lg border border-[#8652F0]/25 dark:border-[#20D8CF]/28 bg-white dark:bg-[#0D1424] flex items-center justify-center text-[#334155] dark:text-[#E2E8F0] hover:border-[#8652F0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 font-mono-tabular font-bold text-[#12161F] dark:text-white">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Halaman berikutnya"
                className="w-7 h-7 rounded-lg border border-[#8652F0]/25 dark:border-[#20D8CF]/28 bg-white dark:bg-[#0D1424] flex items-center justify-center text-[#334155] dark:text-[#E2E8F0] hover:border-[#8652F0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage(totalPages)}
                aria-label="Halaman terakhir"
                className="w-7 h-7 rounded-lg border border-[#8652F0]/25 dark:border-[#20D8CF]/28 bg-white dark:bg-[#0D1424] flex items-center justify-center text-[#334155] dark:text-[#E2E8F0] hover:border-[#8652F0] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronsRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
              <span>Baris/Halaman</span>
              <select
                value={rowsPerPage}
                onChange={(e) => setRowsPerPage(Number(e.target.value))}
                className="px-2 py-1 rounded-lg bg-white dark:bg-[#0D1424] border border-[#8652F0]/28 dark:border-[#20D8CF]/30 text-[#12161F] dark:text-white font-mono-tabular font-bold outline-none cursor-pointer"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      ) : (
        <div className="ep-pagination-bar rounded-2xl border border-[#8652F0]/25 dark:border-[#20D8CF]/28 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#334155] dark:text-[#CBD5E1] font-semibold">
          <span>
            {viewMode === 'split' ? (
              <>
                Menampilkan{' '}
                <strong className="font-mono-tabular text-[#12161F] dark:text-white">
                  {filteredTeams.length}
                </strong>{' '}
                tim &amp;{' '}
                <strong className="font-mono-tabular text-[#12161F] dark:text-white">
                  {filteredPlayers.length}
                </strong>{' '}
                pemain
              </>
            ) : (
              <>
                Menampilkan{' '}
                <strong className="font-mono-tabular text-[#12161F] dark:text-white">
                  {filteredPlayers.length}
                </strong>{' '}
                dari{' '}
                <strong className="font-mono-tabular text-[#12161F] dark:text-white">
                  {players.length}
                </strong>{' '}
                pemain
              </>
            )}
          </span>
          {playerTeamFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setPlayerTeamFilter('ALL')}
              className="text-[11px] font-bold text-[#7B44EB] dark:text-[#20D8CF] hover:underline cursor-pointer"
            >
              Tampilkan Semua Tim
            </button>
          )}
        </div>
      )}
    </div>
  );
}

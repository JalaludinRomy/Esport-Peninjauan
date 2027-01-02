export type GameSlug = 'pubgm' | 'ml' | 'ff';
export type SeasonStatus = 'ACTIVE' | 'ARCHIVED';
export type CommitteeRole = 'super_admin' | 'panitia_pubgm' | 'panitia_ml' | 'panitia_ff';
export type MatchStatus = 'DONE' | 'LIVE' | 'WAITING';
export type BracketStage = 'GROUP' | 'QUARTERFINAL' | 'SEMIFINAL' | 'FINAL' | 'THIRD_PLACE';
export type PostCategory = 'PENGUMUMAN' | 'JADWAL' | 'HASIL' | 'ATURAN';

export interface Season {
  id: string;
  game: GameSlug;
  name: string;
  seasonNumber: number;
  status: SeasonStatus;
  prizePool: string;
  maxTeamsPerGame: number;
  startDate: string;
  endDate: string;
  skFileId?: string | null;
  skFileName?: string | null;
  skMimeType?: DocumentMimeType | null;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CommitteeUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: CommitteeRole;
  skReference: string;
  avatarUrl?: string | null;
  avatarFileId?: string | null;
  active: boolean;
  assignedBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface Post {
  id: string;
  seasonId: string;
  game: GameSlug | 'all';
  title: string;
  content: string;
  category: PostCategory;
  coverImageUrl?: string | null;
  coverFileId?: string | null;
  pinned: boolean;
  authorName: string;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface Team {
  id: string;
  seasonId: string;
  game: GameSlug;
  name: string;
  shortTag: string;
  crestUrl: string;
  status: 'VERIFIED' | 'PENDING';
  playerNames: string[];
  docFileId?: string | null;
  docFileName?: string | null;
  docMimeType?: DocumentMimeType | null;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface Player {
  id: string;
  seasonId: string;
  teamId: string;
  teamName: string;
  game: GameSlug;
  nickname: string;
  inGameId: string;
  roleInTeam: string;
  photoUrl?: string | null;
  photoFileId?: string | null;
  totalKills: number;
  matchesPlayed: number;
  createdBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface MatchResult {
  id: string;
  seasonId: string;
  game: 'pubgm' | 'ff';
  matchNumber: number;
  mapName: string;
  teamId: string;
  teamName: string;
  placement: number;
  placementPoints: number;
  teamKills: number;
  totalPoints: number;
  isWinner: boolean;
  status: MatchStatus;
  recordedBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface MatchPlayerLog {
  id: string;
  matchResultId: string;
  seasonId: string;
  game: 'pubgm' | 'ff';
  matchNumber: number;
  teamId: string;
  playerId: string;
  nickname: string;
  kills: number;
  recordedBy: string;
  createdAt?: string | null;
}

export interface MlBracketMatch {
  id: string;
  seasonId: string;
  stage: BracketStage;
  roundOrder: number;
  slotIndex: number;
  matchLabel: string;
  bestOf: 1 | 3 | 5 | 7;
  scheduleTime: string;
  teamAId?: string | null;
  teamAName: string;
  teamBId?: string | null;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  winnerId?: string | null;
  winnerName?: string | null;
  nextMatchId?: string | null;
  nextSlot?: 'A' | 'B' | null;
  status: MatchStatus;
  mvpPlayerName?: string | null;
  updatedBy: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ActivityFeedItem {
  id: string;
  seasonId: string;
  game: GameSlug | 'all';
  title: string;
  subtitle: string;
  teamName: string;
  crestUrl: string;
  status: MatchStatus;
  actorRoleLabel: string;
  createdBy: string;
  createdAt?: string | null;
}

export type DocumentMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf';

export interface StoredDocumentMeta {
  id: string;
  category:
    | 'sk'
    | 'team_doc'
    | 'team_logo'
    | 'post_image'
    | 'player_photo'
    | 'brand_logo'
    | 'user_avatar';
  game: GameSlug | 'all';
  seasonId: string;
  fileName: string;
  mimeType: DocumentMimeType;
  fileSize: number;
  chunkCount?: number;
  uploadedBy: string;
  createdAt?: string | null;
}

export interface SiteSettings {
  id: string;
  siteName: string;
  webLogoUrl?: string | null;
  webLogoFileId?: string | null;
  faviconUrl?: string | null;
  faviconFileId?: string | null;
  pubgmLogoUrl?: string | null;
  pubgmLogoFileId?: string | null;
  mlLogoUrl?: string | null;
  mlLogoFileId?: string | null;
  ffLogoUrl?: string | null;
  ffLogoFileId?: string | null;
  pubgmBannerUrl?: string | null;
  pubgmBannerFileId?: string | null;
  mlBannerUrl?: string | null;
  mlBannerFileId?: string | null;
  ffBannerUrl?: string | null;
  ffBannerFileId?: string | null;
  whatsappUrl?: string | null;
  youtubeUrl?: string | null;
  tiktokUrl?: string | null;
  facebookUrl?: string | null;
  updatedBy: string;
  updatedAt?: string | null;
}

export interface TeamStandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  shortTag: string;
  crestUrl: string;
  matchesPlayed: number;
  winsCount: number; // WWCD or Booyah
  placementPoints: number;
  killPoints: number;
  totalPoints: number;
  avgPoints: number;
  bestMatchPoints?: number;
  bestPlacement?: number;
  lastMatchPlacement?: number;
  lastMatchKills?: number;
  lastMatchPoints?: number;
  isTied?: boolean;
  previousRank?: number | null;
  rankDelta?: number | null;
}

export interface RankedPlayer extends Player {
  mvpRank: number;
  isTied: boolean;
  avgKills: number;
  teamPoints: number;
  teamWins: number;
  teamPlacementPoints?: number;
  teamRank?: number;
}

export interface DriveFileMetadata {
  driveFileId: string;
  storedFileId: string;
  fileName: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  sizeBytes: number;
  webViewLink: string;
  previewUrl: string;
  source: 'google_drive' | 'supabase_storage';
}


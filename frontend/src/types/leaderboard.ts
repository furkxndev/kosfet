export type LeaderboardScope = 'global' | 'city' | 'friends';
export type LeaderboardMetric = 'area' | 'xp' | 'distance' | 'cells';
export type LeaderboardPeriod = 'all' | 'week' | 'month';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  color: string;
  city?: string | null;
  level: number;
  /** The value of the requested metric, in its natural unit. */
  value: number;
  ownedAreaM2: number;
  ownedCells: number;
  totalXp: number;
  totalDistanceM: number;
  isMe: boolean;
  isFriend: boolean;
}

/** Response of GET /leaderboard. */
export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  /** The authenticated user's own row, even when off-page. */
  me: LeaderboardEntry | null;
  total: number;
}

export interface LeaderboardQuery {
  scope?: LeaderboardScope;
  metric?: LeaderboardMetric;
  period?: LeaderboardPeriod;
  city?: string;
  page?: number;
  limit?: number;
}

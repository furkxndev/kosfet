/** Mirrors backend `user_stats` (spec §2.1), camelCased. */
export interface UserStats {
  totalRuns: number;
  totalDistanceM: number;
  totalDurationS: number;
  totalXp: number;
  level: number;
  /** XP still required to reach the next level (server-computed). */
  xpToNextLevel?: number;

  ownedCells: number;
  ownedAreaM2: number;

  cellsGained: number;
  cellsStolen: number;
  cellsLost: number;

  areaGainedM2: number;
  areaStolenM2: number;
  areaLostM2: number;

  longestRunM: number;
  bestPaceSPerKm?: number | null;

  currentStreakDays: number;
  longestStreakDays: number;

  updatedAt?: string;
}

/** Response of GET /users/me, /users/:id, /auth/me. */
export interface UserProfile {
  id: string;
  /** Only present for the authenticated user. */
  email?: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  /** Server-assigned territory colour, hex `#RRGGBB`. */
  color: string;
  city?: string | null;
  country?: string | null;
  bio?: string | null;
  trustScore: number;
  createdAt: string;
  lastRunAt?: string | null;
  stats: UserStats;
}

/** Body of PATCH /users/me. */
export interface UpdateProfilePayload {
  displayName?: string;
  avatarUrl?: string | null;
  color?: string;
  city?: string | null;
  country?: string | null;
  bio?: string | null;
}

/** Lightweight user reference embedded in other payloads. */
export interface UserRef {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  color: string;
}

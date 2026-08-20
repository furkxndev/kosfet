export type RunStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'REJECTED';
export type ActivityType = 'RUN' | 'WALK';

export type AntiCheatSeverity = 'INFO' | 'WARNING' | 'CRITICAL';
export type AntiCheatVerdict = 'CLEAN' | 'SUSPICIOUS' | 'REJECTED';

export interface AntiCheatFlag {
  code: string;
  severity: AntiCheatSeverity;
  message: string;
  atSeq?: number;
  meta?: Record<string, unknown>;
}

export interface AntiCheatResult {
  verdict: AntiCheatVerdict;
  trustScore: number;
  flags: AntiCheatFlag[];
}

/** A single GPS sample. `recordedAt` is an ISO-8601 string. */
export interface TrackPoint {
  seq: number;
  lat: number;
  lng: number;
  altitude?: number;
  accuracyM?: number;
  speedMps?: number;
  headingDeg?: number;
  recordedAt: string;
  isMocked?: boolean;
}

/**
 * Device fingerprint sent alongside a run so the server's anti-cheat can weigh
 * it (an emulator is a strong signal of a fabricated track).
 * Mirrors the backend `DeviceMetaDto`.
 */
export interface DeviceMeta {
  isEmulator?: boolean;
  platform?: string;
  osVersion?: string;
  appVersion?: string;
}

/** Body of POST /runs/start. */
export interface StartRunPayload {
  activityType?: ActivityType;
  startedAt?: string;
  /** Field names must match the backend `StartRunDto` exactly — the API runs a
   *  whitelist validator and rejects any property it does not declare. */
  lat?: number;
  lng?: number;
  city?: string;
  country?: string;
  deviceMeta?: DeviceMeta;
}

/** Response of POST /runs/start. */
export interface StartRunResponse {
  runId: string;
  startedAt: string;
}

/** Body of POST /runs/:id/track. */
export interface AppendTrackPayload {
  points: TrackPoint[];
}

/** Response of POST /runs/:id/track. */
export interface AppendTrackResponse {
  accepted: number;
  rejected: number;
  distanceM: number;
  cellsPreview: string[];
  warnings: AntiCheatFlag[];
}

/** Body of POST /runs/:id/finish. */
export interface FinishRunPayload {
  points?: TrackPoint[];
  finishedAt?: string;
  city?: string;
  country?: string;
  deviceMeta?: DeviceMeta;
}

/** Full run entity (GET /runs/active, embedded elsewhere). */
export interface Run {
  id: string;
  userId: string;
  status: RunStatus;
  activityType: ActivityType;
  startedAt: string;
  finishedAt?: string | null;

  durationS: number;
  movingDurationS: number;
  distanceM: number;
  avgSpeedMps: number;
  maxSpeedMps: number;
  avgPaceSPerKm?: number | null;
  elevationGainM: number;

  cellsGained: number;
  cellsStolen: number;
  cellsDefended: number;
  areaGainedM2: number;
  areaStolenM2: number;
  areaLostM2: number;
  xpEarned: number;

  capturedCells: string[];

  startLat?: number | null;
  startLng?: number | null;
  endLat?: number | null;
  endLng?: number | null;
  city?: string | null;
  country?: string | null;

  trustScore: number;
  antiCheatVerdict: AntiCheatVerdict;
  antiCheatFlags?: AntiCheatFlag[] | null;
  pointCount: number;

  createdAt: string;
  updatedAt: string;

  /** Present when the API is asked to include the recorded track. */
  points?: TrackPoint[];
}

/** Compact row used by GET /runs (paginated history). */
export interface RunListItem {
  id: string;
  status: RunStatus;
  activityType: ActivityType;
  startedAt: string;
  finishedAt?: string | null;
  durationS: number;
  distanceM: number;
  avgPaceSPerKm?: number | null;
  cellsGained: number;
  cellsStolen: number;
  areaGainedM2: number;
  areaStolenM2: number;
  xpEarned: number;
  city?: string | null;
  antiCheatVerdict: AntiCheatVerdict;
}

/** A user this run took territory from. */
export interface RunVictim {
  userId: string;
  username: string;
  displayName: string;
  color: string;
  cellsTaken: number;
  areaTakenM2: number;
}

/** Response of POST /runs/:id/finish and GET /runs/:id (spec §2.4). */
export interface RunSummary {
  /** The run's id. Note the server names this `id` here, but `runId` in POST /runs/start. */
  id: string;
  status: RunStatus;
  activityType: ActivityType;
  startedAt: string;
  finishedAt?: string | null;

  distanceM: number;
  durationS: number;
  movingDurationS: number;
  avgPaceSPerKm?: number | null;
  avgSpeedMps: number;

  cellsGained: number;
  cellsStolen: number;
  cellsDefended: number;
  areaGainedM2: number;
  areaStolenM2: number;
  areaLostM2: number;
  netAreaM2: number;

  xpEarned: number;
  levelBefore: number;
  levelAfter: number;
  leveledUp: boolean;
  newTotalXp: number;
  xpIntoLevel: number;
  xpToNextLevel: number;

  globalRankBefore?: number | null;
  globalRankAfter?: number | null;
  cityRankBefore?: number | null;
  cityRankAfter?: number | null;
  rankDelta: number;

  victims: RunVictim[];
  antiCheat: AntiCheatResult;
  capturedCells: string[];
  /** Downsampled track (<=500 points) for the summary map thumbnail. */
  route: { lat: number; lng: number }[];
  achievements?: string[];
}

/** Query params for GET /runs. */
export interface RunsQuery {
  page?: number;
  limit?: number;
  status?: RunStatus;
}

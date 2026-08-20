import type { TrackPointInput } from '../../common/types/track-point.type';
import type {
  AntiCheatContext,
  AntiCheatFlag,
} from '../dto/anticheat-report.dto';

/**
 * Resolved anti-cheat thresholds for a single analysis run.
 * Built from `AppConfigService.antiCheat`, with `maxSpeedMps` already
 * narrowed down to the activity type (RUN vs WALK).
 */
export interface AntiCheatLimits {
  /** Worst acceptable horizontal accuracy, metres. */
  maxAccuracyM: number;
  /** Top plausible speed for the activity, m/s. */
  maxSpeedMps: number;
  /** Largest plausible jump between two consecutive fixes, metres. */
  maxJumpM: number;
  /** Top plausible |acceleration|, m/s². */
  maxAccelMps2: number;
  /** Minimum distance for a run to be worth scoring, metres. */
  minDistanceM: number;
  /** Minimum duration for a run to be worth scoring, seconds. */
  minDurationS: number;
}

/**
 * A precomputed hop between two consecutive (sorted) track points.
 * Segments are derived once by `AntiCheatService.buildContext()` so that every
 * check strategy works off identical numbers.
 */
export interface TrackSegment {
  /** `seq` of the segment's origin point. */
  fromSeq: number;
  /** `seq` of the segment's destination point — the "offending" one. */
  toSeq: number;
  /** Great-circle distance between the two points, metres. */
  distanceM: number;
  /** Elapsed time between the two fixes, seconds. May be <= 0 on bad data. */
  dtS: number;
  /**
   * `distanceM / dtS`. `Number.POSITIVE_INFINITY` when `dtS <= 0` and the
   * device still moved — such segments are owned by the teleport check.
   */
  speedMps: number;
  /** Change in speed against the previous segment, m/s². `null` for the first. */
  accelMps2: number | null;
  from: TrackPointInput;
  to: TrackPointInput;
}

/** Everything a {@link TrackCheck} needs. Pure data — no DB, no I/O. */
export interface TrackCheckContext {
  /** Points sorted by `seq`, then `recordedAt`. */
  points: TrackPointInput[];
  segments: TrackSegment[];
  activityType: 'RUN' | 'WALK';
  limits: AntiCheatLimits;
  deviceMeta?: AntiCheatContext['deviceMeta'];
}

/**
 * One pluggable fraud-detection strategy. Implementations must be pure and
 * deterministic: same context in, same flags out.
 */
export interface TrackCheck {
  /** Stable id of the strategy, e.g. `SPEED`. */
  readonly code: string;
  run(ctx: TrackCheckContext): AntiCheatFlag[];
}

/** DI token for the injected `TrackCheck[]` array. */
export const TRACK_CHECKS = 'TRACK_CHECKS';

/**
 * Optional `meta` key carrying EVERY offending `seq` of a capped flag.
 * Flags are capped at {@link MAX_FLAGS_PER_RULE} for readability, but the
 * cleaner still needs the full list to drop all bad points.
 */
export const VIOLATING_SEQS_META_KEY = 'violatingSeqs';

/** How many individual flags a single rule may emit before it aggregates. */
export const MAX_FLAGS_PER_RULE = 5;

/** Rounds to `digits` decimals, keeping the value a plain finite number. */
export function round(value: number, digits = 2): number {
  if (!Number.isFinite(value)) {
    return value;
  }
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Percentage (0-100) of `part / total`, rounded to one decimal. */
export function percent(part: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return round((part / total) * 100, 1);
}

import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/config.service';
import { haversineMeters } from '../common/utils/geo.util';
import type { TrackPointInput } from '../common/types/track-point.type';
import {
  AntiCheatContext,
  AntiCheatFlag,
  AntiCheatReportDto,
  AntiCheatSeverity,
  AntiCheatVerdict,
} from './dto/anticheat-report.dto';
import {
  AntiCheatLimits,
  TRACK_CHECKS,
  TrackCheck,
  TrackCheckContext,
  TrackSegment,
  VIOLATING_SEQS_META_KEY,
  round,
} from './services/track-check.interface';

/** Trust-score cost of a single flag, by severity. */
const SEVERITY_WEIGHT: Record<AntiCheatSeverity, number> = {
  [AntiCheatSeverity.INFO]: 2,
  [AntiCheatSeverity.WARNING]: 12,
  [AntiCheatSeverity.CRITICAL]: 45,
};

/** Two WARNINGs are enough to call a run suspicious. */
const SUSPICIOUS_WARNING_COUNT = 2;

/** A track shorter than this cannot be scored at all. */
const MIN_POINTS = 5;

/** Flags whose offending points are removed before the run is measured. */
const DROP_FLAG_CODES = new Set<string>([
  'IMPOSSIBLE_SPEED',
  'TELEPORT',
  'TIME_TRAVEL',
]);

/** Checks cheap enough to run on every incremental `/runs/:id/track` batch. */
const QUICK_CHECK_CODES = new Set<string>(['ACCURACY', 'SPEED', 'TELEPORT']);

/** Result of the cheap incremental pass used while a run is still active. */
export interface QuickCheckResult {
  accepted: TrackPointInput[];
  rejected: number;
  warnings: AntiCheatFlag[];
}

/**
 * The anti-cheat engine.
 *
 * Deliberately pure: it touches no database and no clock, so the same track
 * always yields the same verdict. Detection strategies are injected as an
 * array under {@link TRACK_CHECKS}, which means a new rule ships as a new
 * provider without this class changing at all.
 */
@Injectable()
export class AntiCheatService {
  private readonly logger = new Logger(AntiCheatService.name);

  constructor(
    private readonly config: AppConfigService,
    @Inject(TRACK_CHECKS) private readonly checks: TrackCheck[],
  ) {}

  /**
   * Full analysis performed when a run is finished. Returns the verdict, the
   * trust score, every flag raised, and the cleaned track the run metrics and
   * territory capture should actually be computed from.
   */
  analyze(
    points: TrackPointInput[],
    ctx: AntiCheatContext,
  ): AntiCheatReportDto {
    const checkContext = this.buildContext(points, ctx);
    const sorted = checkContext.points;

    const flags: AntiCheatFlag[] = [];
    for (const check of this.checks) {
      flags.push(...check.run(checkContext));
    }
    flags.push(...this.inlineRules(checkContext));

    const cleanPoints = this.cleanTrack(sorted, flags, checkContext.limits);

    const verdict = this.resolveVerdict(flags);
    const trustScore = this.resolveTrustScore(flags);

    if (verdict === AntiCheatVerdict.REJECTED) {
      const criticalCodes = flags
        .filter((flag) => flag.severity === AntiCheatSeverity.CRITICAL)
        .map((flag) => flag.code);
      this.logger.warn(
        `Track REJECTED: ${sorted.length} nokta, güven puanı ${trustScore}, ` +
          `kritik ihlaller: ${[...new Set(criticalCodes)].join(', ') || 'bilinmiyor'}`,
      );
    }

    return {
      verdict,
      trustScore,
      flags,
      acceptedPoints: cleanPoints.length,
      rejectedPoints: Math.max(0, sorted.length - cleanPoints.length),
      cleanPoints,
    };
  }

  /**
   * Cheap incremental pass for `POST /runs/:id/track`: runs only the checks
   * that make sense on a partial batch and returns the surviving points.
   * Deliberately produces no verdict — that is decided once, at finish.
   */
  quickCheck(
    points: TrackPointInput[],
    ctx: AntiCheatContext,
  ): QuickCheckResult {
    const checkContext = this.buildContext(points, ctx);
    const sorted = checkContext.points;

    const quickChecks = this.checks.filter((check) =>
      QUICK_CHECK_CODES.has(check.code),
    );
    const active = quickChecks.length > 0 ? quickChecks : this.checks;

    const warnings: AntiCheatFlag[] = [];
    for (const check of active) {
      warnings.push(...check.run(checkContext));
    }

    if (sorted.some((point) => point.isMocked === true)) {
      warnings.push(this.mockLocationFlag(sorted));
    }

    const accepted = this.cleanTrack(sorted, warnings, checkContext.limits);

    return {
      accepted,
      rejected: Math.max(0, sorted.length - accepted.length),
      warnings,
    };
  }

  /* ---------------------------------------------------------------------- */
  /*  Context building                                                       */
  /* ---------------------------------------------------------------------- */

  /**
   * Normalises the raw track into the immutable shape every check works on:
   * points sorted by `seq` (ties broken by `recordedAt`) plus the derived
   * segment list, and the thresholds resolved for this activity type.
   */
  private buildContext(
    points: TrackPointInput[],
    ctx: AntiCheatContext,
  ): TrackCheckContext {
    const activityType: 'RUN' | 'WALK' =
      ctx.activityType === 'WALK' ? 'WALK' : 'RUN';

    const sorted = [...(points ?? [])].sort((a, b) => {
      if (a.seq !== b.seq) {
        return a.seq - b.seq;
      }
      return this.toMillis(a.recordedAt) - this.toMillis(b.recordedAt);
    });

    return {
      points: sorted,
      segments: this.buildSegments(sorted),
      activityType,
      limits: this.resolveLimits(activityType),
      deviceMeta: ctx.deviceMeta,
    };
  }

  private buildSegments(points: TrackPointInput[]): TrackSegment[] {
    const segments: TrackSegment[] = [];
    let previousSpeed: number | null = null;

    for (let i = 1; i < points.length; i += 1) {
      const from = points[i - 1];
      const to = points[i];

      const distanceM = haversineMeters(
        { lat: from.lat, lng: from.lng },
        { lat: to.lat, lng: to.lng },
      );
      const dtS =
        (this.toMillis(to.recordedAt) - this.toMillis(from.recordedAt)) / 1000;

      let speedMps: number;
      if (dtS > 0) {
        speedMps = distanceM / dtS;
      } else if (distanceM > 0) {
        speedMps = Number.POSITIVE_INFINITY;
      } else {
        speedMps = 0;
      }

      let accelMps2: number | null = null;
      if (
        previousSpeed !== null &&
        dtS > 0 &&
        Number.isFinite(speedMps) &&
        Number.isFinite(previousSpeed)
      ) {
        accelMps2 = (speedMps - previousSpeed) / dtS;
      }

      segments.push({
        fromSeq: from.seq,
        toSeq: to.seq,
        distanceM,
        dtS,
        speedMps,
        accelMps2,
        from,
        to,
      });

      previousSpeed = Number.isFinite(speedMps) ? speedMps : null;
    }

    return segments;
  }

  private resolveLimits(activityType: 'RUN' | 'WALK'): AntiCheatLimits {
    const cfg = this.config.antiCheat;
    return {
      maxAccuracyM: cfg.maxAccuracyM,
      maxSpeedMps:
        activityType === 'RUN' ? cfg.maxSpeedMpsRun : cfg.maxSpeedMpsWalk,
      maxJumpM: cfg.maxJumpM,
      maxAccelMps2: cfg.maxAccelMps2,
      minDistanceM: cfg.minDistanceM,
      minDurationS: cfg.minDurationS,
    };
  }

  /* ---------------------------------------------------------------------- */
  /*  Rules owned by the service itself                                      */
  /* ---------------------------------------------------------------------- */

  /**
   * Rules that need the whole picture rather than a single kinematic window:
   * the device lying about its location, the track being too thin to score.
   */
  private inlineRules(ctx: TrackCheckContext): AntiCheatFlag[] {
    const flags: AntiCheatFlag[] = [];
    const { points, limits, deviceMeta } = ctx;

    if (points.some((point) => point.isMocked === true)) {
      flags.push(this.mockLocationFlag(points));
    }

    if (deviceMeta?.isEmulator === true) {
      flags.push({
        code: 'EMULATOR_DEVICE',
        severity: AntiCheatSeverity.WARNING,
        message:
          'Koşu bir emülatör üzerinden kaydedilmiş görünüyor; konum verisi gerçek olmayabilir.',
        meta: {
          platform: deviceMeta.platform ?? null,
          osVersion: deviceMeta.osVersion ?? null,
        },
      });
    }

    if (points.length < MIN_POINTS) {
      flags.push({
        code: 'TOO_FEW_POINTS',
        severity: AntiCheatSeverity.WARNING,
        message: `Koşu yalnızca ${points.length} GPS noktası içeriyor; en az ${MIN_POINTS} nokta gerekli.`,
        meta: { points: points.length, minPoints: MIN_POINTS },
      });
    }

    const distanceM = ctx.segments.reduce(
      (total, segment) =>
        total + (Number.isFinite(segment.distanceM) ? segment.distanceM : 0),
      0,
    );
    const durationS = this.trackDurationS(points);

    if (distanceM < limits.minDistanceM || durationS < limits.minDurationS) {
      flags.push({
        code: 'TOO_SHORT',
        severity: AntiCheatSeverity.INFO,
        message: `Koşu çok kısa: ${round(distanceM, 0)} m / ${round(durationS, 0)} sn (en az ${limits.minDistanceM} m ve ${limits.minDurationS} sn gerekiyor). Bölge kazanılmaz.`,
        meta: {
          distanceM: round(distanceM, 1),
          durationS: round(durationS, 1),
          minDistanceM: limits.minDistanceM,
          minDurationS: limits.minDurationS,
        },
      });
    }

    return flags;
  }

  private mockLocationFlag(points: TrackPointInput[]): AntiCheatFlag {
    const mocked = points.filter((point) => point.isMocked === true);
    return {
      code: 'MOCK_LOCATION',
      severity: AntiCheatSeverity.CRITICAL,
      message:
        'Sahte konum (mock location) tespit edildi. Bu koşu geçersiz sayıldı.',
      atSeq: mocked.length > 0 ? mocked[0].seq : undefined,
      meta: { mockedPoints: mocked.length, totalPoints: points.length },
    };
  }

  /* ---------------------------------------------------------------------- */
  /*  Cleaning & scoring                                                     */
  /* ---------------------------------------------------------------------- */

  /**
   * Drops the points the flags marked as physically impossible plus everything
   * below the accuracy floor — but never leaves the caller with an unusable
   * track: if cleaning would wipe it out, the raw points are kept and an
   * `OVER_FILTERED` warning is appended to `flags` in place.
   */
  private cleanTrack(
    sorted: TrackPointInput[],
    flags: AntiCheatFlag[],
    limits: AntiCheatLimits,
  ): TrackPointInput[] {
    const rejectedSeqs = this.collectRejectedSeqs(flags);

    const cleaned = sorted.filter(
      (point) =>
        !rejectedSeqs.has(point.seq) &&
        !this.isBelowAccuracyFloor(point, limits),
    );

    if (cleaned.length < 2 && cleaned.length < sorted.length) {
      flags.push({
        code: 'OVER_FILTERED',
        severity: AntiCheatSeverity.WARNING,
        message:
          'Filtreleme sonrası değerlendirilebilir nokta kalmadı; ham GPS verisi korundu.',
        meta: {
          totalPoints: sorted.length,
          survivingPoints: cleaned.length,
          droppedSeqs: rejectedSeqs.size,
        },
      });
      return sorted;
    }

    return cleaned;
  }

  /**
   * Flags are capped per rule for readability, so the full offender list also
   * travels in `meta.violatingSeqs` — read both to clean the whole track.
   */
  private collectRejectedSeqs(flags: AntiCheatFlag[]): Set<number> {
    const seqs = new Set<number>();

    for (const flag of flags) {
      if (!DROP_FLAG_CODES.has(flag.code)) {
        continue;
      }
      if (typeof flag.atSeq === 'number') {
        seqs.add(flag.atSeq);
      }
      const extra = flag.meta?.[VIOLATING_SEQS_META_KEY];
      if (Array.isArray(extra)) {
        for (const seq of extra) {
          if (typeof seq === 'number' && Number.isFinite(seq)) {
            seqs.add(seq);
          }
        }
      }
    }

    return seqs;
  }

  private isBelowAccuracyFloor(
    point: TrackPointInput,
    limits: AntiCheatLimits,
  ): boolean {
    return (
      typeof point.accuracyM === 'number' &&
      Number.isFinite(point.accuracyM) &&
      point.accuracyM > limits.maxAccuracyM
    );
  }

  private resolveVerdict(flags: AntiCheatFlag[]): AntiCheatVerdict {
    let warnings = 0;
    for (const flag of flags) {
      if (flag.severity === AntiCheatSeverity.CRITICAL) {
        return AntiCheatVerdict.REJECTED;
      }
      if (flag.severity === AntiCheatSeverity.WARNING) {
        warnings += 1;
      }
    }
    return warnings >= SUSPICIOUS_WARNING_COUNT
      ? AntiCheatVerdict.SUSPICIOUS
      : AntiCheatVerdict.CLEAN;
  }

  private resolveTrustScore(flags: AntiCheatFlag[]): number {
    let penalty = 0;
    for (const flag of flags) {
      penalty += SEVERITY_WEIGHT[flag.severity] ?? 0;
    }
    return Math.max(0, Math.min(100, Math.round(100 - penalty)));
  }

  /* ---------------------------------------------------------------------- */

  private trackDurationS(points: TrackPointInput[]): number {
    if (points.length < 2) {
      return 0;
    }
    let earliest = Number.POSITIVE_INFINITY;
    let latest = Number.NEGATIVE_INFINITY;

    for (const point of points) {
      const millis = this.toMillis(point.recordedAt);
      if (!Number.isFinite(millis)) {
        continue;
      }
      if (millis < earliest) earliest = millis;
      if (millis > latest) latest = millis;
    }

    if (!Number.isFinite(earliest) || !Number.isFinite(latest)) {
      return 0;
    }
    return Math.max(0, (latest - earliest) / 1000);
  }

  /** Tolerates track points whose `recordedAt` arrived as an ISO string. */
  private toMillis(value: Date | string | number): number {
    if (value instanceof Date) {
      return value.getTime();
    }
    if (typeof value === 'number') {
      return value;
    }
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }
}

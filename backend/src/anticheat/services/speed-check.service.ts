import { Injectable } from '@nestjs/common';
import { AntiCheatFlag, AntiCheatSeverity } from '../dto/anticheat-report.dto';
import {
  MAX_FLAGS_PER_RULE,
  TrackCheck,
  TrackCheckContext,
  TrackSegment,
  VIOLATING_SEQS_META_KEY,
  percent,
  round,
} from './track-check.interface';

/** Above this multiple of the speed limit the segment is not "fast", it is fake. */
const CRITICAL_SPEED_FACTOR = 2;

/** Minimum sample size before the regularity statistics mean anything. */
const MIN_SEGMENTS_FOR_REGULARITY = 30;

/** Human runs never hold their speed this steady, m/s. */
const MIN_HUMAN_SPEED_STDDEV = 0.05;

/** Nor do they produce fixes this evenly spaced, m. */
const MIN_HUMAN_DISTANCE_STDDEV = 0.5;

/** Regularity of distances only matters once the steps are non-trivial, m. */
const MIN_MEAN_DISTANCE_FOR_REGULARITY = 5;

/** Tolerated gap between device-reported and computed speed, m/s. */
const SPEED_FIELD_TOLERANCE_MPS = 5;

/** Share of mismatching segments above which the device field is not trustworthy. */
const SPEED_FIELD_MISMATCH_RATIO = 0.25;

/** Below this many device-reported samples the ratio is statistical noise. */
const MIN_SEGMENTS_FOR_SPEED_FIELD = 8;

/**
 * Kinematic plausibility of the track.
 *
 * Covers the three ways a faked run gives itself away in the speed domain:
 * moving faster than a human can, changing speed faster than a body can, and —
 * the most reliable tell of all — moving *too perfectly*, because a script
 * that emits one point per second along a straight line has none of the
 * jitter a real GPS trace always carries.
 */
@Injectable()
export class SpeedCheckService implements TrackCheck {
  readonly code = 'SPEED';

  run(ctx: TrackCheckContext): AntiCheatFlag[] {
    const flags: AntiCheatFlag[] = [];
    const { segments, limits } = ctx;

    if (segments.length === 0) {
      return flags;
    }

    // Segments with a non-positive dt are the teleport check's business —
    // their speed is meaningless here and would double-flag the same point.
    const timed = segments.filter(
      (segment) => segment.dtS > 0 && Number.isFinite(segment.speedMps),
    );

    flags.push(...this.checkImpossibleSpeed(timed, limits.maxSpeedMps));
    flags.push(...this.checkImpossibleAcceleration(timed, limits.maxAccelMps2));
    flags.push(...this.checkSyntheticRegularity(timed));
    flags.push(...this.checkSpeedFieldMismatch(timed));

    return flags;
  }

  /* ---------------------------------------------------------------------- */

  private checkImpossibleSpeed(
    segments: TrackSegment[],
    maxSpeedMps: number,
  ): AntiCheatFlag[] {
    const offenders = segments.filter(
      (segment) => segment.speedMps > maxSpeedMps,
    );
    if (offenders.length === 0) {
      return [];
    }

    const violatingSeqs = offenders.map((segment) => segment.toSeq);
    const worst = [...offenders].sort((a, b) => b.speedMps - a.speedMps);

    return worst.slice(0, MAX_FLAGS_PER_RULE).map((segment) => {
      const speedMps = round(segment.speedMps, 2);
      const critical = segment.speedMps > maxSpeedMps * CRITICAL_SPEED_FACTOR;
      return {
        code: 'IMPOSSIBLE_SPEED',
        severity: critical
          ? AntiCheatSeverity.CRITICAL
          : AntiCheatSeverity.WARNING,
        message: `İnsan üstü hız: ${round(speedMps, 2)} m/s (${round(speedMps * 3.6, 1)} km/h), izin verilen üst sınır ${maxSpeedMps} m/s.`,
        atSeq: segment.toSeq,
        meta: {
          speedMps,
          limitMps: maxSpeedMps,
          distanceM: round(segment.distanceM, 1),
          dtS: round(segment.dtS, 2),
          fromSeq: segment.fromSeq,
          violations: offenders.length,
          [VIOLATING_SEQS_META_KEY]: violatingSeqs,
        },
      };
    });
  }

  private checkImpossibleAcceleration(
    segments: TrackSegment[],
    maxAccelMps2: number,
  ): AntiCheatFlag[] {
    const offenders = segments.filter(
      (segment) =>
        segment.accelMps2 !== null &&
        Number.isFinite(segment.accelMps2) &&
        Math.abs(segment.accelMps2) > maxAccelMps2,
    );
    if (offenders.length === 0) {
      return [];
    }

    const worst = [...offenders].sort(
      (a, b) =>
        Math.abs(b.accelMps2 as number) - Math.abs(a.accelMps2 as number),
    );

    return worst.slice(0, MAX_FLAGS_PER_RULE).map((segment) => {
      const accelMps2 = round(segment.accelMps2 as number, 2);
      return {
        code: 'IMPOSSIBLE_ACCELERATION',
        severity: AntiCheatSeverity.WARNING,
        message: `İnsan üstü ivmelenme: ${accelMps2} m/s² (izin verilen ±${maxAccelMps2} m/s²).`,
        atSeq: segment.toSeq,
        meta: {
          accelMps2,
          limitMps2: maxAccelMps2,
          speedMps: round(segment.speedMps, 2),
          dtS: round(segment.dtS, 2),
          violations: offenders.length,
        },
      };
    });
  }

  /**
   * The signature of a generated track: a real runner's segment speeds scatter
   * by tenths of a m/s from breath to breath and stride to stride, and a real
   * GPS chip never spaces its fixes at exactly the same distance twice.
   */
  private checkSyntheticRegularity(segments: TrackSegment[]): AntiCheatFlag[] {
    if (segments.length < MIN_SEGMENTS_FOR_REGULARITY) {
      return [];
    }

    const speeds = segments.map((segment) => segment.speedMps);
    const distances = segments.map((segment) => segment.distanceM);

    const meanSpeed = this.mean(speeds);
    const stdDevSpeed = this.stdDev(speeds, meanSpeed);
    const meanDistance = this.mean(distances);
    const stdDevDistance = this.stdDev(distances, meanDistance);

    const flatSpeed = stdDevSpeed < MIN_HUMAN_SPEED_STDDEV;
    const flatDistance =
      stdDevDistance < MIN_HUMAN_DISTANCE_STDDEV &&
      meanDistance > MIN_MEAN_DISTANCE_FOR_REGULARITY;

    if (!flatSpeed && !flatDistance) {
      return [];
    }

    const reason = flatSpeed
      ? `hız değişkenliği yok (σ = ${round(stdDevSpeed, 4)} m/s)`
      : `nokta aralıkları birbirinin aynısı (σ = ${round(stdDevDistance, 3)} m)`;

    return [
      {
        code: 'SYNTHETIC_REGULARITY',
        severity: AntiCheatSeverity.WARNING,
        message: `Rota makine üretimi görünüyor: ${reason}. Gerçek bir koşu bu kadar düzenli olamaz.`,
        meta: {
          segments: segments.length,
          meanSpeedMps: round(meanSpeed, 3),
          stdDevSpeedMps: round(stdDevSpeed, 4),
          meanDistanceM: round(meanDistance, 3),
          stdDevDistanceM: round(stdDevDistance, 4),
          flatSpeed,
          flatDistance,
        },
      },
    ];
  }

  /**
   * Cross-checks the Doppler speed the device attaches to each fix against the
   * speed implied by the coordinates. Replayed or hand-authored tracks usually
   * forget to keep the two consistent.
   */
  private checkSpeedFieldMismatch(segments: TrackSegment[]): AntiCheatFlag[] {
    const reported = segments.filter(
      (segment) =>
        typeof segment.to.speedMps === 'number' &&
        Number.isFinite(segment.to.speedMps) &&
        segment.to.speedMps >= 0,
    );

    if (reported.length < MIN_SEGMENTS_FOR_SPEED_FIELD) {
      return [];
    }

    const mismatches = reported.filter(
      (segment) =>
        Math.abs((segment.to.speedMps as number) - segment.speedMps) >
        SPEED_FIELD_TOLERANCE_MPS,
    );

    const ratio = mismatches.length / reported.length;
    if (ratio <= SPEED_FIELD_MISMATCH_RATIO) {
      return [];
    }

    return [
      {
        code: 'SPEED_FIELD_MISMATCH',
        severity: AntiCheatSeverity.INFO,
        message: `Cihazın bildirdiği hız, konumlardan hesaplanan hızla segmentlerin %${percent(mismatches.length, reported.length)}'inde uyuşmuyor.`,
        atSeq: mismatches[0].toSeq,
        meta: {
          mismatchedSegments: mismatches.length,
          comparedSegments: reported.length,
          ratio: round(ratio, 3),
          toleranceMps: SPEED_FIELD_TOLERANCE_MPS,
        },
      },
    ];
  }

  /* ---------------------------------------------------------------------- */

  private mean(values: number[]): number {
    if (values.length === 0) {
      return 0;
    }
    let sum = 0;
    for (const value of values) {
      sum += value;
    }
    return sum / values.length;
  }

  /** Population (not sample) standard deviation. */
  private stdDev(values: number[], mean: number): number {
    if (values.length === 0) {
      return 0;
    }
    let sum = 0;
    for (const value of values) {
      const delta = value - mean;
      sum += delta * delta;
    }
    return Math.sqrt(sum / values.length);
  }
}

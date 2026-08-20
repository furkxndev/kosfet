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

/** A jump this fast cannot be a lost-then-recovered fix — it is a warp. */
const TELEPORT_MAX_DT_S = 5;

/** Silence longer than this counts as a signal gap rather than a sample. */
const SIGNAL_GAP_DT_S = 120;

/** A gap that also covers this much ground is more than a lost signal. */
const SIGNAL_GAP_SEVERE_DISTANCE_M = 300;

/** Coordinates are compared at ~11 cm resolution. */
const DUPLICATE_DECIMALS = 6;

/** Share of frozen consecutive fixes above which the track is not a run. */
const DUPLICATE_RATIO_THRESHOLD = 0.3;

/**
 * Continuity of the track in space and time.
 *
 * Where the speed check asks "could a human move like this?", this one asks
 * "did this device actually travel the path at all?" — catching warps, clocks
 * running backwards, blackouts long enough to hide a car ride, and tracks that
 * simply never move.
 */
@Injectable()
export class TeleportCheckService implements TrackCheck {
  readonly code = 'TELEPORT';

  run(ctx: TrackCheckContext): AntiCheatFlag[] {
    const flags: AntiCheatFlag[] = [];
    const { segments, limits } = ctx;

    if (segments.length === 0) {
      return flags;
    }

    flags.push(...this.checkTimeTravel(segments));
    flags.push(...this.checkTeleport(segments, limits.maxJumpM));
    flags.push(...this.checkSignalGaps(segments));
    flags.push(...this.checkDuplicatePoints(segments));

    return flags;
  }

  /* ---------------------------------------------------------------------- */

  /** Timestamps that stand still or run backwards. */
  private checkTimeTravel(segments: TrackSegment[]): AntiCheatFlag[] {
    const offenders = segments.filter((segment) => segment.dtS <= 0);
    if (offenders.length === 0) {
      return [];
    }

    const violatingSeqs = offenders.map((segment) => segment.toSeq);

    return offenders.slice(0, MAX_FLAGS_PER_RULE).map((segment) => ({
      code: 'TIME_TRAVEL',
      severity: AntiCheatSeverity.CRITICAL,
      message: `Zaman tutarsızlığı: kayıt zamanı ilerlemiyor (Δt = ${round(segment.dtS, 2)} sn).`,
      atSeq: segment.toSeq,
      meta: {
        dtS: round(segment.dtS, 3),
        distanceM: round(segment.distanceM, 1),
        fromSeq: segment.fromSeq,
        violations: offenders.length,
        [VIOLATING_SEQS_META_KEY]: violatingSeqs,
      },
    }));
  }

  /** Large ground covered in almost no time — a warp, not a stride. */
  private checkTeleport(
    segments: TrackSegment[],
    maxJumpM: number,
  ): AntiCheatFlag[] {
    // dt <= 0 is already fully described by TIME_TRAVEL; do not punish twice.
    const offenders = segments.filter(
      (segment) =>
        segment.dtS > 0 &&
        segment.dtS < TELEPORT_MAX_DT_S &&
        segment.distanceM > maxJumpM,
    );
    if (offenders.length === 0) {
      return [];
    }

    const violatingSeqs = offenders.map((segment) => segment.toSeq);
    const worst = [...offenders].sort((a, b) => b.distanceM - a.distanceM);

    return worst.slice(0, MAX_FLAGS_PER_RULE).map((segment) => ({
      code: 'TELEPORT',
      severity: AntiCheatSeverity.CRITICAL,
      message: `Işınlanma tespit edildi: ${round(segment.distanceM, 1)} m mesafe ${round(segment.dtS, 2)} saniyede alınmış (sınır ${maxJumpM} m).`,
      atSeq: segment.toSeq,
      meta: {
        distanceM: round(segment.distanceM, 1),
        limitM: maxJumpM,
        dtS: round(segment.dtS, 2),
        speedMps: round(segment.speedMps, 2),
        fromSeq: segment.fromSeq,
        violations: offenders.length,
        [VIOLATING_SEQS_META_KEY]: violatingSeqs,
      },
    }));
  }

  /** Long silences: tunnels and dead batteries, but also car rides. */
  private checkSignalGaps(segments: TrackSegment[]): AntiCheatFlag[] {
    const gaps = segments.filter((segment) => segment.dtS > SIGNAL_GAP_DT_S);
    if (gaps.length === 0) {
      return [];
    }

    const worst = [...gaps].sort((a, b) => b.dtS - a.dtS);

    return worst.slice(0, MAX_FLAGS_PER_RULE).map((segment) => {
      const severe = segment.distanceM > SIGNAL_GAP_SEVERE_DISTANCE_M;
      return {
        code: 'SIGNAL_GAP',
        severity: severe ? AntiCheatSeverity.WARNING : AntiCheatSeverity.INFO,
        message: severe
          ? `GPS sinyali ${round(segment.dtS, 0)} saniye kesilmiş ve bu sürede ${round(segment.distanceM, 0)} m yol alınmış.`
          : `GPS sinyali ${round(segment.dtS, 0)} saniye kesilmiş.`,
        atSeq: segment.toSeq,
        meta: {
          dtS: round(segment.dtS, 1),
          distanceM: round(segment.distanceM, 1),
          fromSeq: segment.fromSeq,
          gaps: gaps.length,
        },
      };
    });
  }

  /** A track that mostly repeats the same coordinate never left the sofa. */
  private checkDuplicatePoints(segments: TrackSegment[]): AntiCheatFlag[] {
    let duplicates = 0;
    for (const segment of segments) {
      if (
        this.sameCoordinate(segment.from.lat, segment.to.lat) &&
        this.sameCoordinate(segment.from.lng, segment.to.lng)
      ) {
        duplicates += 1;
      }
    }

    const ratio = duplicates / segments.length;
    if (ratio <= DUPLICATE_RATIO_THRESHOLD) {
      return [];
    }

    return [
      {
        code: 'DUPLICATE_POINTS',
        severity: AntiCheatSeverity.INFO,
        message: `Ardışık noktaların %${percent(duplicates, segments.length)}'i birebir aynı konumu bildiriyor.`,
        meta: {
          duplicatePairs: duplicates,
          segments: segments.length,
          ratio: round(ratio, 3),
          decimals: DUPLICATE_DECIMALS,
        },
      },
    ];
  }

  private sameCoordinate(a: number, b: number): boolean {
    return round(a, DUPLICATE_DECIMALS) === round(b, DUPLICATE_DECIMALS);
  }
}

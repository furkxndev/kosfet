import { Injectable } from '@nestjs/common';
import { AntiCheatFlag, AntiCheatSeverity } from '../dto/anticheat-report.dto';
import type { TrackPointInput } from '../../common/types/track-point.type';
import {
  MAX_FLAGS_PER_RULE,
  TrackCheck,
  TrackCheckContext,
  VIOLATING_SEQS_META_KEY,
  percent,
  round,
} from './track-check.interface';

/** Share of low-accuracy points above which the whole track is suspicious. */
const BAD_RATIO_THRESHOLD = 0.4;

/**
 * Judges the quality of the GPS fixes themselves.
 *
 * A real phone reports a horizontal accuracy radius for every fix; sloppy or
 * urban-canyon fixes are normal in small numbers, but a track that is mostly
 * ±80 m noise cannot be trusted to claim territory — and a track where *no*
 * point reports accuracy at all was almost certainly not produced by a GPS
 * chip.
 */
@Injectable()
export class AccuracyCheckService implements TrackCheck {
  readonly code = 'ACCURACY';

  run(ctx: TrackCheckContext): AntiCheatFlag[] {
    const flags: AntiCheatFlag[] = [];
    const { points, limits } = ctx;

    if (points.length === 0) {
      return flags;
    }

    const reported = points.filter((point) => this.hasAccuracy(point));

    if (reported.length === 0) {
      flags.push({
        code: 'MISSING_ACCURACY',
        severity: AntiCheatSeverity.WARNING,
        message:
          'Hiçbir GPS noktası doğruluk (accuracy) değeri bildirmedi — konum verisi enjekte edilmiş olabilir.',
        meta: { totalPoints: points.length },
      });
      return flags;
    }

    const bad = reported.filter(
      (point) => (point.accuracyM as number) > limits.maxAccuracyM,
    );

    if (bad.length === 0) {
      return flags;
    }

    // Worst fixes first, so the capped sample is the most informative one.
    const worst = [...bad].sort(
      (a, b) => (b.accuracyM as number) - (a.accuracyM as number),
    );
    const violatingSeqs = bad.map((point) => point.seq);

    for (const point of worst.slice(0, MAX_FLAGS_PER_RULE)) {
      const accuracyM = round(point.accuracyM as number, 1);
      flags.push({
        code: 'LOW_ACCURACY_POINT',
        severity: AntiCheatSeverity.INFO,
        message: `GPS doğruluğu çok düşük: ±${accuracyM} m (izin verilen ±${limits.maxAccuracyM} m).`,
        atSeq: point.seq,
        meta: {
          accuracyM,
          limitM: limits.maxAccuracyM,
          lowAccuracyPoints: bad.length,
          totalPoints: points.length,
          [VIOLATING_SEQS_META_KEY]: violatingSeqs,
        },
      });
    }

    const ratio = bad.length / points.length;
    if (ratio > BAD_RATIO_THRESHOLD) {
      flags.push({
        code: 'LOW_ACCURACY_RATIO',
        severity: AntiCheatSeverity.WARNING,
        message: `Noktaların %${percent(bad.length, points.length)}'i düşük GPS doğruluğuna sahip; rota güvenilir değil.`,
        meta: {
          lowAccuracyPoints: bad.length,
          totalPoints: points.length,
          ratio: round(ratio, 3),
          limitM: limits.maxAccuracyM,
        },
      });
    }

    return flags;
  }

  private hasAccuracy(point: TrackPointInput): boolean {
    return (
      typeof point.accuracyM === 'number' &&
      Number.isFinite(point.accuracyM) &&
      point.accuracyM >= 0
    );
  }
}

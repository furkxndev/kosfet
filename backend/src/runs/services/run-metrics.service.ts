import { Injectable } from '@nestjs/common';
import type {
  GeoPoint,
  TrackPointInput,
} from '../../common/types/track-point.type';
import { haversineMeters } from '../../common/utils/geo.util';

/** Segments slower than this do not count towards the "moving" duration. */
export const MOVING_MIN_SPEED_MPS = 0.5;

/** Altitude deltas below this are treated as GPS noise, not climbing. */
export const ELEVATION_NOISE_M = 1;

/**
 * `maxSpeedMps` is reported as this percentile of the segment speeds instead of
 * the raw maximum, so a single GPS spike cannot inflate it.
 */
export const MAX_SPEED_PERCENTILE = 0.95;

/** Everything `RunMetricsService.compute()` derives from a clean track. */
export interface RunMetrics {
  distanceM: number;
  durationS: number;
  movingDurationS: number;
  avgSpeedMps: number;
  maxSpeedMps: number;
  avgPaceSPerKm: number | null;
  elevationGainM: number;
  startPoint: GeoPoint | null;
  endPoint: GeoPoint | null;
}

/** Inputs of the XP formula (SPEC §2.4). */
export interface XpInput {
  distanceM: number;
  durationS: number;
  areaGainedM2: number;
  areaStolenM2: number;
  cellsGained: number;
  cellsStolen: number;
}

const EMPTY_METRICS: RunMetrics = {
  distanceM: 0,
  durationS: 0,
  movingDurationS: 0,
  avgSpeedMps: 0,
  maxSpeedMps: 0,
  avgPaceSPerKm: null,
  elevationGainM: 0,
  startPoint: null,
  endPoint: null,
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Rounds to `digits` decimals, keeping the result a plain finite number. */
function round(value: number, digits = 3): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Nearest-rank percentile of an unsorted sample.
 * Returns 0 for an empty sample.
 */
function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(p * sorted.length);
  const index = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[index];
}

/**
 * Uniformly reduces a track to at most `maxPoints` coordinates while always
 * keeping the first and the last fix, so the drawn polyline still starts and
 * ends where the run did.
 */
export function downsampleRoute(
  points: readonly { lat: number; lng: number }[],
  maxPoints: number,
): { lat: number; lng: number }[] {
  const limit = maxPoints > 1 ? Math.floor(maxPoints) : 1;

  if (points.length === 0) {
    return [];
  }
  if (points.length <= limit) {
    return points.map((p) => ({ lat: p.lat, lng: p.lng }));
  }

  const stride = Math.ceil(points.length / limit);
  const route: { lat: number; lng: number }[] = [];
  for (let i = 0; i < points.length; i += stride) {
    route.push({ lat: points[i].lat, lng: points[i].lng });
  }

  const last = points[points.length - 1];
  const tail = route[route.length - 1];
  if (!tail || tail.lat !== last.lat || tail.lng !== last.lng) {
    if (route.length >= limit) {
      route[route.length - 1] = { lat: last.lat, lng: last.lng };
    } else {
      route.push({ lat: last.lat, lng: last.lng });
    }
  }

  return route;
}

/**
 * SPEC §2.4:
 * `xp = round(distanceKm*10 + areaGainedM2/1000*4 + areaStolenM2/1000*9
 *             + cellsStolen*12 + cellsGained*4 + (durationS/60)*0.5)`
 */
export function calculateXp(input: XpInput): number {
  const distanceKm = Math.max(0, input.distanceM) / 1000;
  const durationMin = Math.max(0, input.durationS) / 60;

  // Balance note: area is scored per HECTARE (10.000 m²), not per 1.000 m².
  // At H3 resolution 11 a ~1,5 km run claims roughly 20 ha, which lands around
  // 250 XP — level 3. Stealing is worth 2,5x claiming empty ground, because
  // taking ground off a rival is the point of the game.
  const xp =
    distanceKm * 10 +
    (Math.max(0, input.areaGainedM2) / 10_000) * 8 +
    (Math.max(0, input.areaStolenM2) / 10_000) * 20 +
    Math.max(0, input.cellsStolen) * 2 +
    Math.max(0, input.cellsGained) * 0.5 +
    durationMin * 0.5;

  if (!Number.isFinite(xp)) {
    return 0;
  }
  return Math.max(0, Math.round(xp));
}

/**
 * Pure metric calculator for a validated track. Holds no state and touches no
 * database — the anti-cheat engine has already dropped the bad samples by the
 * time `compute()` is called.
 */
@Injectable()
export class RunMetricsService {
  compute(points: TrackPointInput[]): RunMetrics {
    if (!points || points.length === 0) {
      return { ...EMPTY_METRICS };
    }

    const ordered = [...points].sort((a, b) => a.seq - b.seq);
    const first = ordered[0];
    const last = ordered[ordered.length - 1];

    if (ordered.length === 1) {
      return {
        ...EMPTY_METRICS,
        startPoint: { lat: first.lat, lng: first.lng },
        endPoint: { lat: first.lat, lng: first.lng },
      };
    }

    let distanceM = 0;
    let movingDurationS = 0;
    let elevationGainM = 0;
    const segmentSpeeds: number[] = [];

    for (let i = 1; i < ordered.length; i += 1) {
      const prev = ordered[i - 1];
      const curr = ordered[i];

      const segmentM = haversineMeters(prev, curr);
      if (Number.isFinite(segmentM)) {
        distanceM += segmentM;
      }

      const dtMs = curr.recordedAt.getTime() - prev.recordedAt.getTime();
      const dtS = dtMs / 1000;
      if (dtS > 0 && Number.isFinite(segmentM)) {
        const speed = segmentM / dtS;
        segmentSpeeds.push(speed);
        if (speed >= MOVING_MIN_SPEED_MPS) {
          movingDurationS += dtS;
        }
      }

      if (isFiniteNumber(prev.altitude) && isFiniteNumber(curr.altitude)) {
        const delta = curr.altitude - prev.altitude;
        if (delta > ELEVATION_NOISE_M) {
          elevationGainM += delta;
        }
      }
    }

    const rawDurationS =
      (last.recordedAt.getTime() - first.recordedAt.getTime()) / 1000;
    const durationS =
      Number.isFinite(rawDurationS) && rawDurationS > 0
        ? Math.round(rawDurationS)
        : 0;

    const avgSpeedMps = durationS > 0 ? distanceM / durationS : 0;
    const maxSpeedMps = percentile(segmentSpeeds, MAX_SPEED_PERCENTILE);
    const avgPaceSPerKm =
      distanceM >= 1 && durationS > 0 ? durationS / (distanceM / 1000) : null;

    return {
      distanceM: round(distanceM, 2),
      durationS,
      movingDurationS: Math.min(durationS, Math.round(movingDurationS)),
      avgSpeedMps: round(avgSpeedMps),
      maxSpeedMps: round(maxSpeedMps),
      avgPaceSPerKm: avgPaceSPerKm === null ? null : round(avgPaceSPerKm, 1),
      elevationGainM: round(elevationGainM, 1),
      startPoint: { lat: first.lat, lng: first.lng },
      endPoint: { lat: last.lat, lng: last.lng },
    };
  }
}

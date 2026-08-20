import type { GeoPoint } from '../types/track-point.type';

/** Mean earth radius in metres (WGS84 authalic radius). */
export const EARTH_RADIUS_M = 6371008.8;

const toRad = (deg: number): number => (deg * Math.PI) / 180;
const toDeg = (rad: number): number => (rad * 180) / Math.PI;

/** Great-circle distance between two coordinates, in metres. */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLat = lat2 - lat1;
  const dLng = toRad(b.lng - a.lng);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);

  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing from `a` to `b`, normalised to [0, 360). */
export function bearingDegrees(a: GeoPoint, b: GeoPoint): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Linearly interpolates coordinates between `a` and `b` roughly every
 * `stepMeters`. The returned array contains ONLY the intermediate points —
 * neither `a` nor `b` is included, so callers can splice it between them.
 *
 * Used as the fallback when `gridPathCells` refuses a long H3 hop.
 */
export function interpolatePoints(
  a: GeoPoint,
  b: GeoPoint,
  stepMeters: number,
): GeoPoint[] {
  const step = stepMeters > 0 ? stepMeters : 30;
  const distance = haversineMeters(a, b);
  if (!Number.isFinite(distance) || distance <= step) {
    return [];
  }

  const segments = Math.floor(distance / step);
  if (segments <= 1) {
    return [];
  }

  const points: GeoPoint[] = [];
  for (let i = 1; i < segments; i += 1) {
    const t = i / segments;
    points.push({
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    });
  }
  return points;
}

export interface BoundingBox {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

/** Axis-aligned bounding box of a point cloud. Empty input → a zero box. */
export function boundingBoxOf(points: readonly GeoPoint[]): BoundingBox {
  if (points.length === 0) {
    return { minLat: 0, minLng: 0, maxLat: 0, maxLng: 0 };
  }

  let minLat = points[0].lat;
  let maxLat = points[0].lat;
  let minLng = points[0].lng;
  let maxLng = points[0].lng;

  for (let i = 1; i < points.length; i += 1) {
    const p = points[i];
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  return { minLat, minLng, maxLat, maxLng };
}

/** Sum of consecutive great-circle distances along a polyline, in metres. */
export function totalDistanceMeters(points: readonly GeoPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineMeters(points[i - 1], points[i]);
  }
  return total;
}

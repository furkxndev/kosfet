import type { BoundingBox } from '@/src/types/territory';

/** Structurally identical to react-native-maps' `Region`, declared locally on purpose. */
export interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6371008.8;
const DEG2RAD = Math.PI / 180;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Great-circle distance between two coordinates, in metres. */
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  if (!isNum(lat1) || !isNum(lng1) || !isNum(lat2) || !isNum(lng2)) return 0;
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLng = (lng2 - lng1) * DEG2RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Sum of the haversine distances along an ordered list of points. */
export function totalDistance(points: readonly GeoPoint[]): number {
  if (!Array.isArray(points) || points.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    sum += haversineMeters(a.lat, a.lng, b.lat, b.lng);
  }
  return sum;
}

/** Initial bearing from a → b, degrees in [0, 360). */
export function bearingDegrees(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const φ1 = lat1 * DEG2RAD;
  const φ2 = lat2 * DEG2RAD;
  const Δλ = (lng2 - lng1) * DEG2RAD;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (Math.atan2(y, x) / DEG2RAD + 360) % 360;
}

const clampLat = (lat: number) => Math.min(90, Math.max(-90, lat));
const clampLng = (lng: number) => Math.min(180, Math.max(-180, lng));

/** Convert a map viewport region into a bounding box. */
export function regionToBoundingBox(region: MapRegion): BoundingBox {
  const latDelta = Math.abs(isNum(region?.latitudeDelta) ? region.latitudeDelta : 0);
  const lngDelta = Math.abs(isNum(region?.longitudeDelta) ? region.longitudeDelta : 0);
  const lat = isNum(region?.latitude) ? region.latitude : 0;
  const lng = isNum(region?.longitude) ? region.longitude : 0;
  return {
    minLat: clampLat(lat - latDelta / 2),
    maxLat: clampLat(lat + latDelta / 2),
    minLng: clampLng(lng - lngDelta / 2),
    maxLng: clampLng(lng + lngDelta / 2),
  };
}

/** Convert a bounding box back into a map region. */
export function boundingBoxToRegion(bbox: BoundingBox): MapRegion {
  const latitudeDelta = Math.max(0.0005, bbox.maxLat - bbox.minLat);
  const longitudeDelta = Math.max(0.0005, bbox.maxLng - bbox.minLng);
  return {
    latitude: (bbox.maxLat + bbox.minLat) / 2,
    longitude: (bbox.maxLng + bbox.minLng) / 2,
    latitudeDelta,
    longitudeDelta,
  };
}

/** True when `inner` lies fully inside `outer`. Used to skip redundant fetches. */
export function boundingBoxContains(outer: BoundingBox, inner: BoundingBox): boolean {
  if (!outer || !inner) return false;
  return (
    outer.minLat <= inner.minLat &&
    outer.minLng <= inner.minLng &&
    outer.maxLat >= inner.maxLat &&
    outer.maxLng >= inner.maxLng
  );
}

/** Grow a bounding box around its centre by `factor` (1 = unchanged). */
export function expandBoundingBox(bbox: BoundingBox, factor: number): BoundingBox {
  const f = isNum(factor) && factor > 0 ? factor : 1;
  const centerLat = (bbox.maxLat + bbox.minLat) / 2;
  const centerLng = (bbox.maxLng + bbox.minLng) / 2;
  const halfLat = ((bbox.maxLat - bbox.minLat) / 2) * f;
  const halfLng = ((bbox.maxLng - bbox.minLng) / 2) * f;
  return {
    minLat: clampLat(centerLat - halfLat),
    maxLat: clampLat(centerLat + halfLat),
    minLng: clampLng(centerLng - halfLng),
    maxLng: clampLng(centerLng + halfLng),
  };
}

/** Bounding box of an arbitrary list of points, or null when empty. */
export function boundingBoxOf(points: readonly GeoPoint[]): BoundingBox | null {
  if (!Array.isArray(points) || points.length === 0) return null;
  let minLat = Number.POSITIVE_INFINITY;
  let minLng = Number.POSITIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;
  let maxLng = Number.NEGATIVE_INFINITY;
  for (const p of points) {
    if (!isNum(p?.lat) || !isNum(p?.lng)) continue;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  if (!isNum(minLat) || !isNum(maxLat)) return null;
  return { minLat, minLng, maxLat, maxLng };
}

/** Fit a region around a list of points, with padding (default 1.4×). */
export function pointsToRegion(
  points: readonly GeoPoint[],
  paddingFactor = 1.4,
): MapRegion | null {
  const bbox = boundingBoxOf(points);
  if (!bbox) return null;
  const region = boundingBoxToRegion(bbox);
  const f = isNum(paddingFactor) && paddingFactor > 0 ? paddingFactor : 1;
  return {
    latitude: region.latitude,
    longitude: region.longitude,
    latitudeDelta: Math.max(0.002, region.latitudeDelta * f),
    longitudeDelta: Math.max(0.002, region.longitudeDelta * f),
  };
}

/** `{lat,lng}` → `{latitude,longitude}` for react-native-maps consumers. */
export function toLatLng(point: GeoPoint): LatLng {
  return { latitude: point.lat, longitude: point.lng };
}

/** Linear interpolation between two points every ~`stepMeters`, endpoints included. */
export function interpolatePoints(a: GeoPoint, b: GeoPoint, stepMeters = 30): GeoPoint[] {
  const distance = haversineMeters(a.lat, a.lng, b.lat, b.lng);
  const step = isNum(stepMeters) && stepMeters > 0 ? stepMeters : 30;
  const steps = Math.max(1, Math.ceil(distance / step));
  const out: GeoPoint[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    out.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
  }
  return out;
}

// MUST stay above the h3-js import: h3-js constructs a UTF-16 TextDecoder at
// module scope, which throws on Hermes and takes the whole module with it.
import '@/src/utils/textDecoderShim';

import {
  UNITS,
  cellArea,
  cellToBoundary,
  cellToLatLng,
  getHexagonAreaAvg,
  gridDisk,
  gridPathCells,
  isValidCell,
  latLngToCell,
} from 'h3-js';

import { CONFIG } from '@/src/constants/config';
import type { GeoPoint, LatLng } from '@/src/utils/geo';
import { haversineMeters, interpolatePoints } from '@/src/utils/geo';

/** Wrapper around `latLngToCell` with the app default resolution. */
export function pointToCell(lat: number, lng: number, res: number = CONFIG.H3_RESOLUTION): string {
  return latLngToCell(lat, lng, res);
}

/**
 * Cells claimed by a track — identical algorithm to the backend H3TerritoryService:
 * per consecutive point pair take both cells, fill the gap with `gridPathCells`
 * (falling back to ~30 m interpolation when the cells are too far apart), then
 * union `gridDisk(cell, ring)` for every visited cell.
 */
export function cellsForTrack(
  points: readonly GeoPoint[],
  res: number = CONFIG.H3_RESOLUTION,
  ring: number = CONFIG.H3_CAPTURE_RING,
): string[] {
  if (!Array.isArray(points) || points.length === 0) return [];

  const visited = new Set<string>();
  const addCell = (cell: string) => {
    if (cell) visited.add(cell);
  };

  const first = points[0];
  if (isFinitePoint(first)) addCell(latLngToCell(first.lat, first.lng, res));

  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (!isFinitePoint(a) || !isFinitePoint(b)) continue;

    const ca = latLngToCell(a.lat, a.lng, res);
    const cb = latLngToCell(b.lat, b.lng, res);
    addCell(ca);
    addCell(cb);
    if (ca === cb) continue;

    try {
      for (const cell of gridPathCells(ca, cb)) addCell(cell);
    } catch {
      // Cells too far apart for gridPathCells — densify the segment instead.
      const stride = Math.max(10, Math.min(30, haversineMeters(a.lat, a.lng, b.lat, b.lng)));
      for (const p of interpolatePoints(a, b, stride)) {
        addCell(latLngToCell(p.lat, p.lng, res));
      }
    }
  }

  const r = Number.isFinite(ring) && ring > 0 ? Math.floor(ring) : 0;
  if (r <= 0) return Array.from(visited);

  const claimed = new Set<string>();
  for (const cell of visited) {
    for (const neighbour of gridDisk(cell, r)) claimed.add(neighbour);
  }
  return Array.from(claimed);
}

/** Cell boundary as react-native-maps `Polygon` coordinates. */
export function cellPolygon(h3Index: string): LatLng[] {
  if (!h3Index || !isValidCell(h3Index)) return [];
  return cellToBoundary(h3Index).map(([latitude, longitude]) => ({ latitude, longitude }));
}

/** Cell area in square metres. */
export function cellAreaM2(h3Index: string): number {
  if (!h3Index || !isValidCell(h3Index)) return 0;
  return cellArea(h3Index, UNITS.m2);
}

/** Cell centroid. */
export function cellCenter(h3Index: string): LatLng | null {
  if (!h3Index || !isValidCell(h3Index)) return null;
  const [latitude, longitude] = cellToLatLng(h3Index);
  return { latitude, longitude };
}

/** Total area of a set of cells, in square metres. */
export function cellsAreaM2(h3Indexes: readonly string[]): number {
  if (!Array.isArray(h3Indexes) || h3Indexes.length === 0) return 0;
  let sum = 0;
  for (const cell of h3Indexes) sum += cellAreaM2(cell);
  return sum;
}

export function isValidH3Index(h3Index: string): boolean {
  return typeof h3Index === 'string' && h3Index.length > 0 && isValidCell(h3Index);
}

function isFinitePoint(p: GeoPoint | undefined): p is GeoPoint {
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
}

/**
 * Average ground area of one hexagon at the configured resolution, in m².
 *
 * The live run HUD needs an area figure before the server has weighed in, and
 * summing `cellAreaM2` over every claimed cell on each GPS tick is wasteful for
 * a read-out that is refreshed once a second. H3 cells at a given resolution
 * vary by only a few percent, so the average is accurate enough for the HUD —
 * the exact figure arrives with the run summary.
 *
 * Derived from `CONFIG.H3_RESOLUTION` rather than hard-coded, so changing the
 * resolution cannot silently leave the HUD reporting the wrong scale.
 */
export function avgCellAreaM2(res: number = CONFIG.H3_RESOLUTION): number {
  return getHexagonAreaAvg(res, UNITS.m2);
}

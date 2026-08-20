import { api } from '@/src/services/api/client';
import type {
  BoundingBox,
  TerritoryCapture,
  TerritoryFeatureCollection,
  TerritorySummary,
} from '@/src/types/territory';

/** Query accepted by GET /territories. */
export type TerritoriesQuery = BoundingBox & { ownerId?: string; limit?: number };

/** Four decimals ≈ 11 m — precise enough for a viewport, coarse enough to cache. */
const BBOX_PRECISION = 4;

function round(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const factor = 10 ** BBOX_PRECISION;
  return Math.round(value * factor) / factor;
}

/** Snap a bounding box to the cache grid used for both the request and the query key. */
export function roundBoundingBox(bbox: BoundingBox): BoundingBox {
  return {
    minLat: round(bbox.minLat),
    minLng: round(bbox.minLng),
    maxLat: round(bbox.maxLat),
    maxLng: round(bbox.maxLng),
  };
}

/** Stable string identity of a viewport, for `qk.territories(bboxKey, ownerId)`. */
export function boundingBoxKey(bbox: BoundingBox): string {
  const b = roundBoundingBox(bbox);
  return `${b.minLat},${b.minLng},${b.maxLat},${b.maxLng}`;
}

/** GET /territories?minLat&minLng&maxLat&maxLng&ownerId&limit */
export function getTerritories(bbox: TerritoriesQuery): Promise<TerritoryFeatureCollection> {
  const rounded = roundBoundingBox(bbox);
  const params: Record<string, string | number> = {
    minLat: rounded.minLat,
    minLng: rounded.minLng,
    maxLat: rounded.maxLat,
    maxLng: rounded.maxLng,
  };
  if (bbox.ownerId) params.ownerId = bbox.ownerId;
  if (typeof bbox.limit === 'number' && Number.isFinite(bbox.limit)) params.limit = bbox.limit;

  return api.get<TerritoryFeatureCollection>('/territories', { params }).then((r) => r.data);
}

/** GET /territories/me/summary */
export function getMyTerritorySummary(): Promise<TerritorySummary> {
  return api.get<TerritorySummary>('/territories/me/summary').then((r) => r.data);
}

/** GET /territories/users/:userId/summary */
export function getUserTerritorySummary(userId: string): Promise<TerritorySummary> {
  return api
    .get<TerritorySummary>(`/territories/users/${encodeURIComponent(userId)}/summary`)
    .then((r) => r.data);
}

/** GET /territories/captures/recent?limit= */
export function getRecentCaptures(limit = 20): Promise<TerritoryCapture[]> {
  return api
    .get<TerritoryCapture[]>('/territories/captures/recent', { params: { limit } })
    .then((r) => r.data);
}

export const territoriesApi = {
  getTerritories,
  getMyTerritorySummary,
  getUserTerritorySummary,
  getRecentCaptures,
  roundBoundingBox,
  boundingBoxKey,
};

export default territoriesApi;

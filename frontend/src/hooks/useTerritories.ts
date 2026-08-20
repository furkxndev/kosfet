import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';

import { CONFIG } from '@/src/constants/config';
import { qk } from '@/src/services/api/queryKeys';
import * as territoriesApi from '@/src/services/api/territories.api';
import type {
  BoundingBox,
  TerritoryCapture,
  TerritoryCell,
  TerritoryFeatureCollection,
  TerritorySummary,
} from '@/src/types/territory';

const TERRITORY_STALE_TIME_MS = 30_000;

export interface UseTerritoriesOptions {
  /** Restrict the response to a single owner (used on other users' profiles). */
  ownerId?: string;
  /** Server-side cap on returned cells. */
  limit?: number;
  /** Extra caller-side gate, ANDed with the internal guards. */
  enabled?: boolean;
}

export interface UseTerritoriesResult {
  data: TerritoryFeatureCollection | undefined;
  cells: TerritoryCell[];
  total: number;
  truncated: boolean;
  /** True when the viewport spans more than `CONFIG.MAX_FETCH_LAT_DELTA` degrees. */
  tooZoomedOut: boolean;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

/** Stable, low-cardinality cache key for a viewport — shared with the API layer. */
export const bboxCacheKey = territoriesApi.boundingBoxKey;

export function isBboxTooLarge(bbox: BoundingBox | null): boolean {
  if (!bbox) return false;
  return bbox.maxLat - bbox.minLat > CONFIG.MAX_FETCH_LAT_DELTA;
}

/** Territory cells inside the current viewport. Disabled while zoomed too far out. */
export function useTerritories(
  bbox: BoundingBox | null,
  opts?: UseTerritoriesOptions,
): UseTerritoriesResult {
  const tooZoomedOut = isBboxTooLarge(bbox);
  const enabled = (opts?.enabled ?? true) && bbox !== null && !tooZoomedOut;
  const cacheKey = bbox ? bboxCacheKey(bbox) : 'none';

  const query: UseQueryResult<TerritoryFeatureCollection, Error> = useQuery({
    queryKey: qk.territories(cacheKey, opts?.ownerId),
    queryFn: () => {
      if (!bbox) throw new Error('Harita alanı belirlenemedi.');
      return territoriesApi.getTerritories({
        ...bbox,
        ownerId: opts?.ownerId,
        limit: opts?.limit,
      });
    },
    enabled,
    staleTime: TERRITORY_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });

  return {
    data: query.data,
    cells: query.data?.cells ?? [],
    total: query.data?.total ?? 0,
    truncated: query.data?.truncated ?? false,
    tooZoomedOut,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error ?? null,
    refetch: () => {
      void query.refetch();
    },
  };
}

/** Territory aggregates for a user; omit `userId` for the authenticated user. */
export function useTerritorySummary(userId?: string): UseQueryResult<TerritorySummary, Error> {
  return useQuery({
    queryKey: qk.territorySummary(userId ?? 'me'),
    queryFn: () =>
      userId ? territoriesApi.getUserTerritorySummary(userId) : territoriesApi.getMyTerritorySummary(),
    staleTime: TERRITORY_STALE_TIME_MS,
  });
}

/** Global "who stole what from whom" activity feed. */
export function useRecentCaptures(limit = 25): UseQueryResult<TerritoryCapture[], Error> {
  return useQuery({
    queryKey: qk.captures(limit),
    queryFn: () => territoriesApi.getRecentCaptures(limit),
    staleTime: TERRITORY_STALE_TIME_MS,
  });
}

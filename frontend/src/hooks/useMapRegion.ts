import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CONFIG } from '@/src/constants/config';
import { useMapStore } from '@/src/store/mapStore';
import type { BoundingBox } from '@/src/types/territory';
import type { GeoPoint, LatLng, MapRegion } from '@/src/utils/geo';
import { expandBoundingBox, regionToBoundingBox } from '@/src/utils/geo';

/** Overscan factor so small pans stay inside the previously fetched box. */
const BBOX_EXPANSION = 1.2;

/** Fallback viewport: Istanbul, ~2 km across. */
export const DEFAULT_REGION: MapRegion = {
  latitude: 41.0082,
  longitude: 28.9784,
  latitudeDelta: 0.02,
  longitudeDelta: 0.02,
};

export interface UseMapRegionResult {
  region: MapRegion | null;
  /** Debounced, 1.2×-expanded bounding box driving the territory query. */
  bbox: BoundingBox | null;
  tooZoomedOut: boolean;
  onRegionChangeComplete: (region: MapRegion) => void;
  centerOn: (coords: LatLng | GeoPoint, deltas?: { latitudeDelta: number; longitudeDelta: number }) => void;
}

function isLatLng(value: LatLng | GeoPoint): value is LatLng {
  return typeof (value as LatLng).latitude === 'number';
}

export function useMapRegion(initialRegion?: MapRegion | null): UseMapRegionResult {
  const region = useMapStore((s) => s.region);
  const setRegion = useMapStore((s) => s.setRegion);

  const [debouncedRegion, setDebouncedRegion] = useState<MapRegion | null>(
    initialRegion ?? region ?? null,
  );
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  // Seed the store once so the map has something to render before the first pan.
  useEffect(() => {
    if (region === null && initialRegion) setRegion(initialRegion);
    // Seeding must happen only on mount; later changes come from the map itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const scheduleDebounce = useCallback((next: MapRegion) => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (mountedRef.current) setDebouncedRegion(next);
    }, CONFIG.MAP_FETCH_DEBOUNCE_MS);
  }, []);

  const onRegionChangeComplete = useCallback(
    (next: MapRegion) => {
      setRegion(next);
      scheduleDebounce(next);
    },
    [setRegion, scheduleDebounce],
  );

  const centerOn = useCallback(
    (coords: LatLng | GeoPoint, deltas?: { latitudeDelta: number; longitudeDelta: number }) => {
      const latitude = isLatLng(coords) ? coords.latitude : coords.lat;
      const longitude = isLatLng(coords) ? coords.longitude : coords.lng;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;

      const current = useMapStore.getState().region;
      const next: MapRegion = {
        latitude,
        longitude,
        latitudeDelta: deltas?.latitudeDelta ?? current?.latitudeDelta ?? DEFAULT_REGION.latitudeDelta,
        longitudeDelta:
          deltas?.longitudeDelta ?? current?.longitudeDelta ?? DEFAULT_REGION.longitudeDelta,
      };
      setRegion(next);
      scheduleDebounce(next);
    },
    [setRegion, scheduleDebounce],
  );

  const bbox = useMemo<BoundingBox | null>(() => {
    if (!debouncedRegion) return null;
    return expandBoundingBox(regionToBoundingBox(debouncedRegion), BBOX_EXPANSION);
  }, [debouncedRegion]);

  // Mirrors the guard inside `useTerritories` so the "Yakınlaştır" hint and the
  // disabled query always agree: both measure the expanded box.
  const tooZoomedOut = useMemo(() => {
    const source = region ?? debouncedRegion;
    if (!source) return false;
    return Math.abs(source.latitudeDelta) * BBOX_EXPANSION > CONFIG.MAX_FETCH_LAT_DELTA;
  }, [region, debouncedRegion]);

  return { region, bbox, tooZoomedOut, onRegionChangeComplete, centerOn };
}

export default useMapRegion;

import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  UNITS,
  cellArea,
  cellToBoundary,
  cellToLatLng,
  cellToParent,
  gridDisk,
  gridPathCells,
  isValidCell,
  latLngToCell,
  polygonToCells,
} from 'h3-js';
import { AppConfigService } from '../../config/config.service';
import type { GeoPoint } from '../../common/types/track-point.type';
import {
  haversineMeters,
  interpolatePoints,
} from '../../common/utils/geo.util';

/** Distance between synthetic points when `gridPathCells` refuses a long hop. */
export const TRACK_INTERPOLATION_STEP_M = 30;

/**
 * Hard ceiling on how many cells a single track may claim. A normal 10 km run at
 * resolution 10 with ring 1 lands around 1 500–2 500 cells, so anything above this
 * is a corrupted or forged track rather than a real one.
 */
export const MAX_CELLS_PER_TRACK = 20000;

/**
 * Consecutive samples further apart than this are treated as a tracking gap
 * (paused run, tunnel, transport) and are NOT bridged: neither `gridPathCells`
 * nor interpolation would describe ground the runner actually covered, and both
 * would allocate an absurd number of cells.
 */
export const MAX_BRIDGE_DISTANCE_M = 5000;

/**
 * Pure H3 mathematics — no database access, no request scope.
 *
 * Everything the conquest engine needs to translate GPS samples into hexagons
 * lives here so that `TerritoriesService` only has to deal with ownership.
 */
@Injectable()
export class H3TerritoryService {
  private readonly logger = new Logger(H3TerritoryService.name);

  constructor(private readonly config: AppConfigService) {}

  /** Configured H3 resolution (default 10 → ~15.047 m² per cell). */
  get resolution(): number {
    return this.config.h3.resolution;
  }

  /** How many neighbour rings around each traversed cell are claimed too. */
  get captureRing(): number {
    return this.config.h3.captureRing;
  }

  /** The single cell containing a coordinate. */
  cellFor(point: GeoPoint): string {
    return latLngToCell(point.lat, point.lng, this.resolution);
  }

  /**
   * Full set of cells claimed by a track:
   * `latLngToCell` per point → `gridPathCells` gap filling → `gridDisk(captureRing)`.
   *
   * @throws BadRequestException when the resulting corridor is implausibly large.
   */
  cellsForTrack(points: GeoPoint[]): string[] {
    const clean = this.sanitize(points);
    if (clean.length === 0) {
      return [];
    }

    const resolution = this.resolution;

    // 1. Map every point to its cell, collapsing consecutive duplicates.
    //    We keep the coordinate alongside the cell so the interpolation
    //    fallback below can work on real geography.
    const anchors: { cell: string; point: GeoPoint }[] = [];
    for (const point of clean) {
      const cell = latLngToCell(point.lat, point.lng, resolution);
      const last = anchors.length > 0 ? anchors[anchors.length - 1] : undefined;
      if (last && last.cell === cell) {
        last.point = point;
        continue;
      }
      anchors.push({ cell, point });
    }

    // 2. Fill the gaps between consecutive anchors so a 1 Hz GPS trace at
    //    running speed still produces a continuous corridor.
    const path = new Set<string>();
    path.add(anchors[0].cell);

    for (let i = 1; i < anchors.length; i += 1) {
      const previous = anchors[i - 1];
      const current = anchors[i];

      const gapMeters = haversineMeters(previous.point, current.point);

      if (gapMeters > MAX_BRIDGE_DISTANCE_M) {
        // Tracking gap — claim the endpoint only, bridge nothing.
        path.add(current.cell);
      } else {
        let filled: string[] | null = null;
        try {
          const candidate = gridPathCells(previous.cell, current.cell);
          // A path that long means the two cells are on opposite icosahedron
          // faces and the "line" is meaningless — treat it as a failure.
          filled =
            candidate.length > 0 && candidate.length <= MAX_CELLS_PER_TRACK
              ? candidate
              : null;
        } catch {
          // Cells too far apart for the H3 line algorithm — fall back to
          // plain interpolation along the great circle.
          filled = null;
        }

        if (filled) {
          for (const cell of filled) {
            path.add(cell);
          }
        } else {
          const between = interpolatePoints(
            previous.point,
            current.point,
            TRACK_INTERPOLATION_STEP_M,
          );
          for (const point of between) {
            path.add(latLngToCell(point.lat, point.lng, resolution));
          }
          path.add(current.cell);
        }
      }

      this.assertWithinLimit(path.size);
    }

    // 3. Widen the corridor by `captureRing` neighbour rings.
    const ring = this.captureRing;
    const union = new Set<string>();

    for (const cell of path) {
      let disk: string[];
      if (ring <= 0) {
        disk = [cell];
      } else {
        try {
          disk = gridDisk(cell, ring);
        } catch {
          disk = [cell];
        }
      }

      for (const neighbour of disk) {
        union.add(neighbour);
      }
      this.assertWithinLimit(union.size);
    }

    return Array.from(union);
  }

  /**
   * Exact area of a cell in square metres, or 0 for anything that is not a
   * cell.
   *
   * The `isValidCell` guard is load-bearing: h3-js does not reject a malformed
   * index, it reinterprets it. `cellArea('not-an-h3-index')` happily returns
   * ~4.1e12 m² — a resolution-0 cell — so a single bad row would otherwise add
   * four million km² to somebody's territory total instead of nothing.
   */
  cellArea(h3Index: string): number {
    if (!isValidCell(h3Index)) {
      return 0;
    }
    try {
      return cellArea(h3Index, UNITS.m2);
    } catch {
      return 0;
    }
  }

  /** Centroid of a cell as a `{ lat, lng }` pair. */
  cellCenter(h3Index: string): GeoPoint {
    const [lat, lng] = cellToLatLng(h3Index);
    return { lat, lng };
  }

  /** Hexagon outline (7–10 vertices, not closed) as `{ lat, lng }` pairs. */
  cellBoundary(h3Index: string): GeoPoint[] {
    return cellToBoundary(h3Index).map(([lat, lng]) => ({ lat, lng }));
  }

  /**
   * Every cell whose centre falls inside an axis-aligned bounding box.
   *
   * Only a helper for clustering / prefetching — the map endpoint itself uses a
   * SQL range scan on the stored centroids, which is far cheaper.
   */
  cellsInBoundingBox(bbox: {
    minLat: number;
    minLng: number;
    maxLat: number;
    maxLng: number;
  }): string[] {
    const minLat = Math.min(bbox.minLat, bbox.maxLat);
    const maxLat = Math.max(bbox.minLat, bbox.maxLat);
    const minLng = Math.min(bbox.minLng, bbox.maxLng);
    const maxLng = Math.max(bbox.minLng, bbox.maxLng);

    if (minLat === maxLat || minLng === maxLng) {
      return [];
    }

    // h3-js v4 expects [lat, lng] pairs unless `isGeoJson` is set.
    const ring: number[][] = [
      [minLat, minLng],
      [minLat, maxLng],
      [maxLat, maxLng],
      [maxLat, minLng],
    ];

    try {
      return polygonToCells(ring, this.resolution);
    } catch (error) {
      this.logger.warn(
        `polygonToCells failed for bbox ${minLat},${minLng},${maxLat},${maxLng}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return [];
    }
  }

  /**
   * Coarser ancestor of a cell — handy for map clustering at low zoom levels.
   * Returns the input unchanged when the requested resolution is not coarser.
   */
  parentCell(h3Index: string, resolution: number): string {
    if (!Number.isFinite(resolution) || resolution >= this.resolution) {
      return h3Index;
    }
    try {
      return cellToParent(h3Index, Math.max(0, Math.trunc(resolution)));
    } catch {
      return h3Index;
    }
  }

  /** Drops null/NaN/out-of-range samples before any H3 call. */
  private sanitize(points: readonly GeoPoint[] | null | undefined): GeoPoint[] {
    if (!points || points.length === 0) {
      return [];
    }

    const clean: GeoPoint[] = [];
    for (const point of points) {
      if (!point) {
        continue;
      }
      const { lat, lng } = point;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        continue;
      }
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        continue;
      }
      clean.push({ lat, lng });
    }
    return clean;
  }

  private assertWithinLimit(size: number): void {
    if (size > MAX_CELLS_PER_TRACK) {
      throw new BadRequestException(
        'Rota beklenenden çok geniş bir alan kapsıyor.',
      );
    }
  }
}

import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { cellToLatLng, gridDistance } from 'h3-js';

import type { GeoPoint } from '../../common/types/track-point.type';
import { AppConfigService } from '../../config/config.service';
import {
  H3TerritoryService,
  MAX_BRIDGE_DISTANCE_M,
} from './h3-territory.service';

/** Matches the shipped defaults: resolution 11, one neighbour ring claimed. */
const H3_CONFIG = { resolution: 11, captureRing: 1 };

const ISTANBUL: GeoPoint = { lat: 41.0082, lng: 28.9784 };

/** A straight track heading north from `start`, one sample every `stepM`. */
function straightTrack(
  start: GeoPoint,
  pointCount: number,
  stepM = 10,
): GeoPoint[] {
  const degPerMetre = 1 / 111_320;
  return Array.from({ length: pointCount }, (_, i) => ({
    lat: start.lat + i * stepM * degPerMetre,
    lng: start.lng,
  }));
}

describe('H3TerritoryService', () => {
  let service: H3TerritoryService;

  beforeEach(async () => {
    const configStub = { h3: H3_CONFIG } as AppConfigService;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: AppConfigService, useValue: configStub },
        H3TerritoryService,
      ],
    }).compile();

    service = module.get(H3TerritoryService);
  });

  describe('cellFor', () => {
    it('is deterministic for the same coordinate', () => {
      expect(service.cellFor(ISTANBUL)).toBe(service.cellFor(ISTANBUL));
    });

    it('keeps nearby points inside the same cell', () => {
      // Half a metre apart — well inside a resolution-11 hexagon (~25 m edge).
      const nudged = { lat: ISTANBUL.lat + 0.0000045, lng: ISTANBUL.lng };
      expect(service.cellFor(nudged)).toBe(service.cellFor(ISTANBUL));
    });

    it('separates points that are streets apart', () => {
      const elsewhere = { lat: ISTANBUL.lat + 0.01, lng: ISTANBUL.lng };
      expect(service.cellFor(elsewhere)).not.toBe(service.cellFor(ISTANBUL));
    });
  });

  describe('cellsForTrack', () => {
    it('returns nothing for an empty track', () => {
      expect(service.cellsForTrack([])).toEqual([]);
    });

    it('claims a cell plus its ring for a single point', () => {
      const cells = service.cellsForTrack([ISTANBUL]);

      // gridDisk(cell, 1) is the cell itself plus its six neighbours.
      expect(cells).toHaveLength(7);
      expect(cells).toContain(service.cellFor(ISTANBUL));
    });

    it('produces a gap-free corridor along the route', () => {
      const track = straightTrack(ISTANBUL, 40, 10);
      const cells = new Set(service.cellsForTrack(track));

      // Every sampled point must land in a claimed cell...
      for (const point of track) {
        expect(cells.has(service.cellFor(point))).toBe(true);
      }

      // ...and so must the midpoints between them, which is what "gap-free"
      // actually means: the corridor cannot skip a hexagon.
      for (let i = 1; i < track.length; i += 1) {
        const midpoint = {
          lat: (track[i - 1].lat + track[i].lat) / 2,
          lng: (track[i - 1].lng + track[i].lng) / 2,
        };
        expect(cells.has(service.cellFor(midpoint))).toBe(true);
      }
    });

    it('bridges cells that a 1 Hz GPS trace skipped over', () => {
      // Two points ~200 m apart: many hexagons lie between them and none of
      // them was sampled.
      const far = { lat: ISTANBUL.lat + 0.0018, lng: ISTANBUL.lng };
      const cells = service.cellsForTrack([ISTANBUL, far]);

      const start = service.cellFor(ISTANBUL);
      const end = service.cellFor(far);
      const hexDistance = gridDistance(start, end);

      expect(hexDistance).toBeGreaterThan(2);
      expect(cells.length).toBeGreaterThan(hexDistance);
      expect(cells).toContain(start);
      expect(cells).toContain(end);
    });

    it('refuses to bridge across a tracking gap', () => {
      // Beyond MAX_BRIDGE_DISTANCE_M the app has no idea where the runner went,
      // so the space between must NOT be handed to them.
      const degPerMetre = 1 / 111_320;
      const afterGap = {
        lat: ISTANBUL.lat + MAX_BRIDGE_DISTANCE_M * 2 * degPerMetre,
        lng: ISTANBUL.lng,
      };

      const cells = service.cellsForTrack([ISTANBUL, afterGap]);

      // Two endpoints with their rings, nothing in between.
      expect(cells).toHaveLength(14);
      expect(cells).toContain(service.cellFor(ISTANBUL));
      expect(cells).toContain(service.cellFor(afterGap));
    });

    it('ignores samples with broken or out-of-range coordinates', () => {
      const dirty = [
        ISTANBUL,
        { lat: Number.NaN, lng: 29 },
        { lat: 91, lng: 29 },
        { lat: 41, lng: 200 },
      ] as GeoPoint[];

      expect(service.cellsForTrack(dirty)).toEqual(
        service.cellsForTrack([ISTANBUL]),
      );
    });

    it('rejects a route covering an implausible area', () => {
      // A continuous 400 km line at resolution 11 blows past the cell cap.
      const enormous = straightTrack(ISTANBUL, 400, 1000);

      expect(() => service.cellsForTrack(enormous)).toThrow(
        BadRequestException,
      );
    });

    it('never returns the same cell twice', () => {
      const cells = service.cellsForTrack(straightTrack(ISTANBUL, 40, 10));
      expect(new Set(cells).size).toBe(cells.length);
    });
  });

  describe('cell geometry', () => {
    it('reports a positive area for a real cell', () => {
      const area = service.cellArea(service.cellFor(ISTANBUL));
      // Resolution 11 averages ~2 150 m².
      expect(area).toBeGreaterThan(1000);
      expect(area).toBeLessThan(4000);
    });

    it('returns zero rather than throwing on a bogus index', () => {
      expect(service.cellArea('not-an-h3-index')).toBe(0);
    });

    it('places the centroid back inside its own cell', () => {
      const cell = service.cellFor(ISTANBUL);
      expect(service.cellFor(service.cellCenter(cell))).toBe(cell);
    });

    it('outlines a closed-looking hexagon', () => {
      const boundary = service.cellBoundary(service.cellFor(ISTANBUL));
      expect(boundary.length).toBeGreaterThanOrEqual(6);
      for (const vertex of boundary) {
        expect(Number.isFinite(vertex.lat)).toBe(true);
        expect(Number.isFinite(vertex.lng)).toBe(true);
      }
    });
  });

  describe('parentCell', () => {
    it('walks up to a coarser resolution', () => {
      const cell = service.cellFor(ISTANBUL);
      const parent = service.parentCell(cell, 7);

      expect(parent).not.toBe(cell);
      const [lat, lng] = cellToLatLng(parent);
      expect(Number.isFinite(lat)).toBe(true);
      expect(Number.isFinite(lng)).toBe(true);
    });

    it('leaves the cell alone when asked for an equal or finer resolution', () => {
      const cell = service.cellFor(ISTANBUL);
      expect(service.parentCell(cell, 11)).toBe(cell);
      expect(service.parentCell(cell, 15)).toBe(cell);
      expect(service.parentCell(cell, Number.NaN)).toBe(cell);
    });
  });

  describe('cellsInBoundingBox', () => {
    it('covers the box it was given', () => {
      const cells = service.cellsInBoundingBox({
        minLat: ISTANBUL.lat,
        minLng: ISTANBUL.lng,
        maxLat: ISTANBUL.lat + 0.002,
        maxLng: ISTANBUL.lng + 0.002,
      });

      expect(cells.length).toBeGreaterThan(0);
      expect(cells).toContain(
        service.cellFor({
          lat: ISTANBUL.lat + 0.001,
          lng: ISTANBUL.lng + 0.001,
        }),
      );
    });

    it('returns nothing for a degenerate box', () => {
      expect(
        service.cellsInBoundingBox({
          minLat: 41,
          minLng: 29,
          maxLat: 41,
          maxLng: 29.1,
        }),
      ).toEqual([]);
    });
  });
});

import { Test, TestingModule } from '@nestjs/testing';

import type { TrackPointInput } from '../common/types/track-point.type';
import { AppConfigService } from '../config/config.service';
import { AntiCheatService } from './anticheat.service';
import { AntiCheatVerdict } from './dto/anticheat-report.dto';
import { AccuracyCheckService } from './services/accuracy-check.service';
import { SpeedCheckService } from './services/speed-check.service';
import { TeleportCheckService } from './services/teleport-check.service';
import { TRACK_CHECKS, TrackCheck } from './services/track-check.interface';

/** Mirrors the shipped `.env.example` thresholds. */
const ANTICHEAT_CONFIG = {
  maxAccuracyM: 35,
  maxSpeedMpsRun: 12.5,
  maxSpeedMpsWalk: 4.5,
  maxJumpM: 150,
  maxAccelMps2: 6,
  minDistanceM: 100,
  minDurationS: 30,
};

const START = new Date('2026-01-01T08:00:00.000Z');

/** ~3 m/s northwards, expressed as degrees of latitude per second. */
const STEP_DEG = 0.000027;

/**
 * A believable jog: one fix per second heading due north at roughly 3 m/s.
 *
 * The pace deliberately wobbles. A perfectly constant speed is itself a cheat
 * signal — the engine reads zero variance as a machine-generated route — so a
 * fixture without jitter would test the wrong thing everywhere else. The
 * wobble is a fixed sine rather than `Math.random`, to keep runs reproducible.
 */
function joggingTrack(pointCount: number): TrackPointInput[] {
  const points: TrackPointInput[] = [];
  let lat = 41.0;

  for (let i = 0; i < pointCount; i += 1) {
    points.push({
      seq: i,
      lat,
      lng: 29.0,
      accuracyM: 6 + (i % 5),
      recordedAt: new Date(START.getTime() + i * 1000),
    });
    lat += STEP_DEG * (1 + 0.3 * Math.sin(i * 1.7));
  }

  return points;
}

/** The same route with every step identical — what a scripted route looks like. */
function robotTrack(pointCount: number): TrackPointInput[] {
  return Array.from({ length: pointCount }, (_, i) => ({
    seq: i,
    lat: 41.0 + i * STEP_DEG,
    lng: 29.0,
    accuracyM: 8,
    recordedAt: new Date(START.getTime() + i * 1000),
  }));
}

describe('AntiCheatService', () => {
  let service: AntiCheatService;

  beforeEach(async () => {
    const configStub = { antiCheat: ANTICHEAT_CONFIG } as AppConfigService;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: AppConfigService, useValue: configStub },
        AccuracyCheckService,
        SpeedCheckService,
        TeleportCheckService,
        {
          provide: TRACK_CHECKS,
          useFactory: (
            accuracy: AccuracyCheckService,
            speed: SpeedCheckService,
            teleport: TeleportCheckService,
          ): TrackCheck[] => [accuracy, speed, teleport],
          inject: [
            AccuracyCheckService,
            SpeedCheckService,
            TeleportCheckService,
          ],
        },
        AntiCheatService,
      ],
    }).compile();

    service = module.get(AntiCheatService);
  });

  describe('analyze', () => {
    it('passes an ordinary jog with a full trust score', () => {
      const report = service.analyze(joggingTrack(120), {
        activityType: 'RUN',
      });

      expect(report.verdict).toBe(AntiCheatVerdict.CLEAN);
      expect(report.trustScore).toBe(100);
      expect(report.flags).toHaveLength(0);
      expect(report.cleanPoints).toHaveLength(120);
    });

    it('rejects a track containing a mocked location', () => {
      const points = joggingTrack(120);
      points[40].isMocked = true;

      const report = service.analyze(points, { activityType: 'RUN' });

      expect(report.verdict).toBe(AntiCheatVerdict.REJECTED);
      expect(report.flags.map((flag) => flag.code)).toContain('MOCK_LOCATION');
      // CRITICAL costs 45 points on its own.
      expect(report.trustScore).toBeLessThanOrEqual(55);
    });

    it('flags a teleport and drops the point it lands on', () => {
      const points = joggingTrack(120);
      // ~8 km sideways between two consecutive one-second fixes.
      points[60].lng = 29.1;

      const report = service.analyze(points, { activityType: 'RUN' });

      const codes = report.flags.map((flag) => flag.code);
      expect(codes).toContain('TELEPORT');
      expect(report.verdict).not.toBe(AntiCheatVerdict.CLEAN);
      expect(report.cleanPoints.some((point) => point.seq === 60)).toBe(false);
      expect(report.rejectedPoints).toBeGreaterThan(0);
    });

    it('treats a walk faster than a walker can move as impossible', () => {
      // 3 m/s is a fine jog but well past the 4.5 m/s walking ceiling only
      // once sustained — push it to ~11 m/s so WALK rejects what RUN accepts.
      const points = Array.from({ length: 120 }, (_, i) => ({
        seq: i,
        lat: 41.0 + i * 0.0001,
        lng: 29.0,
        accuracyM: 8,
        recordedAt: new Date(START.getTime() + i * 1000),
      }));

      const asRun = service.analyze(points, { activityType: 'RUN' });
      const asWalk = service.analyze(points, { activityType: 'WALK' });

      expect(asRun.verdict).toBe(AntiCheatVerdict.CLEAN);
      expect(asWalk.flags.length).toBeGreaterThan(0);
    });

    it('marks a run below the distance floor as too short', () => {
      const report = service.analyze(joggingTrack(10), {
        activityType: 'RUN',
      });

      expect(report.flags.map((flag) => flag.code)).toContain('TOO_SHORT');
    });

    it('warns when the track has fewer points than can be scored', () => {
      const report = service.analyze(joggingTrack(3), {
        activityType: 'RUN',
      });

      expect(report.flags.map((flag) => flag.code)).toContain('TOO_FEW_POINTS');
    });

    it('catches a route with no pace variance at all', () => {
      const report = service.analyze(robotTrack(120), {
        activityType: 'RUN',
      });

      expect(report.flags.map((flag) => flag.code)).toContain(
        'SYNTHETIC_REGULARITY',
      );
      // A lone WARNING costs trust but does not yet condemn the run: it takes
      // two of them before the verdict turns SUSPICIOUS.
      expect(report.trustScore).toBeLessThan(100);
      expect(report.verdict).toBe(AntiCheatVerdict.CLEAN);
    });

    it('flags a run recorded on an emulator', () => {
      const report = service.analyze(joggingTrack(120), {
        activityType: 'RUN',
        deviceMeta: { isEmulator: true, platform: 'android' },
      });

      expect(report.flags.map((flag) => flag.code)).toContain(
        'EMULATOR_DEVICE',
      );
    });

    it('is deterministic — the same track always scores the same', () => {
      const points = joggingTrack(120);

      const first = service.analyze(points, { activityType: 'RUN' });
      const second = service.analyze(points, { activityType: 'RUN' });

      expect(second).toEqual(first);
    });

    it('never returns an empty track, even when every point is filthy', () => {
      const points = joggingTrack(20).map((point) => ({
        ...point,
        accuracyM: 500,
      }));

      const report = service.analyze(points, { activityType: 'RUN' });

      expect(report.cleanPoints.length).toBeGreaterThan(0);
      expect(report.flags.map((flag) => flag.code)).toContain('OVER_FILTERED');
    });
  });

  describe('quickCheck', () => {
    it('keeps a clean batch intact and reaches no verdict', () => {
      const result = service.quickCheck(joggingTrack(20), {
        activityType: 'RUN',
      });

      expect(result.accepted).toHaveLength(20);
      expect(result.rejected).toBe(0);
      expect(result.warnings).toHaveLength(0);
    });

    it('reports mocked locations while a run is still in progress', () => {
      const points = joggingTrack(20);
      points[5].isMocked = true;

      const result = service.quickCheck(points, { activityType: 'RUN' });

      expect(result.warnings.map((flag) => flag.code)).toContain(
        'MOCK_LOCATION',
      );
    });

    it('does not apply the length rules that only make sense at finish', () => {
      const result = service.quickCheck(joggingTrack(6), {
        activityType: 'RUN',
      });

      const codes = result.warnings.map((flag) => flag.code);
      expect(codes).not.toContain('TOO_SHORT');
      expect(codes).not.toContain('TOO_FEW_POINTS');
    });
  });
});

import { useQueryClient } from '@tanstack/react-query';
import type { QueryKey } from '@tanstack/react-query';
import type * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';

import { CONFIG } from '@/src/constants/config';
import { describeApiError } from '@/src/hooks/useAuth';
import { useLocationPermission } from '@/src/hooks/useLocationPermission';
import { qk } from '@/src/services/api/queryKeys';
import * as runsApi from '@/src/services/api/runs.api';
import {
  clearBackgroundPoints,
  drainBackgroundPoints,
} from '@/src/services/location/backgroundLocationTask';
import * as locationService from '@/src/services/location/locationService';
import { useRunStore } from '@/src/store/runStore';
import type { RunSessionStatus } from '@/src/store/runStore';
import type { ActivityType, RunSummary, TrackPoint } from '@/src/types/run';

/** GPS confidence buckets shown by `GpsQualityBadge` (İyi / Orta / Zayıf). */
export type GpsQuality = 'good' | 'fair' | 'poor';

const GPS_GOOD_ACCURACY_M = 10;
const GPS_FAIR_ACCURACY_M = 25;

/** Backend `AppendTrackDto` accepts at most 500 points per request. */
const MAX_POINTS_PER_REQUEST = 500;

/** Below this distance a pace figure is meaningless noise. */
const MIN_DISTANCE_FOR_PACE_M = 20;

/** Upper bound on the flush loop performed while finishing a run. */
const MAX_FINISH_FLUSH_ROUNDS = 40;

export interface UseRunSessionResult {
  status: RunSessionStatus;
  runId: string | null;
  activityType: ActivityType;
  distanceM: number;
  durationS: number;
  paceSPerKm: number | null;
  claimedCells: string[];
  gpsAccuracy: number | null;
  gpsQuality: GpsQuality;
  droppedPoints: number;
  pendingCount: number;
  isFlushing: boolean;
  isStarting: boolean;
  isFinishing: boolean;
  error: string | null;
  start: (activityType?: ActivityType) => Promise<boolean>;
  pause: () => void;
  resume: () => void;
  finish: () => Promise<RunSummary | null>;
  cancel: () => Promise<void>;
}

export function gpsQualityOf(accuracyM: number | null): GpsQuality {
  if (accuracyM === null || !Number.isFinite(accuracyM)) return 'poor';
  if (accuracyM <= GPS_GOOD_ACCURACY_M) return 'good';
  if (accuracyM <= GPS_FAIR_ACCURACY_M) return 'fair';
  return 'poor';
}

/** Seconds per kilometre, or null while the track is still too short to be meaningful. */
export function paceFrom(distanceM: number, durationS: number): number | null {
  if (distanceM < MIN_DISTANCE_FOR_PACE_M || durationS <= 0) return null;
  return durationS / (distanceM / 1000);
}

/**
 * `qk` namespaces every key under `['kosfet', <family>, …]`, so the two-segment
 * prefix invalidates exactly one family (React Query prefix-matches keys).
 */
function keyFamily(key: QueryKey): QueryKey {
  return Array.isArray(key) ? key.slice(0, 2) : key;
}

/**
 * The live-run orchestrator: permissions → start → watch → batched upload → finish.
 * Every subscription and interval it creates is torn down on unmount.
 */
export function useRunSession(): UseRunSessionResult {
  const queryClient = useQueryClient();
  const { request: requestPermission } = useLocationPermission();

  const status = useRunStore((s) => s.status);
  const runId = useRunStore((s) => s.runId);
  const activityType = useRunStore((s) => s.activityType);
  const distanceM = useRunStore((s) => s.distanceM);
  const durationS = useRunStore((s) => s.durationS);
  const claimedCells = useRunStore((s) => s.claimedCells);
  const gpsAccuracy = useRunStore((s) => s.gpsAccuracy);
  const droppedPoints = useRunStore((s) => s.droppedPoints);
  const pendingCount = useRunStore((s) => s.pendingPoints.length);

  const [isFlushing, setIsFlushing] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const watcherRef = useRef<Location.LocationSubscription | null>(null);
  const flushingRef = useRef(false);
  const lastFlushAtRef = useRef<number>(Date.now());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const safeSetError = useCallback((message: string | null) => {
    if (mountedRef.current) setError(message);
  }, []);

  /** Tear down the GPS watcher and the background task. Safe to call twice. */
  const stopTracking = useCallback(async () => {
    watcherRef.current?.remove();
    watcherRef.current = null;
    try {
      await locationService.stopBackgroundTracking();
    } catch {
      // The background task may already be unregistered.
    }
  }, []);

  /** Move everything the background task collected into the run buffer. */
  const drainBackground = useCallback(() => {
    const locations = drainBackgroundPoints();
    if (locations.length === 0) return;
    const addPoint = useRunStore.getState().addPoint;
    for (const location of locations) {
      addPoint(locationService.toTrackPoint(location, 0));
    }
  }, []);

  /**
   * Upload one batch of buffered points. Overlapping calls are dropped; a failed
   * upload leaves the batch queued so the next tick retries it (offline tolerant).
   */
  const flush = useCallback(async (): Promise<boolean> => {
    if (flushingRef.current) return false;

    const state = useRunStore.getState();
    if (!state.runId || state.pendingPoints.length === 0) return true;

    const batch: TrackPoint[] = state.pendingPoints.slice(0, MAX_POINTS_PER_REQUEST);
    flushingRef.current = true;
    if (mountedRef.current) setIsFlushing(true);

    try {
      await runsApi.appendTrack(state.runId, batch);
      useRunStore.getState().markFlushed(batch.length);
      lastFlushAtRef.current = Date.now();
      safeSetError(null);
      return true;
    } catch {
      // Keep the batch queued and back off until the next interval window.
      lastFlushAtRef.current = Date.now();
      safeSetError('Konum verisi gönderilemedi, bağlantı gelince tekrar denenecek.');
      return false;
    } finally {
      flushingRef.current = false;
      if (mountedRef.current) setIsFlushing(false);
    }
  }, [safeSetError]);

  /** One second of run time: duration, background drain, and the interval flush. */
  const onTick = useCallback(async () => {
    useRunStore.getState().tick();
    drainBackground();

    const state = useRunStore.getState();
    if (state.pendingPoints.length === 0) return;
    const dueByCount = state.pendingPoints.length >= CONFIG.TRACK_FLUSH_POINT_COUNT;
    const dueByTime = Date.now() - lastFlushAtRef.current >= CONFIG.TRACK_FLUSH_INTERVAL_MS;
    if (dueByCount || dueByTime) await flush();
  }, [flush, drainBackground]);

  // 1 Hz ticker — only while the run is genuinely in progress.
  useEffect(() => {
    if (status !== 'active') return;
    const id = setInterval(() => {
      void onTick();
    }, 1000);
    return () => clearInterval(id);
  }, [status, onTick]);

  // Immediate flush as soon as the buffer crosses the point threshold.
  useEffect(() => {
    if (status !== 'active' && status !== 'paused') return;
    if (pendingCount < CONFIG.TRACK_FLUSH_POINT_COUNT) return;
    void flush();
  }, [pendingCount, status, flush]);

  // Global teardown: never leave a GPS watcher running behind the screen.
  useEffect(() => {
    return () => {
      watcherRef.current?.remove();
      watcherRef.current = null;
    };
  }, []);

  const invalidateAfterRun = useCallback(async () => {
    const families: QueryKey[] = [
      keyFamily(qk.territories('any')),
      keyFamily(qk.leaderboard({})),
      keyFamily(qk.me()),
      keyFamily(qk.runs()),
      keyFamily(qk.user('any')),
    ];
    const seen = new Set<string>();
    const unique = families.filter((key) => {
      const id = JSON.stringify(key);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    await Promise.all(unique.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  }, [queryClient]);

  const start = useCallback(
    async (nextActivityType: ActivityType = 'RUN'): Promise<boolean> => {
      if (useRunStore.getState().status !== 'idle') return false;

      setIsStarting(true);
      safeSetError(null);
      try {
        const permission = await requestPermission();
        if (!permission.foreground) {
          safeSetError('Koşuyu başlatmak için konum izni gerekli.');
          return false;
        }

        useRunStore.getState().beginCountdown(nextActivityType);
        clearBackgroundPoints();

        const firstFix = await locationService.getCurrentPosition();

        const startPayload = {
          activityType: nextActivityType,
          startedAt: new Date().toISOString(),
          lat: firstFix?.lat,
          lng: firstFix?.lng,
          deviceMeta: locationService.getDeviceMeta(),
        };

        const started = await runsApi.startRun(startPayload);
        useRunStore.getState().startRun(started.runId, nextActivityType);
        lastFlushAtRef.current = Date.now();

        watcherRef.current = await locationService.watchPosition((location) => {
          useRunStore.getState().addPoint(locationService.toTrackPoint(location, 0));
        });

        try {
          await locationService.startBackgroundTracking();
        } catch {
          // Foreground-only tracking still records the run.
        }

        await queryClient.invalidateQueries({ queryKey: qk.activeRun() });
        return true;
      } catch (e) {
        await stopTracking();
        useRunStore.getState().reset();
        safeSetError(describeApiError(e, 'Koşu başlatılamadı.'));
        return false;
      } finally {
        if (mountedRef.current) setIsStarting(false);
      }
    },
    [requestPermission, queryClient, stopTracking, safeSetError],
  );

  const pause = useCallback(() => {
    drainBackground();
    useRunStore.getState().pause();
    void flush();
  }, [flush, drainBackground]);

  const resume = useCallback(() => {
    useRunStore.getState().resume();
  }, []);

  const finish = useCallback(async (): Promise<RunSummary | null> => {
    const store = useRunStore.getState();
    const currentRunId = store.runId;
    if (!currentRunId || store.status === 'idle' || store.status === 'finishing') return null;

    const previousStatus = store.status;
    try {
      await stopTracking();

      // Absorb anything the background task collected after the last tick, then
      // freeze the session so no further sample can enter the buffer.
      if (previousStatus === 'active') drainBackground();
      useRunStore.getState().setStatus('finishing');
      setIsFinishing(true);
      safeSetError(null);

      // Drain the upload queue; stop as soon as a batch fails to shrink it.
      for (let round = 0; round < MAX_FINISH_FLUSH_ROUNDS; round += 1) {
        const before = useRunStore.getState().pendingPoints.length;
        if (before === 0) break;
        const ok = await flush();
        if (!ok) break;
        if (useRunStore.getState().pendingPoints.length >= before) break;
      }

      const remaining = useRunStore.getState().pendingPoints.slice(0, MAX_POINTS_PER_REQUEST);
      // No endLat/endLng here: the server derives the finish position from the
      // last accepted track point, and its validator rejects any field the DTO
      // does not declare.
      const finishPayload = {
        points: remaining,
        finishedAt: new Date().toISOString(),
        deviceMeta: locationService.getDeviceMeta(),
      };

      const summary = await runsApi.finishRun(currentRunId, finishPayload);

      await invalidateAfterRun();
      clearBackgroundPoints();
      useRunStore.getState().reset();
      return summary;
    } catch (e) {
      // Leave the run recoverable so the user can retry finishing.
      useRunStore.getState().setStatus(previousStatus === 'active' ? 'paused' : previousStatus);
      safeSetError(describeApiError(e, 'Koşu tamamlanamadı. Tekrar deneyin.'));
      return null;
    } finally {
      if (mountedRef.current) setIsFinishing(false);
    }
  }, [flush, stopTracking, drainBackground, invalidateAfterRun, safeSetError]);

  const cancel = useCallback(async (): Promise<void> => {
    const currentRunId = useRunStore.getState().runId;
    useRunStore.getState().setStatus('finishing');
    await stopTracking();
    clearBackgroundPoints();

    if (currentRunId) {
      try {
        await runsApi.cancelRun(currentRunId);
      } catch {
        // The server sweeps abandoned runs; a failed cancel is not fatal.
      }
    }

    useRunStore.getState().reset();
    safeSetError(null);
    await queryClient.invalidateQueries({ queryKey: qk.activeRun() });
  }, [stopTracking, queryClient, safeSetError]);

  return {
    status,
    runId,
    activityType,
    distanceM,
    durationS,
    paceSPerKm: paceFrom(distanceM, durationS),
    claimedCells,
    gpsAccuracy,
    gpsQuality: gpsQualityOf(gpsAccuracy),
    droppedPoints,
    pendingCount,
    isFlushing,
    isStarting,
    isFinishing,
    error,
    start,
    pause,
    resume,
    finish,
    cancel,
  };
}

export default useRunSession;

import { create } from 'zustand';

import { isPointAcceptable } from '@/src/services/location/locationService';
import type { ActivityType, TrackPoint } from '@/src/types/run';
import type { GeoPoint } from '@/src/utils/geo';
import { haversineMeters } from '@/src/utils/geo';
import { cellsForTrack } from '@/src/utils/h3';

/** Re-exported so screens can pre-validate a sample with the same gate the store uses. */
export { isPointAcceptable };

/** Lifecycle of the live run session. */
export type RunSessionStatus = 'idle' | 'countdown' | 'active' | 'paused' | 'finishing';

/** Hard cap on the in-memory track buffer (~5.5 h at 1 Hz). */
export const MAX_BUFFERED_POINTS = 20000;

/** How many trailing points are re-hexed on every new sample. */
const CELL_RECOMPUTE_WINDOW = 40;

export interface RunState {
  runId: string | null;
  status: RunSessionStatus;
  activityType: ActivityType;
  startedAt: number | null;

  /** Full accepted track, capped at `MAX_BUFFERED_POINTS`. */
  points: TrackPoint[];
  /** Accepted points not yet acknowledged by the server. */
  pendingPoints: TrackPoint[];
  /** Monotonic sequence number handed to the next accepted point. */
  seq: number;

  distanceM: number;
  durationS: number;
  lastPoint: TrackPoint | null;
  claimedCells: string[];
  gpsAccuracy: number | null;
  droppedPoints: number;

  /** Accumulated paused time in ms, excluded from `durationS`. */
  pausedMs: number;
  /** Wall-clock instant the current pause began, null while running. */
  pausedAt: number | null;

  beginCountdown: (activityType?: ActivityType) => void;
  startRun: (runId: string, activityType: ActivityType) => void;
  addPoint: (point: TrackPoint) => void;
  markFlushed: (count: number) => void;
  tick: () => void;
  pause: () => void;
  resume: () => void;
  setStatus: (status: RunSessionStatus) => void;
  reset: () => void;
}

type RunSnapshot = Omit<
  RunState,
  | 'beginCountdown'
  | 'startRun'
  | 'addPoint'
  | 'markFlushed'
  | 'tick'
  | 'pause'
  | 'resume'
  | 'setStatus'
  | 'reset'
>;

const initialState: RunSnapshot = {
  runId: null,
  status: 'idle',
  activityType: 'RUN',
  startedAt: null,
  points: [],
  pendingPoints: [],
  seq: 0,
  distanceM: 0,
  durationS: 0,
  lastPoint: null,
  claimedCells: [],
  gpsAccuracy: null,
  droppedPoints: 0,
  pausedMs: 0,
  pausedAt: null,
};

function appendCapped(points: TrackPoint[], point: TrackPoint): TrackPoint[] {
  if (points.length < MAX_BUFFERED_POINTS) return [...points, point];
  return [...points.slice(points.length - MAX_BUFFERED_POINTS + 1), point];
}

function elapsedSeconds(startedAt: number | null, pausedMs: number, pausedAt: number | null): number {
  if (startedAt === null) return 0;
  const now = pausedAt ?? Date.now();
  return Math.max(0, Math.floor((now - startedAt - pausedMs) / 1000));
}

export const useRunStore = create<RunState>((set, get) => ({
  ...initialState,

  beginCountdown: (activityType?: ActivityType) => {
    set({
      ...initialState,
      activityType: activityType ?? get().activityType,
      status: 'countdown',
    });
  },

  startRun: (runId: string, activityType: ActivityType) => {
    set({
      ...initialState,
      runId,
      activityType,
      status: 'active',
      startedAt: Date.now(),
    });
  },

  addPoint: (point: TrackPoint) => {
    const state = get();
    if (state.status !== 'active') return;

    if (!isPointAcceptable(point, state.lastPoint)) {
      set({
        droppedPoints: state.droppedPoints + 1,
        gpsAccuracy:
          typeof point?.accuracyM === 'number' && Number.isFinite(point.accuracyM)
            ? point.accuracyM
            : state.gpsAccuracy,
      });
      return;
    }

    const stored: TrackPoint = { ...point, seq: state.seq };
    const nextPoints = appendCapped(state.points, stored);

    const addedDistance = state.lastPoint
      ? haversineMeters(state.lastPoint.lat, state.lastPoint.lng, stored.lat, stored.lng)
      : 0;

    // Incrementally re-hex only the tail of the track and union into the claimed set.
    const window: GeoPoint[] = nextPoints
      .slice(Math.max(0, nextPoints.length - CELL_RECOMPUTE_WINDOW))
      .map((p) => ({ lat: p.lat, lng: p.lng }));

    let claimedCells = state.claimedCells;
    const claimed = new Set(state.claimedCells);
    let grew = false;
    for (const cell of cellsForTrack(window)) {
      if (!claimed.has(cell)) {
        claimed.add(cell);
        grew = true;
      }
    }
    if (grew) claimedCells = Array.from(claimed);

    set({
      points: nextPoints,
      pendingPoints: [...state.pendingPoints, stored],
      seq: state.seq + 1,
      distanceM: state.distanceM + addedDistance,
      durationS: elapsedSeconds(state.startedAt, state.pausedMs, null),
      lastPoint: stored,
      claimedCells,
      gpsAccuracy:
        typeof stored.accuracyM === 'number' && Number.isFinite(stored.accuracyM)
          ? stored.accuracyM
          : state.gpsAccuracy,
    });
  },

  markFlushed: (count: number) => {
    if (!Number.isFinite(count) || count <= 0) return;
    set((state) => ({ pendingPoints: state.pendingPoints.slice(count) }));
  },

  tick: () => {
    const state = get();
    if (state.startedAt === null) return;
    if (state.status !== 'active') return;
    const durationS = elapsedSeconds(state.startedAt, state.pausedMs, null);
    if (durationS !== state.durationS) set({ durationS });
  },

  pause: () => {
    const state = get();
    if (state.status !== 'active') return;
    set({ status: 'paused', pausedAt: Date.now() });
  },

  resume: () => {
    const state = get();
    if (state.status !== 'paused') return;
    const pausedMs = state.pausedAt !== null ? state.pausedMs + (Date.now() - state.pausedAt) : state.pausedMs;
    set({
      status: 'active',
      pausedAt: null,
      pausedMs,
      // A gap in the track must not be measured as a sprint.
      lastPoint: null,
      durationS: elapsedSeconds(state.startedAt, pausedMs, null),
    });
  },

  setStatus: (status: RunSessionStatus) => {
    set({ status });
  },

  reset: () => {
    set({ ...initialState });
  },
}));

export default useRunStore;

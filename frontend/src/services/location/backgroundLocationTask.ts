import type * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { CONFIG } from '@/src/constants/config';

/**
 * Background location task definition.
 *
 * `TaskManager.defineTask` MUST run during module evaluation (before the native
 * side ever fires the task), so this module has no side-effect-free entry point:
 * importing it is what registers the handler.
 *
 * It deliberately imports NOTHING from the zustand stores — the task can execute
 * in a fresh JS context where no React tree exists, and importing the stores would
 * also create a cycle (store → locationService → task → store). Instead it parks
 * received samples in a module-level ring buffer that the foreground drains via
 * `drainBackgroundPoints()`.
 */

/** Payload delivered by expo-location to the background task. */
export interface BackgroundLocationTaskData {
  locations: Location.LocationObject[];
}

/** Hard cap so a long screen-off run can never grow the buffer without bound. */
const MAX_BUFFERED_POINTS = 5000;

const buffer: Location.LocationObject[] = [];

function isTaskData(value: unknown): value is BackgroundLocationTaskData {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<BackgroundLocationTaskData>;
  return Array.isArray(candidate.locations);
}

function pushLocations(locations: Location.LocationObject[]): void {
  for (const location of locations) {
    if (
      !location ||
      typeof location.timestamp !== 'number' ||
      !location.coords ||
      typeof location.coords.latitude !== 'number' ||
      typeof location.coords.longitude !== 'number'
    ) {
      continue;
    }
    buffer.push(location);
  }
  if (buffer.length > MAX_BUFFERED_POINTS) {
    buffer.splice(0, buffer.length - MAX_BUFFERED_POINTS);
  }
}

// --- side effect: define the task exactly once, at module scope -------------
if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(CONFIG.BACKGROUND_LOCATION_TASK)) {
  TaskManager.defineTask<BackgroundLocationTaskData>(
    CONFIG.BACKGROUND_LOCATION_TASK,
    async ({ data, error }) => {
      if (error) {
        // Nothing actionable here: the foreground watcher stays authoritative.
        return;
      }
      if (isTaskData(data)) {
        pushLocations(data.locations);
      }
    },
  );
}

/**
 * Idempotent no-op whose only purpose is to guarantee this module was evaluated
 * (and therefore that `defineTask` has run) from call sites that would otherwise
 * have their import elided.
 */
export function registerBackgroundTask(): void {
  // The `defineTask` call above already ran as a module side effect.
}

/** True when the background task handler is registered in this JS context. */
export function isBackgroundTaskDefined(): boolean {
  if (Platform.OS === 'web') return false;
  return TaskManager.isTaskDefined(CONFIG.BACKGROUND_LOCATION_TASK);
}

/** Number of samples waiting to be drained. */
export function backgroundPointCount(): number {
  return buffer.length;
}

/** Take every buffered background sample and empty the buffer. */
export function drainBackgroundPoints(): Location.LocationObject[] {
  if (buffer.length === 0) return [];
  return buffer.splice(0, buffer.length);
}

/** Drop buffered samples without consuming them (run cancelled / finished). */
export function clearBackgroundPoints(): void {
  buffer.length = 0;
}

export default registerBackgroundTask;

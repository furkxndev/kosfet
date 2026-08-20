import * as Application from 'expo-application';
import * as Device from 'expo-device';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { CONFIG } from '@/src/constants/config';
import { registerBackgroundTask } from '@/src/services/location/backgroundLocationTask';
import { palette } from '@/src/theme/colors';
import type { TrackPoint } from '@/src/types/run';
import { haversineMeters } from '@/src/utils/geo';

/** A GPS sample before it is assigned its position in the run's track. */
export type TrackPointLike = Omit<TrackPoint, 'seq'>;

/** Device fingerprint sent with `POST /runs/start` and `POST /runs/:id/finish`. */
export interface DeviceMeta {
  isEmulator: boolean;
  platform: string;
  osVersion?: string;
  appVersion?: string;
}

/** Result of the two-step permission flow. */
export interface LocationPermissionState {
  foreground: boolean;
  background: boolean;
}

const CURRENT_POSITION_TIMEOUT_MS = 10000;

const WATCH_OPTIONS: Location.LocationOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: CONFIG.LOCATION_TIME_INTERVAL_MS,
  distanceInterval: CONFIG.LOCATION_DISTANCE_INTERVAL_M,
  mayShowUserSettingsDialog: true,
};

/**
 * Ask for foreground location and — only when that was granted — for background
 * location. `requestBackgroundPermissionsAsync` throws outright on some Android
 * OEM builds and in Expo Go, so it is always wrapped.
 */
export async function requestPermissions(): Promise<LocationPermissionState> {
  let foreground = false;
  try {
    const response = await Location.requestForegroundPermissionsAsync();
    foreground = response.granted === true;
  } catch {
    foreground = false;
  }

  if (!foreground) {
    return { foreground: false, background: false };
  }

  let background = false;
  try {
    const response = await Location.requestBackgroundPermissionsAsync();
    background = response.granted === true;
  } catch {
    background = false;
  }

  return { foreground, background };
}

/** Current permission state without prompting the user. */
export async function getPermissions(): Promise<LocationPermissionState> {
  let foreground = false;
  let background = false;
  try {
    foreground = (await Location.getForegroundPermissionsAsync()).granted === true;
  } catch {
    foreground = false;
  }
  try {
    background = (await Location.getBackgroundPermissionsAsync()).granted === true;
  } catch {
    background = false;
  }
  return { foreground, background };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise<T | null>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/** One high-accuracy fix, or `null` when it fails or takes longer than 10 s. */
export async function getCurrentPosition(): Promise<TrackPointLike | null> {
  const location = await withTimeout(
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.BestForNavigation }),
    CURRENT_POSITION_TIMEOUT_MS,
  );
  if (!location) return null;
  const point = toTrackPoint(location, 0);
  const { lat, lng, altitude, accuracyM, speedMps, headingDeg, recordedAt, isMocked } = point;
  return { lat, lng, altitude, accuracyM, speedMps, headingDeg, recordedAt, isMocked };
}

/** Foreground position stream. Caller owns the returned subscription. */
export function watchPosition(
  cb: (location: Location.LocationObject) => void,
): Promise<Location.LocationSubscription> {
  return Location.watchPositionAsync(WATCH_OPTIONS, cb);
}

/**
 * Start screen-off tracking through the TaskManager task. Resolves `false` when
 * background permission is missing or the platform cannot support it.
 */
export async function startBackgroundTracking(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  // Guarantees `TaskManager.defineTask` has run before the task can fire.
  registerBackgroundTask();

  try {
    const permission = await Location.getBackgroundPermissionsAsync();
    if (permission.granted !== true) return false;

    const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
      CONFIG.BACKGROUND_LOCATION_TASK,
    );
    if (alreadyRunning) return true;

    await Location.startLocationUpdatesAsync(CONFIG.BACKGROUND_LOCATION_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: CONFIG.LOCATION_TIME_INTERVAL_MS,
      distanceInterval: CONFIG.LOCATION_DISTANCE_INTERVAL_M,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      activityType: Location.ActivityType.Fitness,
      foregroundService: {
        notificationTitle: 'Koşfet koşunu kaydediyor',
        notificationBody: 'Bölge fethi devam ediyor.',
        notificationColor: palette.primary,
        killServiceOnDestroy: false,
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** Stop screen-off tracking. Safe to call when it was never started. */
export async function stopBackgroundTracking(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const running = await Location.hasStartedLocationUpdatesAsync(CONFIG.BACKGROUND_LOCATION_TASK);
    if (running) {
      await Location.stopLocationUpdatesAsync(CONFIG.BACKGROUND_LOCATION_TASK);
    }
  } catch {
    // Already stopped, or the task was never registered on this platform.
  }
}

/** True when the background location updates are currently running. */
export async function isBackgroundTrackingActive(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return await Location.hasStartedLocationUpdatesAsync(CONFIG.BACKGROUND_LOCATION_TASK);
  } catch {
    return false;
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Map an expo-location sample onto the domain `TrackPoint` the API expects. */
export function toTrackPoint(loc: Location.LocationObject, seq: number): TrackPoint {
  const coords = loc.coords;
  const timestamp = isNum(loc.timestamp) ? loc.timestamp : Date.now();

  const point: TrackPoint = {
    seq,
    lat: coords.latitude,
    lng: coords.longitude,
    recordedAt: new Date(timestamp).toISOString(),
  };

  if (isNum(coords.altitude)) point.altitude = coords.altitude;
  if (isNum(coords.accuracy) && coords.accuracy >= 0) point.accuracyM = coords.accuracy;
  if (isNum(coords.speed) && coords.speed >= 0) point.speedMps = coords.speed;
  if (isNum(coords.heading) && coords.heading >= 0) point.headingDeg = coords.heading;
  if (loc.mocked === true) point.isMocked = true;

  return point;
}

/**
 * Client-side mirror of the backend anti-cheat gate: reject mocked samples,
 * poor accuracy, impossible speeds and non-monotonic timestamps before they ever
 * reach the upload buffer.
 */
export function isPointAcceptable(p: TrackPoint, prev: TrackPoint | null): boolean {
  if (!p || !isNum(p.lat) || !isNum(p.lng)) return false;
  if (Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return false;
  if (p.isMocked === true) return false;
  if (isNum(p.accuracyM) && p.accuracyM > CONFIG.MAX_ACCURACY_M) return false;
  if (isNum(p.speedMps) && p.speedMps > CONFIG.MAX_SPEED_MPS) return false;

  const at = Date.parse(p.recordedAt);
  if (!Number.isFinite(at)) return false;

  if (!prev) return true;

  const prevAt = Date.parse(prev.recordedAt);
  if (!Number.isFinite(prevAt)) return true;
  if (at <= prevAt) return false;

  const dtS = (at - prevAt) / 1000;
  const distanceM = haversineMeters(prev.lat, prev.lng, p.lat, p.lng);
  if (dtS > 0 && distanceM / dtS > CONFIG.MAX_SPEED_MPS) return false;

  return true;
}

/** Device fingerprint used by the backend anti-cheat (emulator detection). */
export function getDeviceMeta(): DeviceMeta {
  const meta: DeviceMeta = {
    isEmulator: Device.isDevice !== true,
    platform: Device.osName ?? Platform.OS,
  };
  if (typeof Device.osVersion === 'string' && Device.osVersion.length > 0) {
    meta.osVersion = Device.osVersion;
  }
  if (
    typeof Application.nativeApplicationVersion === 'string' &&
    Application.nativeApplicationVersion.length > 0
  ) {
    meta.appVersion = Application.nativeApplicationVersion;
  }
  return meta;
}

export const locationService = {
  requestPermissions,
  getPermissions,
  getCurrentPosition,
  watchPosition,
  startBackgroundTracking,
  stopBackgroundTracking,
  isBackgroundTrackingActive,
  toTrackPoint,
  isPointAcceptable,
  getDeviceMeta,
};

export default locationService;

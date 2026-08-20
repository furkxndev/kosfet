import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Port the API listens on. Keep in sync with backend `PORT` / docker-compose. */
const API_PORT = 3000;
const API_PREFIX = '/api/v1';

const DEV_FALLBACK_URL =
  Platform.OS === 'android'
    ? `http://10.0.2.2:${API_PORT}${API_PREFIX}`
    : `http://localhost:${API_PORT}${API_PREFIX}`;

/**
 * Derives the API host from whichever machine is serving the Metro bundle.
 *
 * During development the API runs on the same machine as the dev server, so the
 * dev server's own address is the right host — and unlike a hard-coded IP in
 * `.env`, it follows the laptop from Wi-Fi to hotspot to a different network
 * without anyone having to remember to edit a file. A phone that can load the
 * bundle can, by construction, reach this address.
 *
 * Returns null outside Expo Go / dev builds, where no dev server exists.
 */
function apiHostFromDevServer(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    // Older/alternate shapes still seen in some Expo Go builds.
    (Constants.expoGoConfig as { debuggerHost?: string } | undefined)?.debuggerHost ??
    (Constants.manifest2 as { extra?: { expoGo?: { debuggerHost?: string } } } | undefined)?.extra
      ?.expoGo?.debuggerHost;

  const host = typeof hostUri === 'string' ? hostUri.split(':')[0]?.trim() : undefined;
  if (!host || host === 'localhost' || host === '127.0.0.1') {
    return null;
  }
  return `http://${host}:${API_PORT}${API_PREFIX}`;
}

/**
 * Resolution order: an explicit `EXPO_PUBLIC_API_URL` always wins (that is how
 * staging and production builds are pointed at a real server); otherwise fall
 * back to the dev server's host, and finally to localhost.
 */
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  const explicit =
    typeof fromEnv === 'string' && fromEnv.trim().length > 0 ? fromEnv.trim() : null;
  const raw = explicit ?? apiHostFromDevServer() ?? DEV_FALLBACK_URL;
  return raw.replace(/\/+$/, '');
}

/** Base URL of the Koşfet REST API, including the `/api/v1` prefix. */
export const API_BASE_URL: string = resolveBaseUrl();

export const CONFIG = {
  /** H3 resolution used for territory cells (avg ≈ 2.150 m², kenar ≈ 24,6 m). */
  H3_RESOLUTION: 11,
  /** gridDisk ring claimed around every traversed cell. */
  H3_CAPTURE_RING: 1,

  /** Upload the local track buffer at least this often. */
  TRACK_FLUSH_INTERVAL_MS: 15000,
  /** ...or as soon as this many buffered points accumulate. */
  TRACK_FLUSH_POINT_COUNT: 20,

  /** expo-location watchPositionAsync tuning. */
  LOCATION_TIME_INTERVAL_MS: 1000,
  LOCATION_DISTANCE_INTERVAL_M: 5,

  /** Client-side mirror of the backend anti-cheat thresholds. */
  MAX_ACCURACY_M: 35,
  MAX_SPEED_MPS: 12.5,

  /** Map viewport fetching. */
  MAP_FETCH_DEBOUNCE_MS: 400,
  MAX_RENDERED_POLYGONS: 1200,
  /** Above this latitude delta the viewport is too zoomed-out to fetch. */
  MAX_FETCH_LAT_DELTA: 0.12,

  /** expo-task-manager task name for background tracking. */
  BACKGROUND_LOCATION_TASK: 'kosfet-background-location',
} as const;

export type AppConfig = typeof CONFIG;

export default CONFIG;

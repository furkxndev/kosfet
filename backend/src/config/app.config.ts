import { registerAs } from '@nestjs/config';

/* -------------------------------------------------------------------------- */
/*  Env parsing helpers                                                        */
/* -------------------------------------------------------------------------- */

export function envInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value === null || value.trim() === '') {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Same parsing as {@link envInt} but keeps the fractional part
 * (used for speed / acceleration thresholds such as 12.5 m/s).
 */
export function envNumber(value: string | undefined, fallback: number): number {
  return envInt(value, fallback);
}

export function envBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === null || value.trim() === '') {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) {
    return true;
  }
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) {
    return false;
  }
  return fallback;
}

export function envList(
  value: string | undefined,
  fallback: string[],
): string[] {
  if (value === undefined || value === null || value.trim() === '') {
    return fallback;
  }
  const items = value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return items.length > 0 ? items : fallback;
}

export function envString(value: string | undefined, fallback: string): string {
  if (value === undefined || value === null || value.trim() === '') {
    return fallback;
  }
  return value.trim();
}

/* -------------------------------------------------------------------------- */
/*  Typed shapes                                                               */
/* -------------------------------------------------------------------------- */

export interface AppConfig {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
  swaggerEnabled: boolean;
}

export interface DatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  name: string;
  synchronize: boolean;
  logging: boolean;
  /** Managed Postgres providers almost always require TLS. */
  ssl: boolean;
  /**
   * Verify the server certificate. Only turn this off for providers that hand
   * out self-signed certs (Heroku, some Render tiers) — it disables the check
   * that makes TLS worth having.
   */
  sslRejectUnauthorized: boolean;
}

export interface JwtConfig {
  accessSecret: string;
  accessTtl: string;
  refreshSecret: string;
  refreshTtl: string;
}

export interface ThrottleConfig {
  /** Window length in seconds. */
  ttl: number;
  /** Max requests allowed inside the window. */
  limit: number;
}

export interface H3Config {
  resolution: number;
  captureRing: number;
}

export interface AntiCheatConfig {
  maxAccuracyM: number;
  maxSpeedMpsRun: number;
  maxSpeedMpsWalk: number;
  maxJumpM: number;
  maxAccelMps2: number;
  minDistanceM: number;
  minDurationS: number;
}

export const APP_CONFIG_KEY = 'app';
export const DATABASE_CONFIG_KEY = 'database';
export const JWT_CONFIG_KEY = 'jwt';
export const THROTTLE_CONFIG_KEY = 'throttle';
export const H3_CONFIG_KEY = 'h3';
export const ANTICHEAT_CONFIG_KEY = 'anticheat';

/* -------------------------------------------------------------------------- */
/*  Namespaces                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * True when NODE_ENV says production. Read directly from `process.env` because
 * the defaults below have to be decided before any config namespace exists.
 */
function isProductionEnv(): boolean {
  return envString(process.env.NODE_ENV, 'development') === 'production';
}

export const appConfig = registerAs<AppConfig>(APP_CONFIG_KEY, () => ({
  nodeEnv: envString(process.env.NODE_ENV, 'development'),
  port: envInt(process.env.PORT, 3000),
  apiPrefix: envString(process.env.API_PREFIX, 'api/v1'),
  corsOrigins: envList(process.env.CORS_ORIGINS, ['*']),
  // Swagger documents every endpoint and its payload shape: handy locally,
  // free reconnaissance in production. Opt in explicitly there.
  swaggerEnabled: envBool(process.env.SWAGGER_ENABLED, !isProductionEnv()),
}));

export const databaseConfig = registerAs<DatabaseConfig>(
  DATABASE_CONFIG_KEY,
  () => ({
    host: envString(process.env.DB_HOST, 'localhost'),
    port: envInt(process.env.DB_PORT, 5432),
    username: envString(process.env.DB_USERNAME, 'kosfet'),
    password: envString(process.env.DB_PASSWORD, 'kosfet'),
    name: envString(process.env.DB_NAME, 'kosfet'),
    // Auto-syncing a production schema silently drops columns and the data in
    // them. Migrations are the only supported path there.
    synchronize: envBool(process.env.DB_SYNCHRONIZE, !isProductionEnv()),
    logging: envBool(process.env.DB_LOGGING, false),
    ssl: envBool(process.env.DB_SSL, false),
    sslRejectUnauthorized: envBool(
      process.env.DB_SSL_REJECT_UNAUTHORIZED,
      true,
    ),
  }),
);

/**
 * Insecure placeholders used ONLY when NODE_ENV !== production and the real
 * secrets are absent, so that a freshly cloned repo boots. AppConfigService
 * refuses to start in production while these are in effect.
 */
export const DEV_ACCESS_SECRET_FALLBACK = 'kosfet-dev-access-secret-do-not-use';
export const DEV_REFRESH_SECRET_FALLBACK =
  'kosfet-dev-refresh-secret-do-not-use';

export const jwtConfig = registerAs<JwtConfig>(JWT_CONFIG_KEY, () => ({
  accessSecret: envString(
    process.env.JWT_ACCESS_SECRET,
    DEV_ACCESS_SECRET_FALLBACK,
  ),
  accessTtl: envString(process.env.JWT_ACCESS_TTL, '15m'),
  refreshSecret: envString(
    process.env.JWT_REFRESH_SECRET,
    DEV_REFRESH_SECRET_FALLBACK,
  ),
  refreshTtl: envString(process.env.JWT_REFRESH_TTL, '30d'),
}));

export const throttleConfig = registerAs<ThrottleConfig>(
  THROTTLE_CONFIG_KEY,
  () => ({
    ttl: envInt(process.env.THROTTLE_TTL, 60),
    limit: envInt(process.env.THROTTLE_LIMIT, 120),
  }),
);

export const h3Config = registerAs<H3Config>(H3_CONFIG_KEY, () => ({
  resolution: envInt(process.env.H3_RESOLUTION, 10),
  captureRing: envInt(process.env.H3_CAPTURE_RING, 1),
}));

export const antiCheatConfig = registerAs<AntiCheatConfig>(
  ANTICHEAT_CONFIG_KEY,
  () => ({
    maxAccuracyM: envNumber(process.env.ANTICHEAT_MAX_ACCURACY_M, 35),
    maxSpeedMpsRun: envNumber(process.env.ANTICHEAT_MAX_SPEED_MPS_RUN, 12.5),
    maxSpeedMpsWalk: envNumber(process.env.ANTICHEAT_MAX_SPEED_MPS_WALK, 4.5),
    maxJumpM: envNumber(process.env.ANTICHEAT_MAX_JUMP_M, 150),
    maxAccelMps2: envNumber(process.env.ANTICHEAT_MAX_ACCEL_MPS2, 6),
    minDistanceM: envNumber(process.env.ANTICHEAT_MIN_DISTANCE_M, 100),
    minDurationS: envInt(process.env.ANTICHEAT_MIN_DURATION_S, 30),
  }),
);

export const configurations = [
  appConfig,
  databaseConfig,
  jwtConfig,
  throttleConfig,
  h3Config,
  antiCheatConfig,
];

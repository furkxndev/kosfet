import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ANTICHEAT_CONFIG_KEY,
  APP_CONFIG_KEY,
  AntiCheatConfig,
  AppConfig,
  DATABASE_CONFIG_KEY,
  DEV_ACCESS_SECRET_FALLBACK,
  DEV_REFRESH_SECRET_FALLBACK,
  DatabaseConfig,
  H3_CONFIG_KEY,
  H3Config,
  JWT_CONFIG_KEY,
  JwtConfig,
  THROTTLE_CONFIG_KEY,
  ThrottleConfig,
} from './app.config';

/**
 * Strongly typed facade over Nest's ConfigService.
 * Every module in the app reads configuration through this service —
 * `process.env` must never be touched outside of `app.config.ts` / `data-source.ts`.
 */
@Injectable()
export class AppConfigService {
  private readonly logger = new Logger(AppConfigService.name);

  constructor(private readonly configService: ConfigService) {
    this.assertRequiredSecrets();
    this.assertProductionHardening();
  }

  get app(): AppConfig {
    return this.require<AppConfig>(APP_CONFIG_KEY);
  }

  get database(): DatabaseConfig {
    return this.require<DatabaseConfig>(DATABASE_CONFIG_KEY);
  }

  get jwt(): JwtConfig {
    return this.require<JwtConfig>(JWT_CONFIG_KEY);
  }

  get throttle(): ThrottleConfig {
    return this.require<ThrottleConfig>(THROTTLE_CONFIG_KEY);
  }

  get h3(): H3Config {
    return this.require<H3Config>(H3_CONFIG_KEY);
  }

  get antiCheat(): AntiCheatConfig {
    return this.require<AntiCheatConfig>(ANTICHEAT_CONFIG_KEY);
  }

  get isProduction(): boolean {
    return this.app.nodeEnv === 'production';
  }

  get isDevelopment(): boolean {
    return this.app.nodeEnv === 'development';
  }

  get isTest(): boolean {
    return this.app.nodeEnv === 'test';
  }

  private require<T>(namespace: string): T {
    const value = this.configService.get<T>(namespace);
    if (!value) {
      throw new Error(
        `Configuration namespace "${namespace}" is not registered. ` +
          'Did you forget to load it in AppConfigModule?',
      );
    }
    return value;
  }

  /**
   * Fail fast at boot: running production without real JWT secrets would
   * silently sign tokens with an empty key.
   */
  private assertRequiredSecrets(): void {
    const jwt = this.require<JwtConfig>(JWT_CONFIG_KEY);
    const missing: string[] = [];

    if (!jwt.accessSecret || jwt.accessSecret === DEV_ACCESS_SECRET_FALLBACK) {
      missing.push('JWT_ACCESS_SECRET');
    }
    if (
      !jwt.refreshSecret ||
      jwt.refreshSecret === DEV_REFRESH_SECRET_FALLBACK
    ) {
      missing.push('JWT_REFRESH_SECRET');
    }

    if (missing.length === 0) {
      return;
    }

    const message = `Missing required environment variables: ${missing.join(', ')}`;

    if (this.isProduction) {
      throw new Error(
        `${message}. Refusing to start in production without JWT secrets.`,
      );
    }

    this.logger.warn(
      `${message}. Falling back to insecure development defaults — ` +
        'set them in backend/.env before deploying.',
    );
  }

  /**
   * Settings that are convenient locally but unsafe once the API is public.
   * `DB_SYNCHRONIZE` is fatal because TypeORM would rewrite the live schema on
   * boot; the rest only warn, since an operator may knowingly want them.
   */
  private assertProductionHardening(): void {
    if (!this.isProduction) {
      return;
    }

    const database = this.require<DatabaseConfig>(DATABASE_CONFIG_KEY);
    if (database.synchronize) {
      throw new Error(
        'DB_SYNCHRONIZE is enabled in production. TypeORM would rewrite the ' +
          'live schema on boot and can drop columns together with their data. ' +
          'Set DB_SYNCHRONIZE=false and deploy schema changes with ' +
          '`npm run migration:run`.',
      );
    }

    const app = this.require<AppConfig>(APP_CONFIG_KEY);
    if (app.corsOrigins.includes('*')) {
      this.logger.warn(
        'CORS_ORIGINS is "*" in production — any site can call this API with ' +
          'a stolen token. List the real origins instead.',
      );
    }
    if (app.swaggerEnabled) {
      this.logger.warn(
        'SWAGGER_ENABLED is on in production — /docs publishes every endpoint ' +
          'and payload shape. Leave it unset unless the docs are meant to be public.',
      );
    }
    if (!database.ssl) {
      this.logger.warn(
        'DB_SSL is off in production — the database connection is unencrypted. ' +
          'Enable it unless Postgres runs on a private network you control.',
      );
    }
  }
}

import 'dotenv/config';
import { join } from 'node:path';
import { DataSource } from 'typeorm';

function envInt(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function envString(value: string | undefined, fallback: string): string {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  return value.trim();
}

function envBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

/**
 * `.ts` when run through ts-node locally, `.js` when the compiled copy inside
 * the production image runs migrations before the app boots. Globs are resolved
 * relative to this file so the CLI works from any working directory.
 */
const ext = __filename.endsWith('.js') ? 'js' : 'ts';

/**
 * Standalone DataSource consumed by the TypeORM CLI (migration:generate / run /
 * revert). The running application uses DatabaseModule instead.
 *
 * This must stay the file's *only* DataSource export — the CLI refuses to load
 * a data-source module that exports the same instance twice.
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: envString(process.env.DB_HOST, 'localhost'),
  port: envInt(process.env.DB_PORT, 5432),
  username: envString(process.env.DB_USERNAME, 'kosfet'),
  password: envString(process.env.DB_PASSWORD, 'kosfet'),
  database: envString(process.env.DB_NAME, 'kosfet'),
  entities: [join(__dirname, '..', '**', `*.entity.${ext}`)],
  migrations: [join(__dirname, 'migrations', `*.${ext}`)],
  migrationsTableName: 'typeorm_migrations',
  synchronize: false,
  logging: envBool(process.env.DB_LOGGING, false),
  ssl: envBool(process.env.DB_SSL, false)
    ? {
        rejectUnauthorized: envBool(
          process.env.DB_SSL_REJECT_UNAUTHORIZED,
          true,
        ),
      }
    : false,
});

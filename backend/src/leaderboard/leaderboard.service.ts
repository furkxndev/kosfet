import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { FriendsService } from '../friends/friends.service';
import { RunStatus } from '../runs/entities/run.entity';
import { UsersService } from '../users/users.service';
import {
  LeaderboardEntryDto,
  LeaderboardResponseDto,
} from './dto/leaderboard-entry.dto';
import {
  LeaderboardQueryDto,
  type LeaderboardMetric,
  type LeaderboardPeriod,
  type LeaderboardScope,
} from './dto/leaderboard-query.dto';

/* -------------------------------------------------------------------------- */
/*  Hard-coded SQL fragments — NEVER interpolate anything user supplied here.  */
/* -------------------------------------------------------------------------- */

/**
 * `period=all` ranks straight off the denormalised `user_stats` row.
 * Keys of this map are the only accepted metric values; the DTO validates the
 * incoming string with `@IsIn`, and we look it up (never concatenate it).
 */
const ALL_TIME_METRIC_EXPR: Record<LeaderboardMetric, string> = {
  area: 'COALESCE(us."ownedAreaM2", 0)',
  xp: 'COALESCE(us."totalXp", 0)',
  distance: 'COALESCE(us."totalDistanceM", 0)',
  cells: 'COALESCE(us."ownedCells", 0)',
};

/** `period=week|month` aggregates the `runs` table over the window. */
const WINDOWED_METRIC_EXPR: Record<LeaderboardMetric, string> = {
  area: 'COALESCE(SUM(r."areaGainedM2" + r."areaStolenM2"), 0)',
  xp: 'COALESCE(SUM(r."xpEarned"), 0)',
  distance: 'COALESCE(SUM(r."distanceM"), 0)',
  cells: 'COALESCE(SUM(r."cellsGained" + r."cellsStolen"), 0)',
};

/** Length of each supported rolling window, in days. */
const PERIOD_DAYS: Record<Exclude<LeaderboardPeriod, 'all'>, number> = {
  week: 7,
  month: 30,
};

/** Columns every leaderboard row exposes, independent of scope/metric/period. */
const DISPLAY_COLUMNS = `
      u.id                              AS "userId",
      u."username"                      AS "username",
      u."displayName"                   AS "displayName",
      u."avatarUrl"                     AS "avatarUrl",
      u."color"                         AS "color",
      u."city"                          AS "city",
      COALESCE(us."level", 1)           AS "level",
      COALESCE(us."ownedCells", 0)      AS "ownedCells",
      COALESCE(us."ownedAreaM2", 0)     AS "ownedAreaM2",
      COALESCE(us."totalXp", 0)         AS "totalXp",
      COALESCE(us."totalDistanceM", 0)  AS "totalDistanceM"`;

/**
 * Explicit GROUP BY list for the windowed (week/month) variant. Spelled out
 * rather than relying on PostgreSQL's primary-key functional dependency, so the
 * LEFT JOIN on `user_stats` can never make the grouping ambiguous.
 */
const GROUPED_DISPLAY_COLUMNS = [
  'u.id',
  'us.id',
  'u."username"',
  'u."displayName"',
  'u."avatarUrl"',
  'u."color"',
  'u."city"',
  'us."level"',
  'us."ownedCells"',
  'us."ownedAreaM2"',
  'us."totalXp"',
  'us."totalDistanceM"',
].join(', ');

/** Raw shape returned by the ranking CTE (pg gives bigints back as strings). */
interface RankedRow {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  color: string;
  city: string | null;
  level: string | number;
  ownedCells: string | number;
  ownedAreaM2: string | number;
  totalXp: string | number;
  totalDistanceM: string | number;
  value: string | number;
  rank: string | number;
  total?: string | number | null;
}

interface CteOptions {
  metric: LeaderboardMetric;
  period: LeaderboardPeriod;
  /** Case-insensitive `users.city` filter; null disables it. */
  city: string | null;
  /** Restricts the population to these ids; null disables the filter. */
  userIds: string[] | null;
}

/** Numeric coercion that never yields NaN. */
function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Rankings across three scopes (global / city / friends), four metrics and
 * three periods.
 *
 * Everything is built as a single `RANK() OVER (...)` CTE so the viewer's own
 * row always carries its *true* rank, even when it sits far outside the
 * requested page. All user-supplied values travel as bound parameters; the only
 * dynamic SQL fragments come from the hard-coded whitelists above.
 */
@Injectable()
export class LeaderboardService {
  private readonly logger = new Logger(LeaderboardService.name);

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly friendsService: FriendsService,
  ) {}

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  async getLeaderboard(
    query: LeaderboardQueryDto,
    viewerId: string,
  ): Promise<LeaderboardResponseDto> {
    const scope: LeaderboardScope = query.scope ?? 'global';
    const metric: LeaderboardMetric = this.safeMetric(query.metric);
    const period: LeaderboardPeriod = this.safePeriod(query.period);
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? query.limit : 20;
    const offset = (page - 1) * limit;

    const friendIds = await this.friendsService.listFriendIds(viewerId);
    const friendIdSet = new Set(friendIds);

    let city: string | null = null;
    let userIds: string[] | null = null;

    if (scope === 'city') {
      city = await this.resolveCity(viewerId, query.city ?? null);
      if (!city) {
        // The viewer has no city on their profile and none was requested —
        // an empty board is friendlier than a 400.
        return this.emptyResponse(scope, metric, period, null, page, limit);
      }
    } else if (scope === 'friends') {
      userIds = [...new Set([...friendIds, viewerId])];
    }

    const cteOptions: CteOptions = { metric, period, city, userIds };

    const pageParams: unknown[] = [];
    const cte = this.buildRankedCte(cteOptions, pageParams);
    const offsetParam = this.pushParam(pageParams, offset);
    const limitParam = this.pushParam(pageParams, limit);

    const pageSql = `
      WITH ranked AS (
${cte}
      )
      SELECT ranked.*, COUNT(*) OVER () AS "total"
      FROM ranked
      ORDER BY "rank" ASC, "username" ASC
      OFFSET ${offsetParam}
      LIMIT ${limitParam}
    `;

    const meParams: unknown[] = [];
    const meCte = this.buildRankedCte(cteOptions, meParams);
    const meIdParam = this.pushParam(meParams, viewerId);
    const meSql = `
      WITH ranked AS (
${meCte}
      )
      SELECT ranked.* FROM ranked WHERE ranked."userId" = ${meIdParam} LIMIT 1
    `;

    const [pageRows, meRows] = await Promise.all([
      this.dataSource.query<RankedRow[]>(pageSql, pageParams),
      this.dataSource.query<RankedRow[]>(meSql, meParams),
    ]);

    const total =
      pageRows.length > 0
        ? toNumber(pageRows[0].total)
        : await this.countRanked(cteOptions);

    const entries = pageRows.map((row) =>
      this.toEntryDto(row, viewerId, friendIdSet),
    );
    const me =
      meRows.length > 0
        ? this.toEntryDto(meRows[0], viewerId, friendIdSet)
        : null;

    const response = new LeaderboardResponseDto();
    response.scope = scope;
    response.metric = metric;
    response.period = period;
    response.city = city;
    response.entries = entries;
    response.me = me;
    response.total = total;
    response.page = page;
    response.limit = limit;
    response.totalPages = total > 0 ? Math.ceil(total / limit) : 0;
    return response;
  }

  /**
   * True all-time rank of a single user, reusing the exact same CTE that powers
   * {@link getLeaderboard}. Returns `null` when the user has no `user_stats`
   * row, is banned/inactive, or when a city rank was asked for without a city.
   */
  async getUserRank(
    userId: string,
    opts: {
      scope: 'global' | 'city';
      metric: LeaderboardMetric;
      city?: string | null;
    },
  ): Promise<number | null> {
    const metric = this.safeMetric(opts.metric);

    let city: string | null = null;
    if (opts.scope === 'city') {
      city = await this.resolveCity(userId, opts.city ?? null);
      if (!city) {
        return null;
      }
    }

    const params: unknown[] = [];
    const cte = this.buildRankedCte(
      { metric, period: 'all', city, userIds: null },
      params,
    );
    const userParam = this.pushParam(params, userId);

    const sql = `
      WITH ranked AS (
${cte}
      )
      SELECT "rank" FROM ranked WHERE ranked."userId" = ${userParam} LIMIT 1
    `;

    try {
      const rows = await this.dataSource.query<
        Array<{ rank: string | number }>
      >(sql, params);
      if (rows.length === 0) {
        return null;
      }
      const rank = toNumber(rows[0].rank);
      return rank > 0 ? rank : null;
    } catch (error) {
      this.logger.error(
        `Kullanıcı sıralaması hesaplanamadı (userId=${userId})`,
        error instanceof Error ? error.stack : String(error),
      );
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // SQL construction
  // ---------------------------------------------------------------------------

  /** Appends `value` to `params` and returns its `$n` placeholder. */
  private pushParam(params: unknown[], value: unknown): string {
    params.push(value);
    return `$${params.length}`;
  }

  /**
   * Builds the body of the `ranked` CTE. Mutates `params` with every bound
   * value; the returned string contains only whitelisted SQL fragments and
   * `$n` placeholders.
   */
  private buildRankedCte(opts: CteOptions, params: unknown[]): string {
    const filters: string[] = ['u."isBanned" = false', 'u."isActive" = true'];

    if (opts.city) {
      filters.push(
        `LOWER(u."city") = LOWER(${this.pushParam(params, opts.city)})`,
      );
    }
    if (opts.userIds) {
      filters.push(
        `u.id = ANY(${this.pushParam(params, opts.userIds)}::uuid[])`,
      );
    }

    if (opts.period === 'all') {
      const metricExpr = ALL_TIME_METRIC_EXPR[opts.metric];
      return `
        SELECT${DISPLAY_COLUMNS},
          ${metricExpr} AS "value",
          RANK() OVER (ORDER BY ${metricExpr} DESC) AS "rank"
        FROM users u
        INNER JOIN user_stats us ON us."userId" = u.id
        WHERE ${filters.join('\n          AND ')}`;
    }

    const metricExpr = WINDOWED_METRIC_EXPR[opts.metric];
    const since = new Date(
      Date.now() - PERIOD_DAYS[opts.period] * 24 * 60 * 60 * 1000,
    );
    const sinceParam = this.pushParam(params, since);
    const statusParam = this.pushParam(params, RunStatus.COMPLETED);

    return `
        SELECT${DISPLAY_COLUMNS},
          ${metricExpr} AS "value",
          RANK() OVER (ORDER BY ${metricExpr} DESC) AS "rank"
        FROM users u
        INNER JOIN runs r
          ON r."userId" = u.id
         AND r."status"::text = ${statusParam}
         AND r."startedAt" >= ${sinceParam}
        LEFT JOIN user_stats us ON us."userId" = u.id
        WHERE ${filters.join('\n          AND ')}
        GROUP BY ${GROUPED_DISPLAY_COLUMNS}`;
  }

  /** Fallback total when the requested page lies past the end of the board. */
  private async countRanked(opts: CteOptions): Promise<number> {
    const params: unknown[] = [];
    const cte = this.buildRankedCte(opts, params);
    const sql = `
      WITH ranked AS (
${cte}
      )
      SELECT COUNT(*)::bigint AS "count" FROM ranked
    `;
    const rows = await this.dataSource.query<Array<{ count: string | number }>>(
      sql,
      params,
    );
    return rows.length > 0 ? toNumber(rows[0].count) : 0;
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private toEntryDto(
    row: RankedRow,
    viewerId: string,
    friendIds: Set<string>,
  ): LeaderboardEntryDto {
    const dto = new LeaderboardEntryDto();
    dto.rank = toNumber(row.rank);
    dto.userId = row.userId;
    dto.username = row.username;
    dto.displayName = row.displayName;
    dto.avatarUrl = row.avatarUrl ?? null;
    dto.color = row.color;
    dto.city = row.city ?? null;
    dto.level = toNumber(row.level) || 1;
    dto.value = toNumber(row.value);
    dto.ownedCells = toNumber(row.ownedCells);
    dto.ownedAreaM2 = toNumber(row.ownedAreaM2);
    dto.totalXp = toNumber(row.totalXp);
    dto.totalDistanceM = toNumber(row.totalDistanceM);
    dto.isMe = row.userId === viewerId;
    dto.isFriend = !dto.isMe && friendIds.has(row.userId);
    return dto;
  }

  /** Explicit city wins; otherwise fall back to the user's own profile city. */
  private async resolveCity(
    userId: string,
    requested: string | null,
  ): Promise<string | null> {
    const trimmed = requested?.trim();
    if (trimmed) {
      return trimmed;
    }
    const user = await this.usersService.findById(userId);
    const own = user?.city?.trim();
    return own ? own : null;
  }

  private emptyResponse(
    scope: LeaderboardScope,
    metric: LeaderboardMetric,
    period: LeaderboardPeriod,
    city: string | null,
    page: number,
    limit: number,
  ): LeaderboardResponseDto {
    const response = new LeaderboardResponseDto();
    response.scope = scope;
    response.metric = metric;
    response.period = period;
    response.city = city;
    response.entries = [];
    response.me = null;
    response.total = 0;
    response.page = page;
    response.limit = limit;
    response.totalPages = 0;
    return response;
  }

  private safeMetric(metric: LeaderboardMetric | undefined): LeaderboardMetric {
    return metric && metric in ALL_TIME_METRIC_EXPR ? metric : 'area';
  }

  private safePeriod(period: LeaderboardPeriod | undefined): LeaderboardPeriod {
    return period === 'week' || period === 'month' || period === 'all'
      ? period
      : 'all';
  }
}

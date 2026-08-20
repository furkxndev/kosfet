import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  Repository,
  type SelectQueryBuilder,
} from 'typeorm';
import type { GeoPoint } from '../common/types/track-point.type';
import {
  Friendship,
  FriendshipStatus,
} from '../friends/entities/friendship.entity';
import { User } from '../users/entities/user.entity';
import {
  DEFAULT_RECENT_CAPTURES_LIMIT,
  DEFAULT_TERRITORY_LIMIT,
  MAX_RECENT_CAPTURES_LIMIT,
  MAX_TERRITORY_LIMIT,
  TerritoryBboxQueryDto,
} from './dto/territory-bbox-query.dto';
import {
  TerritoryCaptureDto,
  TerritoryFeatureCollectionDto,
  TerritoryFeatureDto,
  TerritorySummaryDto,
} from './dto/territory-feature.dto';
import { TerritoryCapture } from './entities/territory-capture.entity';
import { TerritoryCell } from './entities/territory-cell.entity';
import { H3TerritoryService } from './services/h3-territory.service';

/* -------------------------------------------------------------------------- */
/*  Public result contracts (imported by RunsService)                          */
/* -------------------------------------------------------------------------- */

export interface TerritoryVictim {
  userId: string;
  username: string;
  displayName: string;
  color: string;
  cellsTaken: number;
  areaTakenM2: number;
}

export interface TerritoryCaptureResult {
  capturedCells: string[];
  cellsGained: number;
  cellsStolen: number;
  cellsDefended: number;
  areaGainedM2: number;
  areaStolenM2: number;
  areaDefendedM2: number;
  victims: TerritoryVictim[];
}

export interface ApplyRunCaptureParams {
  runId: string;
  userId: string;
  points: GeoPoint[];
  city?: string | null;
  country?: string | null;
  manager: EntityManager;
}

/* -------------------------------------------------------------------------- */
/*  Internals                                                                  */
/* -------------------------------------------------------------------------- */

/** Postgres caps a statement at 65535 bind parameters — stay well below. */
const SELECT_IN_CHUNK = 5000;
/** Rows per bulk INSERT / UPDATE statement. */
const WRITE_CHUNK = 500;

interface TerritoryCellInsert {
  h3Index: string;
  resolution: number;
  ownerId: string;
  areaM2: number;
  centroidLat: number;
  centroidLng: number;
  city: string | null;
  country: string | null;
  capturedAt: Date;
  capturedByRunId: string | null;
  lastVisitedAt: Date;
  visitCount: number;
  captureCount: number;
}

interface TerritoryCaptureInsert {
  h3Index: string;
  runId: string;
  fromUserId: string | null;
  toUserId: string;
  areaM2: number;
  capturedAt: Date;
}

interface VictimAccumulator {
  cellsTaken: number;
  areaTakenM2: number;
  cells: string[];
}

interface SummaryStatsRow {
  cellsGained: number | string | null;
  cellsStolen: number | string | null;
  cellsLost: number | string | null;
  areaGainedM2: number | string | null;
  areaStolenM2: number | string | null;
  areaLostM2: number | string | null;
  globalRank: number | string | null;
  cityRank: number | string | null;
}

interface OwnedAggregateRow {
  ownedCells: number | string | null;
  ownedAreaM2: number | string | null;
  minLat: number | string | null;
  minLng: number | string | null;
  maxLat: number | string | null;
  maxLng: number | string | null;
}

interface CaptureFeedRow {
  id: string | number;
  h3Index: string;
  runId: string | null;
  fromUserId: string | null;
  toUserId: string;
  areaM2: number | string | null;
  capturedAt: Date | string;
  fromUsername: string | null;
  toUsername: string | null;
  toColor: string | null;
}

const EMPTY_CAPTURE_RESULT: TerritoryCaptureResult = Object.freeze({
  capturedCells: [],
  cellsGained: 0,
  cellsStolen: 0,
  cellsDefended: 0,
  areaGainedM2: 0,
  areaStolenM2: 0,
  areaDefendedM2: 0,
  victims: [],
});

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function toNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toNullableRank(
  value: number | string | null | undefined,
): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

/* -------------------------------------------------------------------------- */
/*  Service                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The conquest engine. Owns everything about who holds which hexagon.
 *
 * `applyRunCapture` is called from inside the run-finish transaction owned by
 * `RunsService`; every other method is a plain read.
 */
@Injectable()
export class TerritoriesService {
  private readonly logger = new Logger(TerritoriesService.name);

  constructor(
    @InjectRepository(TerritoryCell)
    private readonly cellsRepository: Repository<TerritoryCell>,
    @InjectRepository(TerritoryCapture)
    private readonly capturesRepository: Repository<TerritoryCapture>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Friendship)
    private readonly friendshipsRepository: Repository<Friendship>,
    private readonly dataSource: DataSource,
    private readonly h3: H3TerritoryService,
  ) {}

  /* ------------------------------------------------------------------ */
  /*  Write path                                                         */
  /* ------------------------------------------------------------------ */

  /**
   * Transfers every cell touched by a finished run to the runner.
   *
   * Runs entirely on the caller's `EntityManager` (the caller owns the
   * transaction) and takes a `FOR UPDATE` lock on every contested row so that
   * two runners finishing on the same street cannot both claim a cell.
   *
   * Does NOT touch `user_stats` — the caller applies the returned deltas.
   */
  async applyRunCapture(
    params: ApplyRunCaptureParams,
  ): Promise<TerritoryCaptureResult> {
    const { runId, userId, points, manager } = params;
    const city = params.city ?? null;
    const country = params.country ?? null;

    const cells = this.h3.cellsForTrack(points);
    if (cells.length === 0) {
      return { ...EMPTY_CAPTURE_RESULT, capturedCells: [], victims: [] };
    }

    // Deterministic ordering keeps concurrent transactions from deadlocking
    // against each other while acquiring row locks.
    cells.sort();

    const existing = await this.lockExistingCells(manager, cells);
    const now = new Date();
    const resolution = this.h3.resolution;

    const inserts: TerritoryCellInsert[] = [];
    const audits: TerritoryCaptureInsert[] = [];
    const defendedCells: string[] = [];
    const victims = new Map<string, VictimAccumulator>();

    let cellsGained = 0;
    let cellsStolen = 0;
    let cellsDefended = 0;
    let areaGainedM2 = 0;
    let areaStolenM2 = 0;
    let areaDefendedM2 = 0;

    for (const h3Index of cells) {
      const row = existing.get(h3Index);

      if (!row) {
        const area = this.h3.cellArea(h3Index);
        const centre = this.h3.cellCenter(h3Index);

        inserts.push({
          h3Index,
          resolution,
          ownerId: userId,
          areaM2: area,
          centroidLat: centre.lat,
          centroidLng: centre.lng,
          city,
          country,
          capturedAt: now,
          capturedByRunId: runId,
          lastVisitedAt: now,
          visitCount: 1,
          captureCount: 1,
        });

        cellsGained += 1;
        areaGainedM2 += area;
        continue;
      }

      const area = row.areaM2 > 0 ? row.areaM2 : this.h3.cellArea(h3Index);

      if (row.ownerId === userId) {
        defendedCells.push(h3Index);
        cellsDefended += 1;
        areaDefendedM2 += area;
        continue;
      }

      const victim = victims.get(row.ownerId) ?? {
        cellsTaken: 0,
        areaTakenM2: 0,
        cells: [],
      };
      victim.cellsTaken += 1;
      victim.areaTakenM2 += area;
      victim.cells.push(h3Index);
      victims.set(row.ownerId, victim);

      audits.push({
        h3Index,
        runId,
        fromUserId: row.ownerId,
        toUserId: userId,
        areaM2: area,
        capturedAt: now,
      });

      cellsStolen += 1;
      areaStolenM2 += area;
    }

    this.logger.debug(
      `Run ${runId}: ${cells.length} cells → +${cellsGained} gained, ` +
        `${cellsStolen} stolen from ${victims.size} rival(s), ${cellsDefended} defended`,
    );

    await this.insertNewCells(manager, inserts);
    await this.stealCells(manager, victims, userId, runId, now);
    await this.refreshVisitedCells(manager, defendedCells, now);
    await this.insertAudits(manager, audits);

    return {
      // Every cell in the union is owned by the runner once this returns:
      // freshly claimed, stolen, or already theirs.
      capturedCells: cells,
      cellsGained,
      cellsStolen,
      cellsDefended,
      areaGainedM2,
      areaStolenM2,
      areaDefendedM2,
      victims: await this.resolveVictims(manager, victims),
    };
  }

  /** Cells a track WOULD claim — used by the incremental `/runs/:id/track` ack. */
  previewCells(points: GeoPoint[]): string[] {
    return this.h3.cellsForTrack(points);
  }

  /* ------------------------------------------------------------------ */
  /*  Read path                                                          */
  /* ------------------------------------------------------------------ */

  /**
   * Cells visible in the current map viewport.
   * Pure SQL range scan on the `(centroidLat, centroidLng)` index — no H3 maths.
   */
  async findInBoundingBox(
    bbox: TerritoryBboxQueryDto,
    viewerId: string,
  ): Promise<TerritoryFeatureCollectionDto> {
    const box = this.assertValidBbox(bbox);
    const limit = this.clamp(
      bbox.limit ?? DEFAULT_TERRITORY_LIMIT,
      1,
      MAX_TERRITORY_LIMIT,
    );

    const query = this.cellsRepository
      .createQueryBuilder('c')
      .leftJoin('c.owner', 'o')
      .addSelect(['o.id', 'o.username', 'o.displayName', 'o.color'])
      .orderBy('c.capturedAt', 'DESC')
      // One extra row tells us whether the viewport was truncated.
      .take(limit + 1);

    this.applyBboxPredicate(query, box, bbox.ownerId);

    const countQuery = this.cellsRepository.createQueryBuilder('c');
    this.applyBboxPredicate(countQuery, box, bbox.ownerId);

    const [rows, total] = await Promise.all([
      query.getMany(),
      countQuery.getCount(),
    ]);

    const truncated = rows.length > limit;
    const visible = truncated ? rows.slice(0, limit) : rows;
    const friendIds = await this.friendIdsOf(viewerId);

    const cells = visible.map((row) => {
      const feature = new TerritoryFeatureDto();
      feature.h3Index = row.h3Index;
      feature.ownerId = row.ownerId;
      feature.ownerUsername = row.owner?.username ?? '';
      feature.ownerDisplayName = row.owner?.displayName ?? '';
      feature.ownerColor = row.owner?.color ?? '#8FA3B5';
      feature.areaM2 = toNumber(row.areaM2);
      feature.centroidLat = toNumber(row.centroidLat);
      feature.centroidLng = toNumber(row.centroidLng);
      feature.capturedAt = toIso(row.capturedAt);
      feature.captureCount = toNumber(row.captureCount);
      feature.isMine = row.ownerId === viewerId;
      feature.isFriend = friendIds.has(row.ownerId);
      return feature;
    });

    const collection = new TerritoryFeatureCollectionDto();
    collection.resolution = this.h3.resolution;
    collection.cells = cells;
    collection.total = total;
    collection.truncated = truncated;
    return collection;
  }

  /** Territory dashboard for one user: live holdings + lifetime conquest figures. */
  async getSummary(userId: string): Promise<TerritorySummaryDto> {
    const user = await this.usersRepository.findOne({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        displayName: true,
        color: true,
        city: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }

    const [ownedRows, statsRows] = await Promise.all([
      this.dataSource.query<OwnedAggregateRow[]>(
        // The MIN/MAX extent lets a client frame this player's whole territory
        // without first guessing a viewport. Served by the same
        // (centroidLat, centroidLng) index the bbox scan uses.
        `SELECT COUNT(*)::int AS "ownedCells",
                COALESCE(SUM("areaM2"), 0)::double precision AS "ownedAreaM2",
                MIN("centroidLat")::double precision AS "minLat",
                MIN("centroidLng")::double precision AS "minLng",
                MAX("centroidLat")::double precision AS "maxLat",
                MAX("centroidLng")::double precision AS "maxLng"
           FROM territory_cells
          WHERE "ownerId" = $1`,
        [userId],
      ),
      this.dataSource.query<SummaryStatsRow[]>(
        `WITH scoped AS (
           SELECT s."userId" AS user_id,
                  s."ownedAreaM2" AS owned_area,
                  u.city AS city
             FROM user_stats s
             INNER JOIN users u ON u.id = s."userId"
            WHERE u."isActive" = true AND u."isBanned" = false
         ), ranked AS (
           SELECT user_id,
                  RANK() OVER (ORDER BY owned_area DESC) AS global_rank,
                  RANK() OVER (PARTITION BY city ORDER BY owned_area DESC) AS city_rank
             FROM scoped
         )
         SELECT s."cellsGained"  AS "cellsGained",
                s."cellsStolen"  AS "cellsStolen",
                s."cellsLost"    AS "cellsLost",
                s."areaGainedM2" AS "areaGainedM2",
                s."areaStolenM2" AS "areaStolenM2",
                s."areaLostM2"   AS "areaLostM2",
                r.global_rank    AS "globalRank",
                r.city_rank      AS "cityRank"
           FROM user_stats s
           LEFT JOIN ranked r ON r.user_id = s."userId"
          WHERE s."userId" = $1`,
        [userId],
      ),
    ]);

    const owned = ownedRows?.[0];
    const stats = statsRows?.[0];

    const summary = new TerritorySummaryDto();
    summary.userId = user.id;
    summary.username = user.username;
    summary.displayName = user.displayName;
    summary.color = user.color;
    summary.city = user.city ?? null;
    summary.ownedCells = toNumber(owned?.ownedCells);
    summary.ownedAreaM2 = toNumber(owned?.ownedAreaM2);
    summary.cellsGained = toNumber(stats?.cellsGained);
    summary.cellsStolen = toNumber(stats?.cellsStolen);
    summary.cellsLost = toNumber(stats?.cellsLost);
    summary.areaGainedM2 = toNumber(stats?.areaGainedM2);
    summary.areaStolenM2 = toNumber(stats?.areaStolenM2);
    summary.areaLostM2 = toNumber(stats?.areaLostM2);
    summary.globalRank = toNullableRank(stats?.globalRank);
    summary.cityRank = user.city ? toNullableRank(stats?.cityRank) : null;
    summary.bbox =
      summary.ownedCells > 0 && owned?.minLat != null
        ? {
            minLat: toNumber(owned.minLat),
            minLng: toNumber(owned.minLng),
            maxLat: toNumber(owned.maxLat),
            maxLng: toNumber(owned.maxLng),
          }
        : null;
    return summary;
  }

  /**
   * Activity feed of the most recent ownership transfers.
   * When a viewer is given, events involving them or their friends float to the
   * top of the feed before the global ones.
   */
  async recentCaptures(
    limit: number,
    viewerId?: string,
  ): Promise<TerritoryCaptureDto[]> {
    const take = this.clamp(
      limit || DEFAULT_RECENT_CAPTURES_LIMIT,
      1,
      MAX_RECENT_CAPTURES_LIMIT,
    );

    const query = this.capturesRepository
      .createQueryBuilder('c')
      .leftJoin(User, 'fromUser', 'fromUser.id = c.fromUserId')
      .leftJoin(User, 'toUser', 'toUser.id = c.toUserId')
      .select('c.id', 'id')
      .addSelect('c.h3Index', 'h3Index')
      .addSelect('c.runId', 'runId')
      .addSelect('c.fromUserId', 'fromUserId')
      .addSelect('c.toUserId', 'toUserId')
      .addSelect('c.areaM2', 'areaM2')
      .addSelect('c.capturedAt', 'capturedAt')
      .addSelect('fromUser.username', 'fromUsername')
      .addSelect('toUser.username', 'toUsername')
      .addSelect('toUser.color', 'toColor');

    if (viewerId) {
      const relevantIds = [viewerId, ...(await this.friendIdsOf(viewerId))];
      query
        .addOrderBy(
          '(CASE WHEN c.fromUserId IN (:...relevantIds) OR c.toUserId IN (:...relevantIds) THEN 0 ELSE 1 END)',
          'ASC',
        )
        .setParameter('relevantIds', relevantIds);
    }

    const rows = await query
      .addOrderBy('c.capturedAt', 'DESC')
      .limit(take)
      .getRawMany<CaptureFeedRow>();

    return rows.map((row) => {
      const dto = new TerritoryCaptureDto();
      dto.id = String(row.id);
      dto.h3Index = row.h3Index;
      dto.runId = row.runId ?? null;
      dto.fromUserId = row.fromUserId ?? null;
      dto.fromUsername = row.fromUsername ?? null;
      dto.toUserId = row.toUserId;
      dto.toUsername = row.toUsername ?? '';
      dto.toColor = row.toColor ?? '#8FA3B5';
      dto.areaM2 = toNumber(row.areaM2);
      dto.capturedAt = toIso(row.capturedAt);
      return dto;
    });
  }

  /* ------------------------------------------------------------------ */
  /*  Helpers                                                            */
  /* ------------------------------------------------------------------ */

  /** `SELECT ... FOR UPDATE` over the touched cells, chunked to stay under the bind-param cap. */
  private async lockExistingCells(
    manager: EntityManager,
    cells: readonly string[],
  ): Promise<Map<string, TerritoryCell>> {
    const found = new Map<string, TerritoryCell>();

    for (const slice of chunk(cells, SELECT_IN_CHUNK)) {
      const rows = await manager
        .getRepository(TerritoryCell)
        .createQueryBuilder('c')
        .where('c.h3Index IN (:...cells)', { cells: slice })
        .orderBy('c.h3Index', 'ASC')
        .setLock('pessimistic_write')
        .getMany();

      for (const row of rows) {
        found.set(row.h3Index, row);
      }
    }

    return found;
  }

  private async insertNewCells(
    manager: EntityManager,
    rows: readonly TerritoryCellInsert[],
  ): Promise<void> {
    for (const slice of chunk(rows, WRITE_CHUNK)) {
      // `orIgnore()` → ON CONFLICT DO NOTHING: a cell inserted by a concurrent
      // runner between our lock and our write must not blow up the transaction.
      await manager
        .createQueryBuilder()
        .insert()
        .into(TerritoryCell)
        .values(slice)
        .orIgnore()
        .execute();
    }
  }

  private async stealCells(
    manager: EntityManager,
    victims: ReadonlyMap<string, VictimAccumulator>,
    newOwnerId: string,
    runId: string,
    now: Date,
  ): Promise<void> {
    if (victims.size === 0) {
      return;
    }

    const repository = manager.getRepository(TerritoryCell);

    for (const victim of victims.values()) {
      for (const slice of chunk(victim.cells, WRITE_CHUNK)) {
        await repository.update(
          { h3Index: In(slice) },
          {
            ownerId: newOwnerId,
            capturedAt: now,
            capturedByRunId: runId,
            lastVisitedAt: now,
            visitCount: () => '"visitCount" + 1',
            captureCount: () => '"captureCount" + 1',
          },
        );
      }
    }
  }

  private async refreshVisitedCells(
    manager: EntityManager,
    cells: readonly string[],
    now: Date,
  ): Promise<void> {
    if (cells.length === 0) {
      return;
    }

    const repository = manager.getRepository(TerritoryCell);

    for (const slice of chunk(cells, WRITE_CHUNK)) {
      await repository.update(
        { h3Index: In(slice) },
        {
          lastVisitedAt: now,
          visitCount: () => '"visitCount" + 1',
        },
      );
    }
  }

  private async insertAudits(
    manager: EntityManager,
    rows: readonly TerritoryCaptureInsert[],
  ): Promise<void> {
    for (const slice of chunk(rows, WRITE_CHUNK)) {
      await manager.insert(TerritoryCapture, slice);
    }
  }

  /** Turns the per-owner accumulator into the DTO list, with ONE users lookup. */
  private async resolveVictims(
    manager: EntityManager,
    victims: ReadonlyMap<string, VictimAccumulator>,
  ): Promise<TerritoryVictim[]> {
    if (victims.size === 0) {
      return [];
    }

    const ids = Array.from(victims.keys());
    const users = await manager.getRepository(User).find({
      where: { id: In(ids) },
      select: { id: true, username: true, displayName: true, color: true },
    });

    const byId = new Map(users.map((user) => [user.id, user]));

    return ids
      .map((userId) => {
        const accumulator = victims.get(userId);
        if (!accumulator) {
          return null;
        }
        const user = byId.get(userId);
        return {
          userId,
          username: user?.username ?? 'bilinmeyen',
          displayName: user?.displayName ?? 'Bilinmeyen koşucu',
          color: user?.color ?? '#8FA3B5',
          cellsTaken: accumulator.cellsTaken,
          areaTakenM2: accumulator.areaTakenM2,
        } satisfies TerritoryVictim;
      })
      .filter((victim): victim is TerritoryVictim => victim !== null)
      .sort((a, b) => b.areaTakenM2 - a.areaTakenM2);
  }

  /**
   * Accepted friends of a user, read straight from the `friendships` table.
   * Deliberately NOT delegated to `FriendsService` — that would make
   * TerritoriesModule ↔ FriendsModule circular.
   */
  private async friendIdsOf(userId: string): Promise<Set<string>> {
    if (!userId) {
      return new Set<string>();
    }

    const rows = await this.friendshipsRepository
      .createQueryBuilder('f')
      .select('f.requesterId', 'requesterId')
      .addSelect('f.addresseeId', 'addresseeId')
      .where('f.status = :status', { status: FriendshipStatus.ACCEPTED })
      .andWhere('(f.requesterId = :userId OR f.addresseeId = :userId)', {
        userId,
      })
      .getRawMany<{ requesterId: string; addresseeId: string }>();

    const ids = new Set<string>();
    for (const row of rows) {
      const other =
        row.requesterId === userId ? row.addresseeId : row.requesterId;
      if (other && other !== userId) {
        ids.add(other);
      }
    }
    return ids;
  }

  private applyBboxPredicate(
    query: SelectQueryBuilder<TerritoryCell>,
    box: { minLat: number; minLng: number; maxLat: number; maxLng: number },
    ownerId?: string,
  ): void {
    query
      .where('c.centroidLat BETWEEN :minLat AND :maxLat', {
        minLat: box.minLat,
        maxLat: box.maxLat,
      })
      .andWhere('c.centroidLng BETWEEN :minLng AND :maxLng', {
        minLng: box.minLng,
        maxLng: box.maxLng,
      });

    if (ownerId) {
      query.andWhere('c.ownerId = :ownerId', { ownerId });
    }
  }

  private assertValidBbox(bbox: TerritoryBboxQueryDto): {
    minLat: number;
    minLng: number;
    maxLat: number;
    maxLng: number;
  } {
    const { minLat, minLng, maxLat, maxLng } = bbox;

    if (
      !Number.isFinite(minLat) ||
      !Number.isFinite(minLng) ||
      !Number.isFinite(maxLat) ||
      !Number.isFinite(maxLng)
    ) {
      throw new BadRequestException('Geçersiz harita sınırları gönderildi.');
    }

    if (minLat >= maxLat || minLng >= maxLng) {
      throw new BadRequestException(
        'Harita sınırları geçersiz: minLat/minLng değerleri maxLat/maxLng değerlerinden küçük olmalı.',
      );
    }

    return { minLat, minLng, maxLat, maxLng };
  }

  private clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) {
      return min;
    }
    return Math.min(max, Math.max(min, Math.trunc(value)));
  }
}

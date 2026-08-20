import {
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AntiCheatService } from '../anticheat/anticheat.service';
import {
  AntiCheatSeverity,
  AntiCheatVerdict,
} from '../anticheat/dto/anticheat-report.dto';
import type {
  AntiCheatContext,
  AntiCheatFlag,
} from '../anticheat/dto/anticheat-report.dto';
import { PaginatedDto } from '../common/dto/pagination.dto';
import type {
  GeoPoint,
  TrackPointInput,
} from '../common/types/track-point.type';
import { haversineMeters } from '../common/utils/geo.util';
import { AppConfigService } from '../config/config.service';
import { LeaderboardService } from '../leaderboard/leaderboard.service';
import { TerritoriesService } from '../territories/territories.service';
import type {
  TerritoryCaptureResult,
  TerritoryVictim,
} from '../territories/territories.service';
import { UserStats } from '../users/entities/user-stats.entity';
import { UsersService, xpForLevel } from '../users/users.service';
import { AppendTrackDto } from './dto/append-track.dto';
import { FinishRunDto } from './dto/finish-run.dto';
import { QueryRunsDto } from './dto/query-runs.dto';
import {
  RunActionResultDto,
  RunListItemDto,
  RunSummaryDto,
  RunVictimDto,
  StartRunResponseDto,
  TrackAckDto,
} from './dto/run-summary.dto';
import { StartRunDto } from './dto/start-run.dto';
import { DeviceMetaDto, toTrackPointInput } from './dto/track-point.dto';
import { ActivityType, Run, RunStatus } from './entities/run.entity';
import { RunTrackPoint } from './entities/run-track-point.entity';
import {
  calculateXp,
  downsampleRoute,
  RunMetricsService,
} from './services/run-metrics.service';
import type { RunMetrics } from './services/run-metrics.service';

/** Trust-score penalty applied to the user when a run is rejected outright. */
export const REJECTED_RUN_TRUST_PENALTY = 25;

/** Hard cap on the H3 preview list returned by the incremental track endpoint. */
export const TRACK_PREVIEW_CELL_LIMIT = 300;

/** Maximum number of coordinates returned in `RunSummaryDto.route`. */
export const SUMMARY_ROUTE_POINTS = 500;

/** Flag raised when a run is valid but too small to earn territory. */
export const TOO_SHORT_FLAG_CODE = 'TOO_SHORT';

/** Everything the finish transaction hands back to the summary builder. */
interface FinishTransactionResult {
  run: Run;
  statsAfter: UserStats;
  capture: TerritoryCaptureResult;
  xp: number;
  flags: AntiCheatFlag[];
}

/** Extra data the summary mapper cannot read off the run row itself. */
interface SummaryContext {
  route: { lat: number; lng: number }[];
  victims: RunVictimDto[];
  levelBefore: number;
  levelAfter: number;
  newTotalXp: number;
  globalRankBefore: number | null;
  globalRankAfter: number | null;
  cityRankBefore: number | null;
  cityRankAfter: number | null;
  achievements: string[];
}

function emptyCaptureResult(): TerritoryCaptureResult {
  return {
    capturedCells: [],
    cellsGained: 0,
    cellsStolen: 0,
    cellsDefended: 0,
    areaGainedM2: 0,
    areaStolenM2: 0,
    areaDefendedM2: 0,
    victims: [],
  };
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function round(value: number, digits = 2): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * Pure achievement derivation — Turkish badges shown on the post-run screen.
 * Kept side-effect free so it can be reasoned about (and reused) in isolation.
 */
export function deriveAchievements(
  run: Run,
  statsAfter: UserStats,
  levelBefore: number = statsAfter.level,
): string[] {
  const achievements: string[] = [];
  const conqueredCells = (run.cellsGained ?? 0) + (run.cellsStolen ?? 0);

  if (statsAfter.totalRuns <= 1 && conqueredCells > 0) {
    achievements.push('İlk Fetih');
  }
  if (run.distanceM >= 10000) {
    achievements.push('10 km Kulübü');
  }
  if (run.distanceM >= 21097) {
    achievements.push('Yarı Maraton');
  }
  if (run.cellsStolen >= 10) {
    achievements.push('Bölge Hırsızı');
  }
  if (run.areaGainedM2 + run.areaStolenM2 >= 100000) {
    achievements.push('Alan Ustası');
  }
  if (
    run.avgPaceSPerKm !== null &&
    run.avgPaceSPerKm > 0 &&
    run.avgPaceSPerKm <= 300 &&
    run.distanceM >= 3000
  ) {
    achievements.push('Tempo Canavarı');
  }
  if (statsAfter.level > levelBefore) {
    achievements.push('Seviye Atladın!');
  }

  return achievements;
}

/**
 * Owns the run lifecycle: start → incremental track upload → finish.
 * `finish()` is the heart of the game — it runs the anti-cheat engine, hands the
 * clean track to the H3 territory engine, updates stats/XP and finally builds the
 * gamified summary the mobile app animates.
 */
@Injectable()
export class RunsService {
  private readonly logger = new Logger(RunsService.name);

  constructor(
    @InjectRepository(Run)
    private readonly runRepo: Repository<Run>,
    @InjectRepository(RunTrackPoint)
    private readonly pointRepo: Repository<RunTrackPoint>,
    private readonly dataSource: DataSource,
    private readonly antiCheat: AntiCheatService,
    private readonly territories: TerritoriesService,
    private readonly users: UsersService,
    private readonly leaderboard: LeaderboardService,
    private readonly runMetrics: RunMetricsService,
    private readonly config: AppConfigService,
  ) {}

  /* ---------------------------------------------------------------------- */
  /*  Lifecycle                                                              */
  /* ---------------------------------------------------------------------- */

  /** Opens a new ACTIVE run. Only one may be open per user at a time. */
  async start(userId: string, dto: StartRunDto): Promise<StartRunResponseDto> {
    const existing = await this.runRepo.findOne({
      where: { userId, status: RunStatus.ACTIVE },
    });
    if (existing) {
      throw new ConflictException('Zaten devam eden bir koşun var.');
    }

    const startedAt = this.parseDate(dto.startedAt) ?? new Date();

    try {
      const run = this.runRepo.create({
        userId,
        status: RunStatus.ACTIVE,
        activityType: dto.activityType ?? ActivityType.RUN,
        startedAt,
        startLat: dto.lat ?? null,
        startLng: dto.lng ?? null,
        endLat: null,
        endLng: null,
        city: dto.city ?? null,
        country: dto.country ? dto.country.toUpperCase() : null,
        capturedCells: [],
        antiCheatVerdict: AntiCheatVerdict.CLEAN,
        antiCheatFlags: null,
        trustScore: 100,
        pointCount: 0,
        distanceM: 0,
      });

      const saved = await this.runRepo.save(run);
      return { runId: saved.id, startedAt: saved.startedAt.toISOString() };
    } catch (error) {
      throw this.wrap(error, 'Koşu başlatılamadı. Lütfen tekrar dene.');
    }
  }

  /**
   * Appends a batch of GPS samples to an ACTIVE run.
   * Idempotent: the `(runId, seq)` unique index plus `ON CONFLICT DO NOTHING`
   * make client retries harmless, and distance only grows for genuinely new
   * sequence numbers.
   */
  async appendTrack(
    userId: string,
    runId: string,
    dto: AppendTrackDto,
  ): Promise<TrackAckDto> {
    const run = await this.loadActiveRun(userId, runId);

    const incoming = dto.points
      .map((point) => toTrackPointInput(point))
      .sort((a, b) => a.seq - b.seq);

    const quick = this.antiCheat.quickCheck(
      incoming,
      this.buildAntiCheatContext(run.activityType, dto.deviceMeta),
    );
    const accepted = [...quick.accepted].sort((a, b) => a.seq - b.seq);

    if (accepted.length === 0) {
      return {
        accepted: 0,
        rejected: quick.rejected,
        totalPoints: run.pointCount,
        distanceM: round(run.distanceM),
        cellsPreview: [],
        warnings: quick.warnings,
      };
    }

    const lastStored = await this.pointRepo.findOne({
      where: { runId: run.id },
      order: { seq: 'DESC' },
    });
    const lastSeq = lastStored ? lastStored.seq : -1;

    try {
      await this.pointRepo
        .createQueryBuilder()
        .insert()
        .into(RunTrackPoint)
        .values(this.toPointRows(run.id, accepted))
        .orIgnore()
        .execute();
    } catch (error) {
      throw this.wrap(error, 'Konum verisi kaydedilemedi. Lütfen tekrar dene.');
    }

    // Only sequence numbers beyond the stored tail extend the run, so a replayed
    // batch cannot inflate the distance.
    const freshPoints = accepted.filter((point) => point.seq > lastSeq);
    let anchor: GeoPoint | null = lastStored
      ? { lat: lastStored.lat, lng: lastStored.lng }
      : null;
    let addedDistanceM = 0;
    for (const point of freshPoints) {
      if (anchor) {
        const segment = haversineMeters(anchor, point);
        if (Number.isFinite(segment)) {
          addedDistanceM += segment;
        }
      }
      anchor = { lat: point.lat, lng: point.lng };
    }

    const distanceM = round(run.distanceM + addedDistanceM);
    const totalPoints = run.pointCount + freshPoints.length;

    if (freshPoints.length > 0) {
      await this.runRepo.update(
        { id: run.id },
        { distanceM, pointCount: totalPoints },
      );
    }

    let cellsPreview: string[] = [];
    try {
      cellsPreview = this.territories
        .previewCells(
          accepted.map((point) => ({ lat: point.lat, lng: point.lng })),
        )
        .slice(0, TRACK_PREVIEW_CELL_LIMIT);
    } catch (error) {
      this.logger.warn(
        `H3 önizlemesi üretilemedi (run ${run.id}): ${this.describe(error)}`,
      );
    }

    return {
      accepted: accepted.length,
      rejected: quick.rejected,
      totalPoints,
      distanceM,
      cellsPreview,
      warnings: quick.warnings,
    };
  }

  /**
   * Closes a run and settles the whole game state: anti-cheat verdict, H3
   * territory transfer, XP/level, victim losses and leaderboard movement.
   */
  async finish(
    userId: string,
    runId: string,
    dto: FinishRunDto,
  ): Promise<RunSummaryDto> {
    const run = await this.loadActiveRun(userId, runId);

    // 1. Snapshot everything the summary needs to compare "before" against.
    const statsBefore = await this.users.getStats(userId);
    const levelBefore = statsBefore.level;
    const rankCity = dto.city ?? run.city ?? null;
    const globalRankBefore = await this.safeRank(userId, 'global', null);
    const cityRankBefore = await this.safeRank(userId, 'city', rankCity);

    // 2. Merge the stored track with the client's final buffer.
    const mergedPoints = await this.mergePoints(run.id, dto);

    // 3. + 4. Anti-cheat, then metrics over the surviving points.
    const report = this.antiCheat.analyze(
      mergedPoints,
      this.buildAntiCheatContext(run.activityType, dto.deviceMeta),
    );
    const cleanPoints = [...report.cleanPoints].sort((a, b) => a.seq - b.seq);
    const metrics = this.runMetrics.compute(cleanPoints);

    const finishedAt =
      this.parseDate(dto.finishedAt) ??
      (cleanPoints.length > 0
        ? cleanPoints[cleanPoints.length - 1].recordedAt
        : new Date());

    // 5. – 8. One transaction for territory + stats + the run row itself.
    let tx: FinishTransactionResult;
    try {
      tx = await this.dataSource.transaction(async (manager) =>
        this.runFinishTransaction(manager, {
          runId: run.id,
          userId,
          dto,
          report: {
            verdict: report.verdict,
            trustScore: report.trustScore,
            flags: report.flags ?? [],
          },
          metrics,
          cleanPoints,
          mergedPoints,
          statsBefore,
          finishedAt,
        }),
      );
    } catch (error) {
      throw this.wrap(error, 'Koşu sonlandırılamadı. Lütfen tekrar dene.');
    }

    // 9. Post-commit: fresh ranks + the gamified payload.
    const globalRankAfter = await this.safeRank(userId, 'global', null);
    const cityRankAfter = await this.safeRank(
      userId,
      'city',
      tx.run.city ?? rankCity,
    );

    const levelAfter = tx.statsAfter.level;
    const newTotalXp = tx.statsAfter.totalXp;

    return this.toSummaryDto(tx.run, {
      route: downsampleRoute(cleanPoints, SUMMARY_ROUTE_POINTS),
      victims: tx.capture.victims.map((victim) => this.toVictimDto(victim)),
      levelBefore,
      levelAfter,
      newTotalXp,
      globalRankBefore,
      globalRankAfter,
      cityRankBefore,
      cityRankAfter,
      achievements: deriveAchievements(tx.run, tx.statsAfter, levelBefore),
    });
  }

  /** Aborts an ACTIVE run and throws away its (now meaningless) track. */
  async cancel(userId: string, runId: string): Promise<RunActionResultDto> {
    const run = await this.loadActiveRun(userId, runId);

    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.getRepository(RunTrackPoint).delete({ runId: run.id });
        await manager.getRepository(Run).update(
          { id: run.id },
          {
            status: RunStatus.CANCELLED,
            finishedAt: new Date(),
            pointCount: 0,
            distanceM: 0,
          },
        );
      });
    } catch (error) {
      throw this.wrap(error, 'Koşu iptal edilemedi. Lütfen tekrar dene.');
    }

    return { success: true };
  }

  /* ---------------------------------------------------------------------- */
  /*  Reads                                                                  */
  /* ---------------------------------------------------------------------- */

  /** Paginated run history, newest first. */
  async list(
    userId: string,
    query: QueryRunsDto,
  ): Promise<PaginatedDto<RunListItemDto>> {
    const page = query.page > 0 ? query.page : 1;
    const limit = query.take;

    try {
      const qb = this.runRepo
        .createQueryBuilder('run')
        .where('run.userId = :userId', { userId })
        .orderBy('run.startedAt', 'DESC')
        .addOrderBy('run.id', 'DESC')
        .skip((page - 1) * limit)
        .take(limit);

      if (query.status) {
        qb.andWhere('run.status = :status', { status: query.status });
      }
      if (query.activityType) {
        qb.andWhere('run.activityType = :activityType', {
          activityType: query.activityType,
        });
      }

      const [rows, total] = await qb.getManyAndCount();
      return PaginatedDto.of(
        rows.map((row) => this.toListItemDto(row)),
        total,
        page,
        limit,
      );
    } catch (error) {
      throw this.wrap(error, 'Koşu geçmişi yüklenemedi.');
    }
  }

  /** The user's currently open run, or `null` when nothing is running. */
  async getActive(userId: string): Promise<RunSummaryDto | null> {
    const run = await this.runRepo.findOne({
      where: { userId, status: RunStatus.ACTIVE },
      order: { startedAt: 'DESC' },
    });
    if (!run) {
      return null;
    }
    return this.buildStoredSummary(run);
  }

  /** A single run, rebuilt from the stored row — nothing is recomputed. */
  async getById(userId: string, runId: string): Promise<RunSummaryDto> {
    const run = await this.runRepo.findOne({ where: { id: runId, userId } });
    if (!run) {
      throw new NotFoundException('Koşu bulunamadı.');
    }
    return this.buildStoredSummary(run);
  }

  /* ---------------------------------------------------------------------- */
  /*  Finish pipeline internals                                              */
  /* ---------------------------------------------------------------------- */

  private async runFinishTransaction(
    manager: EntityManager,
    input: {
      runId: string;
      userId: string;
      dto: FinishRunDto;
      report: {
        verdict: AntiCheatVerdict;
        trustScore: number;
        flags: AntiCheatFlag[];
      };
      metrics: RunMetrics;
      cleanPoints: TrackPointInput[];
      mergedPoints: TrackPointInput[];
      statsBefore: UserStats;
      finishedAt: Date;
    },
  ): Promise<FinishTransactionResult> {
    const runRepo = manager.getRepository(Run);

    // Lock the row so two concurrent "Bitir" taps cannot settle the same run twice.
    const run = await runRepo.findOne({
      where: { id: input.runId, userId: input.userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!run) {
      throw new NotFoundException('Koşu bulunamadı.');
    }
    if (run.status !== RunStatus.ACTIVE) {
      throw new ConflictException('Bu koşu zaten sonlandırılmış.');
    }

    // Persist whatever the client sent with the finish request.
    const storedSeqs = new Set<number>();
    const finalRows = this.toPointRows(run.id, input.mergedPoints);
    if (finalRows.length > 0) {
      await manager
        .createQueryBuilder()
        .insert()
        .into(RunTrackPoint)
        .values(finalRows)
        .orIgnore()
        .execute();
    }
    for (const point of input.mergedPoints) {
      storedSeqs.add(point.seq);
    }

    const limits = this.config.antiCheat;
    const flags: AntiCheatFlag[] = [...input.report.flags];
    const metrics = input.metrics;

    const isRejected = input.report.verdict === AntiCheatVerdict.REJECTED;
    const isTooShort =
      metrics.distanceM < limits.minDistanceM ||
      metrics.durationS < limits.minDurationS;

    let capture = emptyCaptureResult();
    let xp = 0;
    let status = RunStatus.COMPLETED;
    let statsAfter = input.statsBefore;

    if (isRejected) {
      status = RunStatus.REJECTED;
      await this.users.adjustTrustScore(
        input.userId,
        -REJECTED_RUN_TRUST_PENALTY,
        manager,
      );
    } else if (isTooShort) {
      if (!flags.some((flag) => flag.code === TOO_SHORT_FLAG_CODE)) {
        flags.push({
          code: TOO_SHORT_FLAG_CODE,
          severity: AntiCheatSeverity.INFO,
          message: `Koşu bölge fethetmek için çok kısa. En az ${Math.round(
            limits.minDistanceM,
          )} m ve ${Math.round(limits.minDurationS)} sn gerekiyor.`,
          meta: {
            distanceM: metrics.distanceM,
            durationS: metrics.durationS,
          },
        });
      }
      statsAfter = await this.users.applyRunResult(
        input.userId,
        {
          distanceM: metrics.distanceM,
          durationS: metrics.durationS,
          xp: 0,
          cellsGained: 0,
          cellsStolen: 0,
          areaGainedM2: 0,
          areaStolenM2: 0,
          paceSPerKm: metrics.avgPaceSPerKm,
          ranAt: input.finishedAt,
        },
        manager,
      );
    } else {
      capture = await this.territories.applyRunCapture({
        runId: run.id,
        userId: input.userId,
        points: input.cleanPoints.map((point) => ({
          lat: point.lat,
          lng: point.lng,
        })),
        city: input.dto.city ?? run.city ?? null,
        country: input.dto.country
          ? input.dto.country.toUpperCase()
          : (run.country ?? null),
        manager,
      });

      xp = calculateXp({
        distanceM: metrics.distanceM,
        durationS: metrics.durationS,
        areaGainedM2: capture.areaGainedM2,
        areaStolenM2: capture.areaStolenM2,
        cellsGained: capture.cellsGained,
        cellsStolen: capture.cellsStolen,
      });

      statsAfter = await this.users.applyRunResult(
        input.userId,
        {
          distanceM: metrics.distanceM,
          durationS: metrics.durationS,
          xp,
          cellsGained: capture.cellsGained,
          cellsStolen: capture.cellsStolen,
          areaGainedM2: capture.areaGainedM2,
          areaStolenM2: capture.areaStolenM2,
          paceSPerKm: metrics.avgPaceSPerKm,
          ranAt: input.finishedAt,
        },
        manager,
      );

      for (const victim of capture.victims) {
        await this.users.applyTerritoryLoss(
          victim.userId,
          {
            cellsLost: victim.cellsTaken,
            areaLostM2: victim.areaTakenM2,
          },
          manager,
        );
      }
    }

    run.status = status;
    run.finishedAt = input.finishedAt;
    run.durationS = metrics.durationS;
    run.movingDurationS = metrics.movingDurationS;
    run.distanceM = metrics.distanceM;
    run.avgSpeedMps = metrics.avgSpeedMps;
    run.maxSpeedMps = metrics.maxSpeedMps;
    run.avgPaceSPerKm = metrics.avgPaceSPerKm;
    run.elevationGainM = metrics.elevationGainM;
    run.cellsGained = capture.cellsGained;
    run.cellsStolen = capture.cellsStolen;
    run.cellsDefended = capture.cellsDefended;
    run.areaGainedM2 = capture.areaGainedM2;
    run.areaStolenM2 = capture.areaStolenM2;
    run.areaLostM2 = capture.areaStolenM2;
    run.xpEarned = xp;
    run.capturedCells = capture.capturedCells;
    run.antiCheatVerdict = input.report.verdict;
    run.antiCheatFlags = flags.length > 0 ? flags : null;
    run.trustScore = input.report.trustScore;
    run.pointCount = storedSeqs.size;

    if (metrics.startPoint) {
      run.startLat = run.startLat ?? metrics.startPoint.lat;
      run.startLng = run.startLng ?? metrics.startPoint.lng;
    }
    if (metrics.endPoint) {
      run.endLat = metrics.endPoint.lat;
      run.endLng = metrics.endPoint.lng;
    }
    if (input.dto.city) {
      run.city = input.dto.city;
    }
    if (input.dto.country) {
      run.country = input.dto.country.toUpperCase();
    }

    const saved = await runRepo.save(run);

    return { run: saved, statsAfter, capture, xp, flags };
  }

  /**
   * Stored points ∪ the client's final buffer, deduped by `seq` (already stored
   * sequence numbers win) and returned in sequence order.
   */
  private async mergePoints(
    runId: string,
    dto: FinishRunDto,
  ): Promise<TrackPointInput[]> {
    const stored = await this.pointRepo.find({
      where: { runId },
      order: { seq: 'ASC' },
    });

    const bySeq = new Map<number, TrackPointInput>();
    for (const row of stored) {
      bySeq.set(row.seq, {
        seq: row.seq,
        lat: row.lat,
        lng: row.lng,
        altitude: row.altitude,
        accuracyM: row.accuracyM,
        speedMps: row.speedMps,
        headingDeg: row.headingDeg,
        recordedAt:
          row.recordedAt instanceof Date
            ? row.recordedAt
            : new Date(row.recordedAt),
        isMocked: row.isMocked,
      });
    }

    for (const dtoPoint of dto.points ?? []) {
      if (!bySeq.has(dtoPoint.seq)) {
        bySeq.set(dtoPoint.seq, toTrackPointInput(dtoPoint));
      }
    }

    return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  }

  /* ---------------------------------------------------------------------- */
  /*  Mappers                                                                */
  /* ---------------------------------------------------------------------- */

  private toListItemDto(run: Run): RunListItemDto {
    return {
      id: run.id,
      status: run.status,
      activityType: run.activityType,
      startedAt: toIso(run.startedAt) ?? new Date(0).toISOString(),
      finishedAt: toIso(run.finishedAt),
      durationS: run.durationS ?? 0,
      distanceM: round(run.distanceM ?? 0),
      avgPaceSPerKm: run.avgPaceSPerKm ?? null,
      cellsGained: run.cellsGained ?? 0,
      cellsStolen: run.cellsStolen ?? 0,
      areaGainedM2: round(run.areaGainedM2 ?? 0),
      areaStolenM2: round(run.areaStolenM2 ?? 0),
      xpEarned: run.xpEarned ?? 0,
      city: run.city ?? null,
      antiCheatVerdict: run.antiCheatVerdict ?? AntiCheatVerdict.CLEAN,
    };
  }

  private toVictimDto(victim: TerritoryVictim): RunVictimDto {
    return {
      userId: victim.userId,
      username: victim.username,
      displayName: victim.displayName,
      color: victim.color,
      cellsTaken: victim.cellsTaken,
      areaTakenM2: round(victim.areaTakenM2),
    };
  }

  private toSummaryDto(run: Run, ctx: SummaryContext): RunSummaryDto {
    const areaGainedM2 = round(run.areaGainedM2 ?? 0);
    const areaStolenM2 = round(run.areaStolenM2 ?? 0);
    const levelAfter = ctx.levelAfter > 0 ? ctx.levelAfter : 1;
    const xpIntoLevel = Math.max(0, ctx.newTotalXp - xpForLevel(levelAfter));
    const xpToNextLevel = Math.max(
      0,
      xpForLevel(levelAfter + 1) - ctx.newTotalXp,
    );
    const rankDelta =
      ctx.globalRankBefore !== null && ctx.globalRankAfter !== null
        ? ctx.globalRankBefore - ctx.globalRankAfter
        : 0;

    return {
      id: run.id,
      status: run.status,
      activityType: run.activityType,
      startedAt: toIso(run.startedAt) ?? new Date(0).toISOString(),
      finishedAt: toIso(run.finishedAt),
      distanceM: round(run.distanceM ?? 0),
      durationS: run.durationS ?? 0,
      movingDurationS: run.movingDurationS ?? 0,
      avgSpeedMps: round(run.avgSpeedMps ?? 0, 3),
      maxSpeedMps: round(run.maxSpeedMps ?? 0, 3),
      avgPaceSPerKm: run.avgPaceSPerKm ?? null,
      elevationGainM: round(run.elevationGainM ?? 0, 1),
      cellsGained: run.cellsGained ?? 0,
      cellsStolen: run.cellsStolen ?? 0,
      cellsDefended: run.cellsDefended ?? 0,
      areaGainedM2,
      areaStolenM2,
      areaLostM2: round(run.areaLostM2 ?? 0),
      netAreaM2: round(areaGainedM2 + areaStolenM2),
      xpEarned: run.xpEarned ?? 0,
      levelBefore: ctx.levelBefore,
      levelAfter,
      leveledUp: levelAfter > ctx.levelBefore,
      newTotalXp: ctx.newTotalXp,
      xpIntoLevel,
      xpToNextLevel,
      globalRankBefore: ctx.globalRankBefore,
      globalRankAfter: ctx.globalRankAfter,
      cityRankBefore: ctx.cityRankBefore,
      cityRankAfter: ctx.cityRankAfter,
      rankDelta,
      victims: ctx.victims,
      capturedCells: run.capturedCells ?? [],
      route: ctx.route,
      antiCheat: {
        verdict: run.antiCheatVerdict ?? AntiCheatVerdict.CLEAN,
        trustScore: run.trustScore ?? 100,
        flags: run.antiCheatFlags ?? [],
      },
      achievements: ctx.achievements,
    };
  }

  /**
   * Rebuilds a summary purely from persisted data (used by `GET /runs/:id` and
   * `GET /runs/active`). No anti-cheat pass, no metric recomputation, no ranks.
   */
  private async buildStoredSummary(run: Run): Promise<RunSummaryDto> {
    let route: { lat: number; lng: number }[] = [];
    try {
      const points = await this.pointRepo.find({
        where: { runId: run.id, isOutlier: false },
        order: { seq: 'ASC' },
        select: { lat: true, lng: true, seq: true },
      });
      route = downsampleRoute(points, SUMMARY_ROUTE_POINTS);
    } catch (error) {
      this.logger.warn(
        `Rota yüklenemedi (run ${run.id}): ${this.describe(error)}`,
      );
    }

    let level = 1;
    let totalXp = 0;
    try {
      const stats = await this.users.getStats(run.userId);
      level = stats.level;
      totalXp = stats.totalXp;
    } catch (error) {
      this.logger.warn(
        `Kullanıcı istatistikleri okunamadı (${run.userId}): ${this.describe(error)}`,
      );
    }

    return this.toSummaryDto(run, {
      route,
      victims: [],
      levelBefore: level,
      levelAfter: level,
      newTotalXp: totalXp,
      globalRankBefore: null,
      globalRankAfter: null,
      cityRankBefore: null,
      cityRankAfter: null,
      achievements: [],
    });
  }

  /* ---------------------------------------------------------------------- */
  /*  Helpers                                                                */
  /* ---------------------------------------------------------------------- */

  private async loadActiveRun(userId: string, runId: string): Promise<Run> {
    const run = await this.runRepo.findOne({ where: { id: runId } });
    if (!run || run.userId !== userId) {
      throw new NotFoundException('Koşu bulunamadı.');
    }
    if (run.status !== RunStatus.ACTIVE) {
      throw new ConflictException('Bu koşu artık aktif değil.');
    }
    return run;
  }

  private buildAntiCheatContext(
    activityType: ActivityType,
    deviceMeta?: DeviceMetaDto,
  ): AntiCheatContext {
    return {
      activityType: activityType === ActivityType.WALK ? 'WALK' : 'RUN',
      deviceMeta: deviceMeta
        ? {
            isEmulator: deviceMeta.isEmulator,
            platform: deviceMeta.platform,
            osVersion: deviceMeta.osVersion,
          }
        : undefined,
    };
  }

  private toPointRows(runId: string, points: readonly TrackPointInput[]) {
    return points.map((point) => ({
      runId,
      seq: point.seq,
      lat: point.lat,
      lng: point.lng,
      altitude: point.altitude ?? null,
      accuracyM: point.accuracyM ?? null,
      speedMps: point.speedMps ?? null,
      headingDeg: point.headingDeg ?? null,
      recordedAt: point.recordedAt,
      isMocked: point.isMocked ?? false,
      isOutlier: false,
    }));
  }

  private parseDate(value?: string | null): Date | null {
    if (!value) {
      return null;
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  /** Leaderboard lookups must never break a finish — degrade to `null`. */
  private async safeRank(
    userId: string,
    scope: 'global' | 'city',
    city: string | null,
  ): Promise<number | null> {
    if (scope === 'city' && !city) {
      return null;
    }
    try {
      return await this.leaderboard.getUserRank(userId, {
        scope,
        metric: 'area',
        city,
      });
    } catch (error) {
      this.logger.warn(
        `Sıralama okunamadı (${scope}, ${userId}): ${this.describe(error)}`,
      );
      return null;
    }
  }

  /** Keeps HTTP semantics for known errors, hides internals behind Turkish copy. */
  private wrap(error: unknown, message: string): Error {
    if (error instanceof HttpException) {
      return error;
    }
    this.logger.error(this.describe(error), this.stackOf(error));
    return new InternalServerErrorException(message);
  }

  private describe(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return typeof error === 'string' ? error : JSON.stringify(error);
  }

  private stackOf(error: unknown): string | undefined {
    return error instanceof Error ? error.stack : undefined;
  }
}

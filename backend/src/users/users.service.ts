import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, EntityManager, Repository } from 'typeorm';

import { TerritoryCapture } from '../territories/entities/territory-capture.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserProfileDto, UserStatsDto } from './dto/user-profile.dto';
import { UserStats } from './entities/user-stats.entity';
import { User } from './entities/user.entity';
import { pickTerritoryColor } from '../common/constants/territory-colors';

/**
 * Aggregate delta produced by a finished run. Applied atomically by
 * {@link UsersService.applyRunResult} inside the run-finish transaction.
 */
export interface RunStatsDelta {
  distanceM: number;
  durationS: number;
  xp: number;
  cellsGained: number;
  cellsStolen: number;
  areaGainedM2: number;
  areaStolenM2: number;
  paceSPerKm: number | null;
  ranAt: Date;
}

/** Progress of a user inside their current level. */
export interface LevelProgress {
  level: number;
  xpIntoLevel: number;
  xpToNextLevel: number;
}

/** XP required to *reach* the start of level `n` (spec §2.4, triangular curve). */
export const XP_PER_LEVEL_STEP = 50;

/** Deterministic territory colours handed out at registration. */
const MS_PER_DAY = 86_400_000;
const BAN_TRUST_THRESHOLD = 20;

/** `50 * n * (n - 1) / 2` — cumulative XP needed to be at level `n`. */
export function xpForLevel(level: number): number {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  return (XP_PER_LEVEL_STEP * safeLevel * (safeLevel - 1)) / 2;
}

/** `floor((-1 + sqrt(1 + 8 * totalXp / 50)) / 2) + 1` — inverse of {@link xpForLevel}. */
export function calculateLevel(totalXp: number): number {
  const xp = Number.isFinite(totalXp) ? Math.max(0, totalXp) : 0;
  const level =
    Math.floor((-1 + Math.sqrt(1 + (8 * xp) / XP_PER_LEVEL_STEP)) / 2) + 1;
  return Math.max(1, level);
}

/** Level plus the XP position inside that level. */
export function levelProgress(totalXp: number): LevelProgress {
  const xp = Number.isFinite(totalXp) ? Math.max(0, Math.round(totalXp)) : 0;
  const level = calculateLevel(xp);
  const currentFloor = xpForLevel(level);
  const nextFloor = xpForLevel(level + 1);
  return {
    level,
    xpIntoLevel: Math.max(0, xp - currentFloor),
    xpToNextLevel: Math.max(0, nextFloor - xp),
  };
}

/** Coerces possibly-null numeric columns (postgres `double precision`) to a number. */
function num(value: number | null | undefined): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : 0;
}

/** Non-negative finite number, rounded when `asInt`. */
function positive(value: number | null | undefined, asInt = false): number {
  const raw = Math.max(0, num(value));
  return asInt ? Math.round(raw) : raw;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

/** Whole-day difference between two instants, compared in UTC calendar days. */
function utcDayDiff(from: Date, to: Date): number {
  const a = Date.UTC(
    from.getUTCFullYear(),
    from.getUTCMonth(),
    from.getUTCDate(),
  );
  const b = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((b - a) / MS_PER_DAY);
}

function toDate(value: Date | string): Date {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(UserStats)
    private readonly statsRepository: Repository<UserStats>,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------- lookups

  async findById(id: string): Promise<User | null> {
    if (!id) {
      return null;
    }
    return this.usersRepository.findOne({
      where: { id },
      relations: { stats: true },
    });
  }

  async findByIdOrFail(id: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }
    return user;
  }

  async findByEmail(email: string, withPassword = false): Promise<User | null> {
    if (!email) {
      return null;
    }
    const normalized = email.trim().toLowerCase();
    const qb = this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.stats', 'stats')
      .where('LOWER(user.email) = :email', { email: normalized });

    if (withPassword) {
      qb.addSelect('user.passwordHash');
    }
    return qb.getOne();
  }

  async findByUsername(username: string): Promise<User | null> {
    if (!username) {
      return null;
    }
    return this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.stats', 'stats')
      .where('LOWER(user.username) = :username', {
        username: username.trim().toLowerCase(),
      })
      .getOne();
  }

  /**
   * Case-insensitive search over username + display name.
   * Excludes banned users and (optionally) the caller; richest territory first.
   */
  async searchUsers(
    query: string,
    limit: number,
    excludeUserId?: string,
  ): Promise<User[]> {
    const term = (query ?? '').trim();
    if (!term) {
      return [];
    }
    const safeLimit = clamp(Math.floor(limit) || 20, 1, 50);

    const qb = this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.stats', 'stats')
      .where('(user.username ILIKE :term OR user.displayName ILIKE :term)', {
        term: `%${term}%`,
      })
      .andWhere('user.isBanned = false');

    if (excludeUserId) {
      qb.andWhere('user.id <> :excludeUserId', { excludeUserId });
    }

    return qb
      .orderBy('stats.ownedAreaM2', 'DESC', 'NULLS LAST')
      .addOrderBy('user.username', 'ASC')
      .limit(safeLimit)
      .getMany();
  }

  // ---------------------------------------------------------------- writes

  /** Creates the user and its linked `user_stats` row in a single transaction. */
  async createUser(input: {
    email: string;
    username: string;
    displayName: string;
    passwordHash: string;
    city?: string | null;
    country?: string | null;
    /** Territory colour. Defaults to a deterministic palette pick on the username. */
    color?: string;
  }): Promise<User> {
    const email = input.email.trim().toLowerCase();
    const username = input.username.trim().toLowerCase();
    const displayName = (input.displayName ?? '').trim() || username;

    return this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(User);
      const statsRepo = manager.getRepository(UserStats);

      const emailTaken = await userRepo.findOne({ where: { email } });
      if (emailTaken) {
        throw new ConflictException('Bu e-posta adresi zaten kullanılıyor.');
      }
      const usernameTaken = await userRepo.findOne({ where: { username } });
      if (usernameTaken) {
        throw new ConflictException('Bu kullanıcı adı zaten alınmış.');
      }

      const user = userRepo.create({
        email,
        username,
        displayName,
        passwordHash: input.passwordHash,
        avatarUrl: null,
        color: input.color ?? pickTerritoryColor(username),
        city: input.city ? input.city.trim() : null,
        country: input.country ? input.country.trim().toUpperCase() : null,
        bio: null,
        isActive: true,
        isBanned: false,
        trustScore: 100,
        lastRunAt: null,
      });

      const saved = await userRepo.save(user);
      const stats = await statsRepo.save(
        statsRepo.create({
          userId: saved.id,
          totalRuns: 0,
          totalDistanceM: 0,
          totalDurationS: 0,
          totalXp: 0,
          level: 1,
          ownedCells: 0,
          ownedAreaM2: 0,
          cellsGained: 0,
          cellsStolen: 0,
          cellsLost: 0,
          areaGainedM2: 0,
          areaStolenM2: 0,
          areaLostM2: 0,
          longestRunM: 0,
          bestPaceSPerKm: null,
          currentStreakDays: 0,
          longestStreakDays: 0,
        }),
      );

      saved.stats = stats;
      return saved;
    });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<User> {
    const user = await this.findByIdOrFail(userId);

    if (dto.displayName !== undefined && dto.displayName !== null) {
      user.displayName = dto.displayName.trim();
    }
    if (dto.bio !== undefined) {
      user.bio = dto.bio ? dto.bio.trim() : null;
    }
    if (dto.city !== undefined) {
      user.city = dto.city ? dto.city.trim() : null;
    }
    if (dto.country !== undefined) {
      user.country = dto.country ? dto.country.trim().toUpperCase() : null;
    }
    if (dto.avatarUrl !== undefined) {
      user.avatarUrl = dto.avatarUrl ? dto.avatarUrl.trim() : null;
    }
    if (dto.color !== undefined && dto.color !== null) {
      user.color = dto.color.trim().toUpperCase();
    }

    await this.usersRepository.save(user);
    return this.findByIdOrFail(userId);
  }

  /** Returns the stats row, creating a zeroed one on the fly when missing. */
  async getStats(userId: string): Promise<UserStats> {
    const existing = await this.statsRepository.findOne({ where: { userId } });
    if (existing) {
      return existing;
    }

    const userExists = await this.usersRepository.exists({
      where: { id: userId },
    });
    if (!userExists) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }

    this.logger.warn(
      `Missing user_stats row for user ${userId} — creating it.`,
    );
    return this.statsRepository.save(this.statsRepository.create({ userId }));
  }

  // ---------------------------------------------------------------- mapping

  toProfileDto(user: User, opts?: { includeEmail?: boolean }): UserProfileDto {
    const stats = user.stats;
    const totalXp = positive(stats?.totalXp, true);
    const progress = levelProgress(totalXp);

    const statsDto: UserStatsDto = {
      totalRuns: positive(stats?.totalRuns, true),
      totalDistanceM: num(stats?.totalDistanceM),
      totalDurationS: positive(stats?.totalDurationS, true),
      totalXp,
      level: progress.level,
      ownedCells: positive(stats?.ownedCells, true),
      ownedAreaM2: num(stats?.ownedAreaM2),
      cellsGained: positive(stats?.cellsGained, true),
      cellsStolen: positive(stats?.cellsStolen, true),
      cellsLost: positive(stats?.cellsLost, true),
      areaGainedM2: num(stats?.areaGainedM2),
      areaStolenM2: num(stats?.areaStolenM2),
      areaLostM2: num(stats?.areaLostM2),
      longestRunM: num(stats?.longestRunM),
      bestPaceSPerKm:
        stats && stats.bestPaceSPerKm != null && num(stats.bestPaceSPerKm) > 0
          ? num(stats.bestPaceSPerKm)
          : null,
      currentStreakDays: positive(stats?.currentStreakDays, true),
      longestStreakDays: positive(stats?.longestStreakDays, true),
      xpIntoLevel: progress.xpIntoLevel,
      xpToNextLevel: progress.xpToNextLevel,
    };

    const dto: UserProfileDto = {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl ?? null,
      color: user.color,
      city: user.city ?? null,
      country: user.country ?? null,
      bio: user.bio ?? null,
      trustScore: clamp(positive(user.trustScore, true), 0, 100),
      createdAt: toDate(user.createdAt ?? new Date()).toISOString(),
      stats: statsDto,
    };

    if (opts?.includeEmail) {
      dto.email = user.email;
    }
    return dto;
  }

  // ---------------------------------------------------- transactional deltas

  /**
   * Applies a finished run to the user aggregates. MUST be called with the
   * caller's transactional `manager` — never uses the injected repositories.
   */
  async applyRunResult(
    userId: string,
    delta: RunStatsDelta,
    manager: EntityManager,
  ): Promise<UserStats> {
    const userRepo = manager.getRepository(User);
    const statsRepo = manager.getRepository(UserStats);

    const user = await userRepo.findOne({
      where: { id: userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!user) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }

    let stats = await statsRepo.findOne({
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!stats) {
      stats = statsRepo.create({ userId });
    }

    const distanceM = positive(delta.distanceM);
    const durationS = positive(delta.durationS, true);
    const xp = positive(delta.xp, true);
    const cellsGained = positive(delta.cellsGained, true);
    const cellsStolen = positive(delta.cellsStolen, true);
    const areaGainedM2 = positive(delta.areaGainedM2);
    const areaStolenM2 = positive(delta.areaStolenM2);

    stats.totalRuns = positive(stats.totalRuns, true) + 1;
    stats.totalDistanceM = num(stats.totalDistanceM) + distanceM;
    stats.totalDurationS = positive(stats.totalDurationS, true) + durationS;
    stats.totalXp = positive(stats.totalXp, true) + xp;
    stats.cellsGained = positive(stats.cellsGained, true) + cellsGained;
    stats.cellsStolen = positive(stats.cellsStolen, true) + cellsStolen;
    stats.cellsLost = positive(stats.cellsLost, true);
    stats.areaGainedM2 = num(stats.areaGainedM2) + areaGainedM2;
    stats.areaStolenM2 = num(stats.areaStolenM2) + areaStolenM2;
    stats.areaLostM2 = num(stats.areaLostM2);

    stats.ownedCells = Math.max(
      0,
      positive(stats.ownedCells, true) + cellsGained + cellsStolen,
    );
    stats.ownedAreaM2 = Math.max(
      0,
      num(stats.ownedAreaM2) + areaGainedM2 + areaStolenM2,
    );

    stats.longestRunM = Math.max(num(stats.longestRunM), distanceM);

    const pace = delta.paceSPerKm;
    if (pace != null && Number.isFinite(pace) && pace > 0) {
      const best = stats.bestPaceSPerKm;
      stats.bestPaceSPerKm =
        best == null || num(best) <= 0 ? pace : Math.min(num(best), pace);
    }

    stats.level = calculateLevel(stats.totalXp);

    // ---- streaks (UTC calendar days) ------------------------------------
    const ranAt = toDate(delta.ranAt);
    const previousStreak = Math.max(0, positive(stats.currentStreakDays, true));
    let currentStreak: number;

    if (!user.lastRunAt) {
      currentStreak = 1;
    } else {
      const dayDiff = utcDayDiff(toDate(user.lastRunAt), ranAt);
      if (dayDiff === 0) {
        currentStreak = Math.max(1, previousStreak);
      } else if (dayDiff === 1) {
        currentStreak = Math.max(1, previousStreak) + 1;
      } else {
        currentStreak = 1;
      }
    }

    stats.currentStreakDays = currentStreak;
    stats.longestStreakDays = Math.max(
      positive(stats.longestStreakDays, true),
      currentStreak,
    );

    // Keep `lastRunAt` monotonic so back-dated uploads cannot rewind history.
    user.lastRunAt =
      user.lastRunAt && toDate(user.lastRunAt).getTime() > ranAt.getTime()
        ? user.lastRunAt
        : ranAt;

    await userRepo.save(user);
    return statsRepo.save(stats);
  }

  /** Applies territory taken away from a user by somebody else's run. */
  async applyTerritoryLoss(
    userId: string,
    loss: { cellsLost: number; areaLostM2: number },
    manager: EntityManager,
  ): Promise<void> {
    const statsRepo = manager.getRepository(UserStats);

    let stats = await statsRepo.findOne({
      where: { userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!stats) {
      const userExists = await manager.getRepository(User).exists({
        where: { id: userId },
      });
      if (!userExists) {
        return;
      }
      stats = statsRepo.create({ userId });
    }

    const cellsLost = positive(loss.cellsLost, true);
    const areaLostM2 = positive(loss.areaLostM2);

    stats.cellsLost = positive(stats.cellsLost, true) + cellsLost;
    stats.areaLostM2 = num(stats.areaLostM2) + areaLostM2;
    stats.ownedCells = Math.max(
      0,
      positive(stats.ownedCells, true) - cellsLost,
    );
    stats.ownedAreaM2 = Math.max(0, num(stats.ownedAreaM2) - areaLostM2);

    await statsRepo.save(stats);
  }

  /** Moves the trust score by `delta`, clamped to 0..100; bans below 20. */
  async adjustTrustScore(
    userId: string,
    delta: number,
    manager?: EntityManager,
  ): Promise<void> {
    const userRepo = manager
      ? manager.getRepository(User)
      : this.usersRepository;

    const user = await userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }

    const current = clamp(positive(user.trustScore, true), 0, 100);
    const next = clamp(Math.round(current + num(delta)), 0, 100);

    user.trustScore = next;
    if (next < BAN_TRUST_THRESHOLD) {
      user.isBanned = true;
      this.logger.warn(
        `User ${userId} auto-banned: trust score fell to ${next}.`,
      );
    }

    await userRepo.save(user);
  }

  // ------------------------------------------------------- account deletion

  /**
   * Irreversibly deletes the account, as required by App Store guideline
   * 5.1.1(v) and the GDPR right to erasure.
   *
   * Every table with a foreign key to `users` declares `ON DELETE CASCADE`, so
   * a single delete also removes refresh tokens, friendships, runs, their track
   * points, territory cells and the stats row. `territory_captures` is a
   * deliberately FK-less audit log, so it is cleaned by hand: captures *by*
   * this user disappear along with the cells they describe, while captures
   * where they were merely the previous owner keep their history but lose the
   * dangling identifier.
   *
   * The current password is re-checked here rather than trusted from the access
   * token: a leaked token must not be enough to erase somebody's account.
   */
  async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :userId', { userId })
      .getOne();

    if (!user) {
      throw new NotFoundException('Kullanıcı bulunamadı.');
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Şifre hatalı.');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(TerritoryCapture, { toUserId: userId });
      await manager.update(
        TerritoryCapture,
        { fromUserId: userId },
        { fromUserId: null },
      );
      await manager.getRepository(User).delete({ id: userId });
    });

    this.logger.log(`User ${userId} deleted their own account.`);
  }
}

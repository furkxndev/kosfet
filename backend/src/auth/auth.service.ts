import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { IsNull, LessThan, Repository } from 'typeorm';
import { AppConfigService } from '../config/config.service';
import { UserProfileDto } from '../users/dto/user-profile.dto';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AuthTokensDto } from './dto/auth-tokens.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshToken } from './entities/refresh-token.entity';
import type { JwtAccessPayload } from './strategies/jwt.strategy';
import type { JwtRefreshPayload } from './strategies/jwt-refresh.strategy';
import {
  TERRITORY_COLOR_PALETTE,
  pickTerritoryColor,
} from '../common/constants/territory-colors';

/** Transport metadata recorded alongside every issued refresh token. */
export interface RequestMeta {
  userAgent?: string;
  ip?: string;
}

/** bcrypt cost factor used for every stored password hash. */
export const BCRYPT_SALT_ROUNDS = 12;

/** Payload handed to `UsersService.createUser` when a registration succeeds. */
export interface CreateUserInput {
  email: string;
  username: string;
  displayName: string;
  passwordHash: string;
  /** Territory colour picked from {@link TERRITORY_COLOR_PALETTE}. */
  color: string;
  city?: string | null;
  country?: string | null;
}

/**
 * Territory colours assigned at registration. Deterministically derived from
 * the username so a user always keeps the same colour, while the palette stays
 * varied enough to tell neighbouring players apart on the map.
 */
/** sha256 hex digest — refresh tokens are never stored in clear text. */
function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Converts a JWT-style TTL string into seconds.
 * Accepts `'45s'`, `'15m'`, `'12h'`, `'30d'`, `'2w'` or a bare number of seconds.
 */
export function parseTtlToSeconds(ttl: string): number {
  const raw = (ttl ?? '').trim().toLowerCase();
  const match = /^(\d+(?:\.\d+)?)\s*(s|m|h|d|w)?$/.exec(raw);

  if (!match) {
    return 900;
  }

  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) {
    return 900;
  }

  const multipliers: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
    w: 604800,
  };
  const unit = match[2] ?? 's';

  return Math.floor(amount * (multipliers[unit] ?? 1));
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
  ) {}

  /* ------------------------------------------------------------------ */
  /*  Public API                                                         */
  /* ------------------------------------------------------------------ */

  async register(dto: RegisterDto, meta: RequestMeta): Promise<AuthTokensDto> {
    const email = dto.email.trim().toLowerCase();
    const username = dto.username.trim().toLowerCase();

    const [existingByEmail, existingByUsername] = await Promise.all([
      this.usersService.findByEmail(email),
      this.usersService.findByUsername(username),
    ]);

    if (existingByEmail) {
      throw new ConflictException('Bu e-posta adresi zaten kullanılıyor');
    }
    if (existingByUsername) {
      throw new ConflictException('Bu kullanıcı adı zaten alınmış');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    // Declared as a named type (not an inline literal) so the extra `color`
    // hint is accepted whether or not UsersService.createUser declares it.
    const createInput: CreateUserInput = {
      email,
      username,
      displayName: dto.displayName.trim(),
      passwordHash,
      color: pickTerritoryColor(username),
      city: dto.city?.trim() || null,
      country: dto.country?.trim().toUpperCase() || null,
    };

    const user = await this.usersService.createUser(createInput);

    this.logger.log(`New user registered: ${user.username} (${user.id})`);

    return this.issueTokens(user, meta);
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthTokensDto> {
    const identifier = dto.emailOrUsername.trim().toLowerCase();
    const invalidCredentials = new UnauthorizedException(
      'E-posta/kullanıcı adı veya şifre hatalı',
    );

    const user = await this.findLoginCandidate(identifier);

    if (!user || !user.passwordHash) {
      throw invalidCredentials;
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw invalidCredentials;
    }

    if (user.isBanned) {
      throw new ForbiddenException('Hesabınız askıya alınmıştır');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Hesabınız devre dışı bırakılmıştır');
    }

    await this.cleanupExpired(user.id);

    return this.issueTokens(user, meta);
  }

  async refresh(
    dto: RefreshTokenDto,
    meta: RequestMeta,
  ): Promise<AuthTokensDto> {
    const invalidToken = new UnauthorizedException(
      'Yenileme jetonu geçersiz veya süresi dolmuş',
    );

    let payload: JwtRefreshPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtRefreshPayload>(
        dto.refreshToken,
        { secret: this.config.jwt.refreshSecret },
      );
    } catch {
      throw invalidToken;
    }

    if (!payload?.sub) {
      throw invalidToken;
    }

    const tokenHash = sha256(dto.refreshToken);
    const stored = await this.refreshTokenRepository.findOne({
      where: { tokenHash },
    });

    if (!stored || stored.userId !== payload.sub) {
      throw invalidToken;
    }

    // Token-reuse defence: a revoked token being replayed means the token
    // family is compromised — kill every session of that user.
    if (stored.revokedAt) {
      await this.revokeAllForUser(stored.userId);
      this.logger.warn(
        `Refresh token reuse detected for user ${stored.userId}; all sessions revoked.`,
      );
      throw new UnauthorizedException(
        'Yenileme jetonu tekrar kullanıldı, tüm oturumlar kapatıldı. Lütfen tekrar giriş yapınız',
      );
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw invalidToken;
    }

    const user = await this.usersService.findById(stored.userId);
    if (!user) {
      throw invalidToken;
    }
    if (user.isBanned) {
      throw new ForbiddenException('Hesabınız askıya alınmıştır');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Hesabınız devre dışı bırakılmıştır');
    }

    // Rotation: the presented token dies with this request.
    stored.revokedAt = new Date();
    await this.refreshTokenRepository.save(stored);

    await this.cleanupExpired(user.id);

    return this.issueTokens(user, meta);
  }

  async logout(userId: string, dto: RefreshTokenDto): Promise<void> {
    const tokenHash = sha256(dto.refreshToken);

    // Idempotent: a token that is unknown or already revoked is a no-op.
    await this.refreshTokenRepository.update(
      { userId, tokenHash, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    await this.cleanupExpired(userId);
  }

  /* ------------------------------------------------------------------ */
  /*  Internals                                                          */
  /* ------------------------------------------------------------------ */

  /** Resolves an e-mail-or-username identifier to a user WITH its password hash. */
  private async findLoginCandidate(identifier: string): Promise<User | null> {
    const byEmail = await this.usersService.findByEmail(identifier, true);
    if (byEmail) {
      return byEmail;
    }

    const byUsername = await this.usersService.findByUsername(identifier);
    if (!byUsername) {
      return null;
    }
    if (byUsername.passwordHash) {
      return byUsername;
    }

    // `findByUsername` does not select the hash — re-read it by e-mail.
    return this.usersService.findByEmail(byUsername.email, true);
  }

  /**
   * Signs a fresh access/refresh pair and persists the refresh token hash.
   * `expiresIn` in the response is the ACCESS token lifetime, in seconds.
   */
  private async issueTokens(
    user: User,
    meta: RequestMeta,
  ): Promise<AuthTokensDto> {
    const { accessSecret, accessTtl, refreshSecret, refreshTtl } =
      this.config.jwt;

    const accessTtlS = parseTtlToSeconds(accessTtl);
    const refreshTtlS = parseTtlToSeconds(refreshTtl);
    const jti = this.newJti();

    const accessPayload: JwtAccessPayload = {
      sub: user.id,
      email: user.email,
      username: user.username,
    };
    const refreshPayload: JwtRefreshPayload = { sub: user.id, jti };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: accessSecret,
        expiresIn: accessTtlS,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: refreshSecret,
        expiresIn: refreshTtlS,
      }),
    ]);

    const row = this.refreshTokenRepository.create({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + refreshTtlS * 1000),
      revokedAt: null,
      userAgent: meta.userAgent ? meta.userAgent.slice(0, 255) : null,
      ip: meta.ip ? meta.ip.slice(0, 64) : null,
    });
    await this.refreshTokenRepository.save(row);

    return {
      accessToken,
      refreshToken,
      expiresIn: accessTtlS,
      user: await this.buildProfile(user.id),
    };
  }

  /** Loads the freshest profile (with stats) for the token response. */
  private async buildProfile(userId: string): Promise<UserProfileDto> {
    const user = await this.usersService.findByIdOrFail(userId);
    if (!user.stats) {
      user.stats = await this.usersService.getStats(userId);
    }
    return this.usersService.toProfileDto(user, { includeEmail: true });
  }

  private newJti(): string {
    return createHash('sha256')
      .update(`${Date.now()}:${Math.random()}:${process.pid}`)
      .digest('hex')
      .slice(0, 32);
  }

  private async revokeAllForUser(userId: string): Promise<void> {
    await this.refreshTokenRepository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  /** Opportunistic housekeeping — keeps the refresh_tokens table small. */
  private async cleanupExpired(userId: string): Promise<void> {
    try {
      await this.refreshTokenRepository.delete({
        userId,
        expiresAt: LessThan(new Date()),
      });
    } catch (error) {
      this.logger.warn(
        `Refresh token cleanup failed for user ${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

// Re-exported so callers that already depend on AuthService keep working.
export { TERRITORY_COLOR_PALETTE, pickTerritoryColor };

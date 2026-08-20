import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

/** Which population is ranked. */
export type LeaderboardScope = 'global' | 'city' | 'friends';

/** Which number decides the ordering. */
export type LeaderboardMetric = 'area' | 'xp' | 'distance' | 'cells';

/** Time window the metric is measured over. */
export type LeaderboardPeriod = 'all' | 'week' | 'month';

export const LEADERBOARD_SCOPES: readonly LeaderboardScope[] = [
  'global',
  'city',
  'friends',
] as const;

export const LEADERBOARD_METRICS: readonly LeaderboardMetric[] = [
  'area',
  'xp',
  'distance',
  'cells',
] as const;

export const LEADERBOARD_PERIODS: readonly LeaderboardPeriod[] = [
  'all',
  'week',
  'month',
] as const;

/**
 * `GET /leaderboard` query string.
 *
 * Every field is optional — the defaults describe the "home" leaderboard
 * (global, by owned territory area, all time).
 */
export class LeaderboardQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: LEADERBOARD_SCOPES as LeaderboardScope[],
    default: 'global',
    description:
      'global: herkes · city: aynı şehirdeki koşucular · friends: arkadaşların',
  })
  @IsOptional()
  @IsIn(LEADERBOARD_SCOPES as LeaderboardScope[])
  scope: LeaderboardScope = 'global';

  @ApiPropertyOptional({
    enum: LEADERBOARD_METRICS as LeaderboardMetric[],
    default: 'area',
    description:
      'area: fethedilen alan (m²) · xp: puan · distance: mesafe (m) · cells: bölge sayısı',
  })
  @IsOptional()
  @IsIn(LEADERBOARD_METRICS as LeaderboardMetric[])
  metric: LeaderboardMetric = 'area';

  @ApiPropertyOptional({
    enum: LEADERBOARD_PERIODS as LeaderboardPeriod[],
    default: 'all',
    description:
      'all: tüm zamanlar (user_stats) · week/month: son 7/30 günün koşuları',
  })
  @IsOptional()
  @IsIn(LEADERBOARD_PERIODS as LeaderboardPeriod[])
  period: LeaderboardPeriod = 'all';

  @ApiPropertyOptional({
    example: 'İstanbul',
    maxLength: 120,
    description:
      'scope=city için şehir adı. Boş bırakılırsa kullanıcının kendi şehri kullanılır.',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim().length > 0
      ? value.trim()
      : undefined,
  )
  @IsString()
  @MaxLength(120)
  city?: string;
}

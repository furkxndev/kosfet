import { ApiProperty } from '@nestjs/swagger';
import {
  LEADERBOARD_METRICS,
  LEADERBOARD_PERIODS,
  LEADERBOARD_SCOPES,
  type LeaderboardMetric,
  type LeaderboardPeriod,
  type LeaderboardScope,
} from './leaderboard-query.dto';

/** One row of a leaderboard table. */
export class LeaderboardEntryDto {
  @ApiProperty({ example: 1, description: 'Dense-safe RANK() over the scope' })
  rank: number;

  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty({ example: 'ahmet' })
  username: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  displayName: string;

  @ApiProperty({ type: String, nullable: true })
  avatarUrl: string | null;

  @ApiProperty({ example: '#22D3A8' })
  color: string;

  @ApiProperty({ type: String, nullable: true, example: 'İstanbul' })
  city: string | null;

  @ApiProperty({ example: 7 })
  level: number;

  @ApiProperty({
    example: 124500.5,
    description: 'The metric this leaderboard is sorted by',
  })
  value: number;

  @ApiProperty({ example: 312 })
  ownedCells: number;

  @ApiProperty({ example: 4694664 })
  ownedAreaM2: number;

  @ApiProperty({ example: 18240 })
  totalXp: number;

  @ApiProperty({ example: 183420.7 })
  totalDistanceM: number;

  @ApiProperty({ description: 'True for the requesting user' })
  isMe: boolean;

  @ApiProperty({
    description: 'True when the viewer and this user are friends',
  })
  isFriend: boolean;
}

/** `GET /leaderboard` response envelope. */
export class LeaderboardResponseDto {
  @ApiProperty({ enum: LEADERBOARD_SCOPES as LeaderboardScope[] })
  scope: LeaderboardScope;

  @ApiProperty({ enum: LEADERBOARD_METRICS as LeaderboardMetric[] })
  metric: LeaderboardMetric;

  @ApiProperty({ enum: LEADERBOARD_PERIODS as LeaderboardPeriod[] })
  period: LeaderboardPeriod;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Resolved city for scope=city, null otherwise',
  })
  city: string | null;

  @ApiProperty({ type: [LeaderboardEntryDto] })
  entries: LeaderboardEntryDto[];

  @ApiProperty({
    type: LeaderboardEntryDto,
    nullable: true,
    description:
      'The viewer own row, carrying the true rank even when it is off the current page',
  })
  me: LeaderboardEntryDto | null;

  @ApiProperty({ example: 4821 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 242 })
  totalPages: number;
}

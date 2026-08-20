import { ApiProperty } from '@nestjs/swagger';
import {
  AntiCheatSeverity,
  AntiCheatVerdict,
} from '../../anticheat/dto/anticheat-report.dto';
import type { AntiCheatFlag } from '../../anticheat/dto/anticheat-report.dto';
import { ActivityType, RunStatus } from '../entities/run.entity';

/** Swagger schema shared by every `AntiCheatFlag[]` field. */
const ANTI_CHEAT_FLAG_SCHEMA = {
  type: 'array' as const,
  items: {
    type: 'object' as const,
    properties: {
      code: { type: 'string' },
      severity: { type: 'string', enum: Object.values(AntiCheatSeverity) },
      message: { type: 'string' },
      atSeq: { type: 'number' },
      meta: { type: 'object', additionalProperties: true },
    },
    required: ['code', 'severity', 'message'],
  },
};

/** Response of `POST /runs/start`. */
export class StartRunResponseDto {
  @ApiProperty({ format: 'uuid' })
  runId: string;

  @ApiProperty({ type: String, format: 'date-time' })
  startedAt: string;
}

/** Response of `POST /runs/:id/cancel`. */
export class RunActionResultDto {
  @ApiProperty({ example: true })
  success: boolean;
}

/** Response of `POST /runs/:id/track`. */
export class TrackAckDto {
  @ApiProperty({ example: 18, description: 'Kabul edilen nokta sayısı' })
  accepted: number;

  @ApiProperty({ example: 2, description: 'Elenen nokta sayısı' })
  rejected: number;

  @ApiProperty({
    example: 412,
    description: 'Koşuya şu ana kadar kaydedilmiş toplam nokta sayısı',
  })
  totalPoints: number;

  @ApiProperty({ example: 3241.7, description: 'Koşunun güncel mesafesi (m)' })
  distanceM: number;

  @ApiProperty({
    type: [String],
    description: 'Bu partiden türeyen H3 hücre önizlemesi (en fazla 300)',
  })
  cellsPreview: string[];

  @ApiProperty(ANTI_CHEAT_FLAG_SCHEMA)
  warnings: AntiCheatFlag[];
}

/** One entry of `GET /runs`. */
export class RunListItemDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: RunStatus, enumName: 'RunStatus' })
  status: RunStatus;

  @ApiProperty({ enum: ActivityType, enumName: 'ActivityType' })
  activityType: ActivityType;

  @ApiProperty({ type: String, format: 'date-time' })
  startedAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finishedAt: string | null;

  @ApiProperty({ example: 2604 })
  durationS: number;

  @ApiProperty({ example: 7412.3 })
  distanceM: number;

  @ApiProperty({ nullable: true, example: 351.2 })
  avgPaceSPerKm: number | null;

  @ApiProperty({ example: 34 })
  cellsGained: number;

  @ApiProperty({ example: 11 })
  cellsStolen: number;

  @ApiProperty({ example: 511598.4 })
  areaGainedM2: number;

  @ApiProperty({ example: 165517.0 })
  areaStolenM2: number;

  @ApiProperty({ example: 1842 })
  xpEarned: number;

  @ApiProperty({ nullable: true, example: 'İstanbul' })
  city: string | null;

  @ApiProperty({ enum: AntiCheatVerdict, enumName: 'AntiCheatVerdict' })
  antiCheatVerdict: AntiCheatVerdict;
}

/** A user who lost territory to this run. */
export class RunVictimDto {
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty({ example: 'ahmet' })
  username: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  displayName: string;

  @ApiProperty({ example: '#FF7A45' })
  color: string;

  @ApiProperty({ example: 14 })
  cellsTaken: number;

  @ApiProperty({ example: 210658.0 })
  areaTakenM2: number;
}

/** Anti-cheat verdict block embedded in the run summary. */
export class RunAntiCheatDto {
  @ApiProperty({ enum: AntiCheatVerdict, enumName: 'AntiCheatVerdict' })
  verdict: AntiCheatVerdict;

  @ApiProperty({ minimum: 0, maximum: 100, example: 100 })
  trustScore: number;

  @ApiProperty(ANTI_CHEAT_FLAG_SCHEMA)
  flags: AntiCheatFlag[];
}

/** One downsampled coordinate of the run route. */
export class RunRoutePointDto {
  @ApiProperty({ example: 41.0082 })
  lat: number;

  @ApiProperty({ example: 28.9784 })
  lng: number;
}

/** Full gamified result of a run — the payload behind the post-run screen. */
export class RunSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: RunStatus, enumName: 'RunStatus' })
  status: RunStatus;

  @ApiProperty({ enum: ActivityType, enumName: 'ActivityType' })
  activityType: ActivityType;

  @ApiProperty({ type: String, format: 'date-time' })
  startedAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  finishedAt: string | null;

  @ApiProperty({ example: 7412.3 })
  distanceM: number;

  @ApiProperty({ example: 2604 })
  durationS: number;

  @ApiProperty({ example: 2488 })
  movingDurationS: number;

  @ApiProperty({ example: 2.85 })
  avgSpeedMps: number;

  @ApiProperty({ example: 4.12 })
  maxSpeedMps: number;

  @ApiProperty({ nullable: true, example: 351.2 })
  avgPaceSPerKm: number | null;

  @ApiProperty({ example: 42.5 })
  elevationGainM: number;

  @ApiProperty({ example: 34 })
  cellsGained: number;

  @ApiProperty({ example: 11 })
  cellsStolen: number;

  @ApiProperty({ example: 6 })
  cellsDefended: number;

  @ApiProperty({ example: 511598.4 })
  areaGainedM2: number;

  @ApiProperty({ example: 165517.0 })
  areaStolenM2: number;

  @ApiProperty({
    example: 165517.0,
    description: 'Bu koşunun rakiplerden aldığı toplam alan',
  })
  areaLostM2: number;

  @ApiProperty({
    example: 677115.4,
    description: 'areaGainedM2 + areaStolenM2',
  })
  netAreaM2: number;

  @ApiProperty({ example: 1842 })
  xpEarned: number;

  @ApiProperty({ example: 7 })
  levelBefore: number;

  @ApiProperty({ example: 8 })
  levelAfter: number;

  @ApiProperty({ example: true })
  leveledUp: boolean;

  @ApiProperty({ example: 18420 })
  newTotalXp: number;

  @ApiProperty({ example: 620, description: 'Mevcut seviyede kazanılan XP' })
  xpIntoLevel: number;

  @ApiProperty({ example: 780, description: 'Sonraki seviyeye kalan XP' })
  xpToNextLevel: number;

  @ApiProperty({ nullable: true, example: 1482 })
  globalRankBefore: number | null;

  @ApiProperty({ nullable: true, example: 1391 })
  globalRankAfter: number | null;

  @ApiProperty({ nullable: true, example: 74 })
  cityRankBefore: number | null;

  @ApiProperty({ nullable: true, example: 68 })
  cityRankAfter: number | null;

  @ApiProperty({
    example: 91,
    description: 'Pozitif değer sıralamada yükseliş demektir',
  })
  rankDelta: number;

  @ApiProperty({ type: () => [RunVictimDto] })
  victims: RunVictimDto[];

  @ApiProperty({
    type: [String],
    description: 'Bu koşuda fethedilen H3 hücreleri',
  })
  capturedCells: string[];

  @ApiProperty({
    type: () => [RunRoutePointDto],
    description: 'En fazla 500 noktaya seyreltilmiş rota',
  })
  route: RunRoutePointDto[];

  @ApiProperty({ type: () => RunAntiCheatDto })
  antiCheat: RunAntiCheatDto;

  @ApiProperty({
    type: [String],
    example: ['İlk Fetih', '10 km Kulübü'],
    description: 'Bu koşuda açılan başarımlar',
  })
  achievements: string[];
}

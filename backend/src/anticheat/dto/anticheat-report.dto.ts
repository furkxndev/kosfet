import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { TrackPointInput } from '../../common/types/track-point.type';

/** How badly a single anti-cheat rule was violated. */
export enum AntiCheatSeverity {
  INFO = 'INFO',
  WARNING = 'WARNING',
  CRITICAL = 'CRITICAL',
}

/** Overall outcome of analysing a run's track. */
export enum AntiCheatVerdict {
  CLEAN = 'CLEAN',
  SUSPICIOUS = 'SUSPICIOUS',
  REJECTED = 'REJECTED',
}

/** One rule violation raised by a check strategy. */
export interface AntiCheatFlag {
  /** Machine readable rule id, e.g. `MOCK_LOCATION`, `SPEED_LIMIT`. */
  code: string;
  severity: AntiCheatSeverity;
  /** Human readable (Turkish) explanation shown in the run summary. */
  message: string;
  /** Sequence number of the offending track point, when applicable. */
  atSeq?: number;
  meta?: Record<string, unknown>;
}

/** Extra context handed to the analyzer alongside the raw track. */
export interface AntiCheatContext {
  activityType: 'RUN' | 'WALK';
  deviceMeta?: {
    isEmulator?: boolean;
    platform?: string;
    osVersion?: string;
  };
}

/** Result of `AntiCheatService.analyze()`. */
export class AntiCheatReportDto {
  @ApiProperty({ enum: AntiCheatVerdict, enumName: 'AntiCheatVerdict' })
  verdict: AntiCheatVerdict;

  @ApiProperty({
    minimum: 0,
    maximum: 100,
    example: 100,
    description: 'clamp(100 - Σ severityWeight, 0, 100)',
  })
  trustScore: number;

  @ApiProperty({
    type: 'array',
    description: 'Every rule violation detected on this track',
    items: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        severity: { type: 'string', enum: Object.values(AntiCheatSeverity) },
        message: { type: 'string' },
        atSeq: { type: 'number' },
        meta: { type: 'object', additionalProperties: true },
      },
      required: ['code', 'severity', 'message'],
    },
  })
  flags: AntiCheatFlag[];

  @ApiProperty({ example: 412, description: 'Points kept for scoring' })
  acceptedPoints: number;

  @ApiProperty({ example: 3, description: 'Points dropped as outliers' })
  rejectedPoints: number;

  @ApiPropertyOptional({
    description:
      'Points that survived every check, in sequence order. Internal payload — not serialised to clients.',
  })
  cleanPoints: TrackPointInput[];
}

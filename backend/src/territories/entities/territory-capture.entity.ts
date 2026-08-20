import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Append-only audit trail of ownership transfers.
 * Powers the activity feed and the "kurbanlar" list on the run summary.
 */
@Entity('territory_captures')
export class TerritoryCapture {
  /** bigserial — pg returns bigint as string. */
  @ApiProperty({ example: '58120' })
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @ApiProperty({ example: '8a2a1072b59ffff', maxLength: 20 })
  @Index()
  @Column({ type: 'varchar', length: 20 })
  h3Index: string;

  @ApiProperty({ format: 'uuid' })
  @Index()
  @Column({ type: 'uuid' })
  runId: string;

  /** Previous owner. `null` when the cell was unowned. */
  @ApiPropertyOptional({ nullable: true, format: 'uuid' })
  @Index()
  @Column({ type: 'uuid', nullable: true })
  fromUserId: string | null;

  @ApiProperty({ format: 'uuid' })
  @Index()
  @Column({ type: 'uuid' })
  toUserId: string;

  @ApiProperty({ example: 15047.5 })
  @Column({ type: 'double precision', default: 0 })
  areaM2: number;

  @ApiProperty({ type: String, format: 'date-time' })
  @Index()
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  capturedAt: Date;
}

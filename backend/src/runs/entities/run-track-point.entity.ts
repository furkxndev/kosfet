import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Run } from './run.entity';

/** A single GPS sample belonging to a run. Kept even when dropped as an outlier. */
@Entity('run_track_points')
@Index(['runId', 'seq'], { unique: true })
export class RunTrackPoint {
  /** bigserial — pg returns bigint as string. */
  @ApiProperty({ example: '10231' })
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  @Index()
  @Column({ type: 'uuid' })
  runId: string;

  @ManyToOne(() => Run, (run) => run.points, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'runId' })
  run?: Run;

  @ApiProperty({ description: 'Monotonic index within the run, starting at 0' })
  @Column({ type: 'int' })
  seq: number;

  @ApiProperty({ example: 41.0082 })
  @Column({ type: 'double precision' })
  lat: number;

  @ApiProperty({ example: 28.9784 })
  @Column({ type: 'double precision' })
  lng: number;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  altitude: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Horizontal accuracy in metres',
  })
  @Column({ type: 'double precision', nullable: true })
  accuracyM: number | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  speedMps: number | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  headingDeg: number | null;

  @ApiProperty({ type: String, format: 'date-time' })
  @Column({ type: 'timestamptz' })
  recordedAt: Date;

  @ApiProperty({ default: false })
  @Column({ type: 'boolean', default: false })
  isMocked: boolean;

  /** Dropped by the anti-cheat engine but retained for audit. */
  @ApiProperty({ default: false })
  @Column({ type: 'boolean', default: false })
  isOutlier: boolean;
}

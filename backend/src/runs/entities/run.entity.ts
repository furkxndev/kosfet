import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AntiCheatVerdict } from '../../anticheat/dto/anticheat-report.dto';
import type { AntiCheatFlag } from '../../anticheat/dto/anticheat-report.dto';
import { User } from '../../users/entities/user.entity';
import { RunTrackPoint } from './run-track-point.entity';

export enum RunStatus {
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

export enum ActivityType {
  RUN = 'RUN',
  WALK = 'WALK',
}

@Entity('runs')
@Index(['userId', 'startedAt'])
export class Run {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ format: 'uuid' })
  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @ApiProperty({
    enum: RunStatus,
    enumName: 'RunStatus',
    default: RunStatus.ACTIVE,
  })
  @Index()
  @Column({ type: 'enum', enum: RunStatus, default: RunStatus.ACTIVE })
  status: RunStatus;

  @ApiProperty({
    enum: ActivityType,
    enumName: 'ActivityType',
    default: ActivityType.RUN,
  })
  @Column({ type: 'enum', enum: ActivityType, default: ActivityType.RUN })
  activityType: ActivityType;

  @ApiProperty({ type: String, format: 'date-time' })
  @Column({ type: 'timestamptz' })
  startedAt: Date;

  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  @ApiProperty({ default: 0, description: 'Wall clock duration in seconds' })
  @Column({ type: 'int', default: 0 })
  durationS: number;

  @ApiProperty({ default: 0, description: 'Duration excluding idle time' })
  @Column({ type: 'int', default: 0 })
  movingDurationS: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  distanceM: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  avgSpeedMps: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  maxSpeedMps: number;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  avgPaceSPerKm: number | null;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  elevationGainM: number;

  @ApiProperty({ default: 0, description: 'Previously unowned cells claimed' })
  @Column({ type: 'int', default: 0 })
  cellsGained: number;

  @ApiProperty({ default: 0, description: 'Cells taken from other users' })
  @Column({ type: 'int', default: 0 })
  cellsStolen: number;

  @ApiProperty({ default: 0, description: 'Own cells re-visited' })
  @Column({ type: 'int', default: 0 })
  cellsDefended: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  areaGainedM2: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  areaStolenM2: number;

  /** Area this run took FROM other users (mirror of their loss). */
  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  areaLostM2: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  xpEarned: number;

  /** H3 indexes claimed by this run. */
  @ApiProperty({ type: [String] })
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  capturedCells: string[];

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  startLat: number | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  startLng: number | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  endLat: number | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  endLng: number | null;

  @ApiPropertyOptional({ nullable: true, example: 'İstanbul' })
  @Index()
  @Column({ type: 'varchar', length: 120, nullable: true })
  city: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'TR', maxLength: 2 })
  @Column({ type: 'varchar', length: 2, nullable: true })
  country: string | null;

  @ApiProperty({ default: 100, minimum: 0, maximum: 100 })
  @Column({ type: 'int', default: 100 })
  trustScore: number;

  @ApiProperty({
    enum: AntiCheatVerdict,
    enumName: 'AntiCheatVerdict',
    default: AntiCheatVerdict.CLEAN,
  })
  @Column({
    type: 'enum',
    enum: AntiCheatVerdict,
    default: AntiCheatVerdict.CLEAN,
  })
  antiCheatVerdict: AntiCheatVerdict;

  @ApiPropertyOptional({
    nullable: true,
    type: 'array',
    items: { type: 'object' },
  })
  @Column({ type: 'jsonb', nullable: true })
  antiCheatFlags: AntiCheatFlag[] | null;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  pointCount: number;

  @ApiProperty({ type: String, format: 'date-time' })
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => RunTrackPoint, (point) => point.run)
  points?: RunTrackPoint[];
}

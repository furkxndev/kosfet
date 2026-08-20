import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from './user.entity';

/** Denormalised per-user aggregates, recomputed on every run finish. */
@Entity('user_stats')
export class UserStats {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ format: 'uuid' })
  @Column({ type: 'uuid', unique: true })
  userId: string;

  @OneToOne(() => User, (user) => user.stats, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  totalRuns: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  totalDistanceM: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  totalDurationS: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  totalXp: number;

  @ApiProperty({ default: 1 })
  @Column({ type: 'int', default: 1 })
  level: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  ownedCells: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  ownedAreaM2: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  cellsGained: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  cellsStolen: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  cellsLost: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  areaGainedM2: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  areaStolenM2: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  areaLostM2: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'double precision', default: 0 })
  longestRunM: number;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'double precision', nullable: true })
  bestPaceSPerKm: number | null;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  currentStreakDays: number;

  @ApiProperty({ default: 0 })
  @Column({ type: 'int', default: 0 })
  longestStreakDays: number;

  @ApiProperty({ type: String, format: 'date-time' })
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

/**
 * The map itself: one row per owned H3 cell.
 * A cell only exists once somebody has run through it.
 */
@Entity('territory_cells')
@Index(['centroidLat', 'centroidLng'])
@Index(['ownerId'])
export class TerritoryCell {
  @ApiProperty({ example: '8a2a1072b59ffff', maxLength: 20 })
  @PrimaryColumn({ type: 'varchar', length: 20 })
  h3Index: string;

  @ApiProperty({ example: 10, description: 'H3 resolution of h3Index' })
  @Column({ type: 'smallint' })
  resolution: number;

  @ApiProperty({ format: 'uuid' })
  @Column({ type: 'uuid' })
  ownerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ownerId' })
  owner?: User;

  @ApiProperty({ example: 15047.5, description: 'Cell area in m²' })
  @Column({ type: 'double precision', default: 0 })
  areaM2: number;

  @ApiProperty({ example: 41.0082 })
  @Column({ type: 'double precision', default: 0 })
  centroidLat: number;

  @ApiProperty({ example: 28.9784 })
  @Column({ type: 'double precision', default: 0 })
  centroidLng: number;

  @ApiPropertyOptional({ nullable: true, example: 'İstanbul' })
  @Index()
  @Column({ type: 'varchar', length: 120, nullable: true })
  city: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'TR', maxLength: 2 })
  @Column({ type: 'varchar', length: 2, nullable: true })
  country: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  capturedAt: Date;

  @ApiPropertyOptional({ nullable: true, format: 'uuid' })
  @Column({ type: 'uuid', nullable: true })
  capturedByRunId: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  lastVisitedAt: Date;

  @ApiProperty({
    default: 1,
    description: 'How many runs have crossed this cell',
  })
  @Column({ type: 'int', default: 1 })
  visitCount: number;

  @ApiProperty({ default: 1, description: 'How many times ownership changed' })
  @Column({ type: 'int', default: 1 })
  captureCount: number;
}

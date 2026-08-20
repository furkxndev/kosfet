import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserStats } from './user-stats.entity';

@Entity('users')
export class User {
  @ApiProperty({ format: 'uuid' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Always stored lowercased by UsersService/AuthService. */
  @ApiProperty({ example: 'ahmet@kosfet.app', maxLength: 255 })
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @ApiProperty({ example: 'ahmet', maxLength: 32 })
  @Column({ type: 'varchar', length: 32, unique: true })
  username: string;

  @ApiProperty({ example: 'Ahmet Yılmaz', maxLength: 64 })
  @Column({ type: 'varchar', length: 64 })
  displayName: string;

  /** Never selected by default — request it explicitly with `addSelect`. */
  @Column({ type: 'varchar', length: 255, select: false })
  passwordHash: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 512 })
  @Column({ type: 'varchar', length: 512, nullable: true })
  avatarUrl: string | null;

  /** Hex colour used to paint this user's territory on the map. */
  @ApiProperty({ example: '#22D3A8', maxLength: 7 })
  @Column({ type: 'varchar', length: 7 })
  color: string;

  @ApiPropertyOptional({ nullable: true, example: 'İstanbul' })
  @Index()
  @Column({ type: 'varchar', length: 120, nullable: true })
  city: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'TR', maxLength: 2 })
  @Column({ type: 'varchar', length: 2, nullable: true })
  country: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: 280 })
  @Column({ type: 'varchar', length: 280, nullable: true })
  bio: string | null;

  @ApiProperty({ default: true })
  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ApiProperty({ default: false })
  @Column({ type: 'boolean', default: false })
  isBanned: boolean;

  /** 0–100, lowered by the anti-cheat engine. */
  @ApiProperty({ default: 100, minimum: 0, maximum: 100 })
  @Column({ type: 'int', default: 100 })
  trustScore: number;

  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  @Column({ type: 'timestamptz', nullable: true })
  lastRunAt: Date | null;

  @ApiProperty({ type: String, format: 'date-time' })
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @ApiPropertyOptional({ type: () => UserStats })
  @OneToOne(() => UserStats, (stats) => stats.user, { cascade: true })
  stats?: UserStats;
}

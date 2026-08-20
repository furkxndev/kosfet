import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

/** One row per issued refresh token. Only the sha256 hash is persisted. */
@Entity('refresh_tokens')
export class RefreshToken {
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

  /** sha256 hex digest of the raw token handed to the client. */
  @Index()
  @Column({ type: 'varchar', length: 255 })
  tokenHash: string;

  @ApiProperty({ type: String, format: 'date-time' })
  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  @Column({ type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @ApiPropertyOptional({ nullable: true })
  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}

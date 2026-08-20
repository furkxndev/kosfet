import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Denormalised per-user aggregates as exposed over the API.
 * `xpIntoLevel` / `xpToNextLevel` are computed from `totalXp` (never stored).
 */
export class UserStatsDto {
  @ApiProperty({ example: 42, description: 'Tamamlanan koşu sayısı' })
  totalRuns: number;

  @ApiProperty({ example: 184320.5, description: 'Toplam mesafe (m)' })
  totalDistanceM: number;

  @ApiProperty({ example: 61200, description: 'Toplam süre (s)' })
  totalDurationS: number;

  @ApiProperty({ example: 12480, description: 'Toplam XP' })
  totalXp: number;

  @ApiProperty({ example: 22, minimum: 1, description: 'Seviye' })
  level: number;

  @ApiProperty({ example: 1340, description: 'Sahip olunan hücre sayısı' })
  ownedCells: number;

  @ApiProperty({ example: 20162980, description: 'Sahip olunan alan (m²)' })
  ownedAreaM2: number;

  @ApiProperty({ example: 980, description: 'Boş araziden kazanılan hücreler' })
  cellsGained: number;

  @ApiProperty({ example: 360, description: 'Rakiplerden çalınan hücreler' })
  cellsStolen: number;

  @ApiProperty({ example: 74, description: 'Rakiplere kaptırılan hücreler' })
  cellsLost: number;

  @ApiProperty({ example: 14746060, description: 'Kazanılan alan (m²)' })
  areaGainedM2: number;

  @ApiProperty({ example: 5416920, description: 'Çalınan alan (m²)' })
  areaStolenM2: number;

  @ApiProperty({ example: 1113478, description: 'Kaybedilen alan (m²)' })
  areaLostM2: number;

  @ApiProperty({ example: 21400.2, description: 'En uzun koşu (m)' })
  longestRunM: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 312.4,
    description: 'En iyi tempo (sn/km), hiç koşu yoksa null',
  })
  bestPaceSPerKm: number | null;

  @ApiProperty({ example: 5, description: 'Güncel seri (gün)' })
  currentStreakDays: number;

  @ApiProperty({ example: 19, description: 'En uzun seri (gün)' })
  longestStreakDays: number;

  @ApiProperty({
    example: 230,
    description: 'Mevcut seviyenin içindeki XP (hesaplanır)',
  })
  xpIntoLevel: number;

  @ApiProperty({
    example: 820,
    description: 'Sonraki seviyeye kalan XP (hesaplanır)',
  })
  xpToNextLevel: number;
}

/** Public profile envelope. `email` is only present on `/users/me` and `/auth/me`. */
export class UserProfileDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiPropertyOptional({
    example: 'ahmet@kosfet.app',
    description: 'Sadece kendi profilinde döner',
  })
  email?: string;

  @ApiProperty({ example: 'ahmet' })
  username: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  displayName: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  avatarUrl: string | null;

  @ApiProperty({ example: '#22D3A8', description: 'Bölge rengi (hex)' })
  color: string;

  @ApiProperty({ type: String, nullable: true, example: 'İstanbul' })
  city: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'TR' })
  country: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Hedef: tüm Kadıköy.' })
  bio: string | null;

  @ApiProperty({ example: 100, minimum: 0, maximum: 100 })
  trustScore: number;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: () => UserStatsDto })
  stats: UserStatsDto;
}

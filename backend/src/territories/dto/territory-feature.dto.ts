import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * One owned hexagon as sent to the map.
 * The boundary is NOT transmitted — the client derives it locally with
 * `cellToBoundary(h3Index)` from `h3-js`, which keeps the payload tiny.
 */
export class TerritoryFeatureDto {
  @ApiProperty({ example: '8a2a1072b59ffff' })
  h3Index: string;

  @ApiProperty({ format: 'uuid' })
  ownerId: string;

  @ApiProperty({ example: 'ahmet' })
  ownerUsername: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  ownerDisplayName: string;

  @ApiProperty({ example: '#22D3A8' })
  ownerColor: string;

  @ApiProperty({ example: 15047.5, description: 'Hücre alanı (m²)' })
  areaM2: number;

  @ApiProperty({ example: 41.0082 })
  centroidLat: number;

  @ApiProperty({ example: 28.9784 })
  centroidLng: number;

  @ApiProperty({ type: String, format: 'date-time' })
  capturedAt: string;

  @ApiProperty({ example: 3, description: 'Kaç kez el değiştirdi' })
  captureCount: number;

  @ApiProperty({ description: 'Bölge isteği yapan kullanıcıya mı ait' })
  isMine: boolean;

  @ApiProperty({ description: 'Bölge sahibi, isteği yapanın arkadaşı mı' })
  isFriend: boolean;
}

/** Response of `GET /territories`. */
export class TerritoryFeatureCollectionDto {
  @ApiProperty({ example: 10, description: 'Hücrelerin H3 çözünürlüğü' })
  resolution: number;

  @ApiProperty({ type: () => [TerritoryFeatureDto] })
  cells: TerritoryFeatureDto[];

  @ApiProperty({
    example: 8421,
    description:
      'Sınırlayıcı kutudaki toplam hücre sayısı (limit uygulanmadan)',
  })
  total: number;

  @ApiProperty({
    description:
      'Sonuç `limit` nedeniyle kırpıldıysa true — kullanıcıya yakınlaşmasını söyle',
  })
  truncated: boolean;
}

/** Response of `GET /territories/me/summary` and `/territories/users/:userId/summary`. */
export class TerritorySummaryDto {
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty({ example: 'ahmet' })
  username: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  displayName: string;

  @ApiProperty({ example: '#22D3A8' })
  color: string;

  @ApiProperty({ nullable: true, type: String, example: 'İstanbul' })
  city: string | null;

  @ApiProperty({ example: 412, description: 'Şu an sahip olunan hücre sayısı' })
  ownedCells: number;

  @ApiProperty({
    example: 6199564,
    description: 'Şu an sahip olunan alan (m²)',
  })
  ownedAreaM2: number;

  @ApiProperty({ example: 380 })
  cellsGained: number;

  @ApiProperty({ example: 96 })
  cellsStolen: number;

  @ApiProperty({ example: 64 })
  cellsLost: number;

  @ApiProperty({ example: 5717860 })
  areaGainedM2: number;

  @ApiProperty({ example: 1444512 })
  areaStolenM2: number;

  @ApiProperty({ example: 963008 })
  areaLostM2: number;

  @ApiProperty({ nullable: true, type: Number, example: 17 })
  globalRank: number | null;

  @ApiProperty({ nullable: true, type: Number, example: 4 })
  cityRank: number | null;

  @ApiPropertyOptional({
    nullable: true,
    type: () => TerritoryBoundsDto,
    description:
      'Sahip olunan tüm hücreleri kapsayan sınır kutusu; hücre yoksa null.',
  })
  bbox: TerritoryBoundsDto | null;
}

/** Bounding box covering every cell a player owns. */
export class TerritoryBoundsDto {
  @ApiProperty({ example: 40.9812 })
  minLat: number;

  @ApiProperty({ example: 28.9421 })
  minLng: number;

  @ApiProperty({ example: 41.0473 })
  maxLat: number;

  @ApiProperty({ example: 29.0188 })
  maxLng: number;
}

/** One ownership transfer in the activity feed. */
export class TerritoryCaptureDto {
  @ApiProperty({ example: '58120', description: 'bigserial, string olarak' })
  id: string;

  @ApiProperty({ example: '8a2a1072b59ffff' })
  h3Index: string;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  runId: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    format: 'uuid',
    description: 'Önceki sahip — hücre sahipsizse null',
  })
  fromUserId: string | null;

  @ApiProperty({ nullable: true, type: String, example: 'mehmet' })
  fromUsername: string | null;

  @ApiProperty({ format: 'uuid' })
  toUserId: string;

  @ApiProperty({ example: 'ahmet' })
  toUsername: string;

  @ApiProperty({ example: '#22D3A8' })
  toColor: string;

  @ApiProperty({ example: 15047.5 })
  areaM2: number;

  @ApiProperty({ type: String, format: 'date-time' })
  capturedAt: string;
}

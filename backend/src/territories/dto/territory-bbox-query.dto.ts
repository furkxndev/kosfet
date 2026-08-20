import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

export const DEFAULT_TERRITORY_LIMIT = 1500;
export const MAX_TERRITORY_LIMIT = 5000;
export const DEFAULT_RECENT_CAPTURES_LIMIT = 20;
export const MAX_RECENT_CAPTURES_LIMIT = 100;

/**
 * Viewport query used by the map screen.
 * The client sends the visible region; the server answers with the cells whose
 * centroid falls inside it (a plain SQL range scan on the centroid indexes).
 */
export class TerritoryBboxQueryDto {
  @ApiProperty({
    example: 40.98,
    minimum: -90,
    maximum: 90,
    description: 'Görünür alanın güney sınırı',
  })
  @Type(() => Number)
  @IsLatitude()
  minLat: number;

  @ApiProperty({
    example: 28.92,
    minimum: -180,
    maximum: 180,
    description: 'Görünür alanın batı sınırı',
  })
  @Type(() => Number)
  @IsLongitude()
  minLng: number;

  @ApiProperty({
    example: 41.06,
    minimum: -90,
    maximum: 90,
    description: 'Görünür alanın kuzey sınırı',
  })
  @Type(() => Number)
  @IsLatitude()
  maxLat: number;

  @ApiProperty({
    example: 29.06,
    minimum: -180,
    maximum: 180,
    description: 'Görünür alanın doğu sınırı',
  })
  @Type(() => Number)
  @IsLongitude()
  maxLng: number;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Sadece bu kullanıcıya ait bölgeleri döndür',
  })
  @IsOptional()
  @IsUUID('4')
  ownerId?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_TERRITORY_LIMIT,
    default: DEFAULT_TERRITORY_LIMIT,
    description: 'En fazla kaç hücre döndürüleceği',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TERRITORY_LIMIT)
  limit: number = DEFAULT_TERRITORY_LIMIT;
}

/** `GET /territories/captures/recent?limit=` */
export class RecentCapturesQueryDto {
  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_RECENT_CAPTURES_LIMIT,
    default: DEFAULT_RECENT_CAPTURES_LIMIT,
    description: 'Akışta gösterilecek olay sayısı',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_RECENT_CAPTURES_LIMIT)
  limit: number = DEFAULT_RECENT_CAPTURES_LIMIT;
}

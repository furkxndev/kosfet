import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { TrackPointInput } from '../../common/types/track-point.type';

/**
 * A single GPS sample uploaded by the mobile client.
 * `seq` is assigned by the client and must be unique inside one run —
 * the `(runId, seq)` unique index makes retried uploads idempotent.
 */
export class TrackPointDto {
  @ApiProperty({
    minimum: 0,
    example: 42,
    description: 'Koşu içindeki sıra numarası (0 tabanlı, artan)',
  })
  @Type(() => Number)
  @IsInt({ message: 'seq tam sayı olmalıdır.' })
  @Min(0, { message: 'seq 0 veya daha büyük olmalıdır.' })
  seq: number;

  @ApiProperty({ minimum: -90, maximum: 90, example: 41.0082 })
  @Type(() => Number)
  @IsNumber({}, { message: 'Enlem (lat) sayısal bir değer olmalıdır.' })
  @Min(-90, { message: 'Enlem -90 ile 90 arasında olmalıdır.' })
  @Max(90, { message: 'Enlem -90 ile 90 arasında olmalıdır.' })
  lat: number;

  @ApiProperty({ minimum: -180, maximum: 180, example: 28.9784 })
  @Type(() => Number)
  @IsNumber({}, { message: 'Boylam (lng) sayısal bir değer olmalıdır.' })
  @Min(-180, { message: 'Boylam -180 ile 180 arasında olmalıdır.' })
  @Max(180, { message: 'Boylam -180 ile 180 arasında olmalıdır.' })
  lng: number;

  @ApiPropertyOptional({ example: 38.4, description: 'Metre cinsinden rakım' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Rakım (altitude) sayısal bir değer olmalıdır.' })
  @Min(-500, { message: 'Rakım -500 ile 9000 metre arasında olmalıdır.' })
  @Max(9000, { message: 'Rakım -500 ile 9000 metre arasında olmalıdır.' })
  altitude?: number;

  @ApiPropertyOptional({
    example: 8.5,
    minimum: 0,
    description: 'Yatay konum hassasiyeti (metre)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Hassasiyet (accuracyM) sayısal olmalıdır.' })
  @Min(0, { message: 'Hassasiyet negatif olamaz.' })
  accuracyM?: number;

  @ApiPropertyOptional({
    example: 3.2,
    minimum: 0,
    description: 'Cihazın bildirdiği anlık hız (m/s)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Hız (speedMps) sayısal olmalıdır.' })
  @Min(0, { message: 'Hız negatif olamaz.' })
  speedMps?: number;

  @ApiPropertyOptional({ example: 187.5, minimum: 0, maximum: 360 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Yön (headingDeg) sayısal olmalıdır.' })
  @Min(0, { message: 'Yön 0 ile 360 derece arasında olmalıdır.' })
  @Max(360, { message: 'Yön 0 ile 360 derece arasında olmalıdır.' })
  headingDeg?: number;

  @ApiProperty({
    example: '2026-08-19T07:31:22.000Z',
    description: 'Örneğin alındığı an (ISO-8601)',
  })
  @IsDateString(
    {},
    { message: 'recordedAt geçerli bir ISO-8601 tarihi olmalıdır.' },
  )
  recordedAt: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Cihaz sahte konum kullanıyorsa true',
  })
  @IsOptional()
  @IsBoolean({ message: 'isMocked true veya false olmalıdır.' })
  isMocked?: boolean;
}

/** Optional client/device fingerprint used by the anti-cheat engine. */
export class DeviceMetaDto {
  @ApiPropertyOptional({
    default: false,
    description: 'Uygulama emülatörde çalışıyorsa true',
  })
  @IsOptional()
  @IsBoolean({ message: 'isEmulator true veya false olmalıdır.' })
  isEmulator?: boolean;

  @ApiPropertyOptional({ example: 'ios', maxLength: 32 })
  @IsOptional()
  @IsString({ message: 'platform metin olmalıdır.' })
  @MaxLength(32, { message: 'platform en fazla 32 karakter olabilir.' })
  platform?: string;

  @ApiPropertyOptional({ example: '18.2', maxLength: 32 })
  @IsOptional()
  @IsString({ message: 'osVersion metin olmalıdır.' })
  @MaxLength(32, { message: 'osVersion en fazla 32 karakter olabilir.' })
  osVersion?: string;

  @ApiPropertyOptional({ example: '1.0.0', maxLength: 32 })
  @IsOptional()
  @IsString({ message: 'appVersion metin olmalıdır.' })
  @MaxLength(32, { message: 'appVersion en fazla 32 karakter olabilir.' })
  appVersion?: string;
}

/** Maps a validated transport DTO onto the internal pipeline representation. */
export function toTrackPointInput(dto: TrackPointDto): TrackPointInput {
  return {
    seq: dto.seq,
    lat: dto.lat,
    lng: dto.lng,
    altitude: dto.altitude ?? null,
    accuracyM: dto.accuracyM ?? null,
    speedMps: dto.speedMps ?? null,
    headingDeg: dto.headingDeg ?? null,
    recordedAt: new Date(dto.recordedAt),
    isMocked: dto.isMocked ?? false,
  };
}

/** Convenience wrapper around {@link toTrackPointInput} for whole batches. */
export function toTrackPointInputs(
  dtos: readonly TrackPointDto[] | undefined,
): TrackPointInput[] {
  if (!dtos || dtos.length === 0) {
    return [];
  }
  return dtos.map((dto) => toTrackPointInput(dto));
}

import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ActivityType } from '../entities/run.entity';
import { DeviceMetaDto } from './track-point.dto';

/** Body of `POST /runs/start`. Everything is optional — the client may not have a fix yet. */
export class StartRunDto {
  @ApiPropertyOptional({
    enum: ActivityType,
    enumName: 'ActivityType',
    default: ActivityType.RUN,
  })
  @IsOptional()
  @IsEnum(ActivityType, {
    message: 'activityType RUN veya WALK olmalıdır.',
  })
  activityType?: ActivityType;

  @ApiPropertyOptional({
    example: '2026-08-19T07:30:00.000Z',
    description:
      'Koşunun başladığı an (ISO-8601). Boşsa sunucu saati kullanılır.',
  })
  @IsOptional()
  @IsDateString(
    {},
    { message: 'startedAt geçerli bir ISO-8601 tarihi olmalıdır.' },
  )
  startedAt?: string;

  @ApiPropertyOptional({ minimum: -90, maximum: 90, example: 41.0082 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Enlem (lat) sayısal bir değer olmalıdır.' })
  @Min(-90, { message: 'Enlem -90 ile 90 arasında olmalıdır.' })
  @Max(90, { message: 'Enlem -90 ile 90 arasında olmalıdır.' })
  lat?: number;

  @ApiPropertyOptional({ minimum: -180, maximum: 180, example: 28.9784 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Boylam (lng) sayısal bir değer olmalıdır.' })
  @Min(-180, { message: 'Boylam -180 ile 180 arasında olmalıdır.' })
  @Max(180, { message: 'Boylam -180 ile 180 arasında olmalıdır.' })
  lng?: number;

  @ApiPropertyOptional({ example: 'İstanbul', maxLength: 120 })
  @IsOptional()
  @IsString({ message: 'Şehir metin olmalıdır.' })
  @MaxLength(120, { message: 'Şehir en fazla 120 karakter olabilir.' })
  city?: string;

  @ApiPropertyOptional({ example: 'TR', minLength: 2, maxLength: 2 })
  @IsOptional()
  @IsString({ message: 'Ülke kodu metin olmalıdır.' })
  @Length(2, 2, { message: 'Ülke kodu 2 harfli olmalıdır (örn. TR).' })
  country?: string;

  @ApiPropertyOptional({ type: () => DeviceMetaDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceMetaDto)
  deviceMeta?: DeviceMetaDto;
}

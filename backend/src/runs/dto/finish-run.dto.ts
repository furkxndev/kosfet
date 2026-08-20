import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { DeviceMetaDto, TrackPointDto } from './track-point.dto';

/**
 * Body of `POST /runs/:id/finish`.
 * `points` carries whatever the client still had buffered when the user
 * pressed "Bitir" — already uploaded sequence numbers are ignored.
 */
export class FinishRunDto {
  @ApiPropertyOptional({
    type: () => [TrackPointDto],
    maxItems: 1000,
    description: 'İstemcide kalan son konum noktaları',
  })
  @IsOptional()
  @IsArray({ message: 'points bir dizi olmalıdır.' })
  @ArrayMaxSize(1000, {
    message: 'Bitiriş isteğinde en fazla 1000 konum noktası gönderilebilir.',
  })
  @ValidateNested({ each: true })
  @Type(() => TrackPointDto)
  points?: TrackPointDto[];

  @ApiPropertyOptional({ example: '2026-08-19T08:12:44.000Z' })
  @IsOptional()
  @IsDateString(
    {},
    { message: 'finishedAt geçerli bir ISO-8601 tarihi olmalıdır.' },
  )
  finishedAt?: string;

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

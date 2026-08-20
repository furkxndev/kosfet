import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { DeviceMetaDto, TrackPointDto } from './track-point.dto';

/** Body of `POST /runs/:id/track` — one incremental batch of GPS samples. */
export class AppendTrackDto {
  @ApiProperty({
    type: () => [TrackPointDto],
    minItems: 1,
    maxItems: 500,
    description: 'Sıra numarasına göre artan GPS örnekleri',
  })
  @IsArray({ message: 'points bir dizi olmalıdır.' })
  @ArrayMinSize(1, { message: 'En az 1 konum noktası gönderilmelidir.' })
  @ArrayMaxSize(500, {
    message: 'Tek seferde en fazla 500 konum noktası gönderilebilir.',
  })
  @ValidateNested({ each: true })
  @Type(() => TrackPointDto)
  points: TrackPointDto[];

  @ApiPropertyOptional({ type: () => DeviceMetaDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceMetaDto)
  deviceMeta?: DeviceMetaDto;
}

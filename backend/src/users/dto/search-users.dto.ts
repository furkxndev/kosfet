import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export const DEFAULT_USER_SEARCH_LIMIT = 20;
export const MAX_USER_SEARCH_LIMIT = 50;

/** `GET /users/search?q=&limit=` query object. */
export class SearchUsersDto {
  @ApiProperty({
    example: 'ahmet',
    minLength: 1,
    maxLength: 64,
    description: 'Kullanıcı adı veya görünen ad içinde aranacak metin',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: 'Arama metni gereklidir.' })
  @Length(1, 64, {
    message: 'Arama metni 1 ile 64 karakter arasında olmalıdır.',
  })
  q: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_USER_SEARCH_LIMIT,
    default: DEFAULT_USER_SEARCH_LIMIT,
    example: 20,
    description: 'Dönecek en fazla kullanıcı sayısı',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Limit tam sayı olmalıdır.' })
  @Min(1, { message: 'Limit en az 1 olmalıdır.' })
  @Max(MAX_USER_SEARCH_LIMIT, { message: 'Limit en fazla 50 olabilir.' })
  limit: number = DEFAULT_USER_SEARCH_LIMIT;
}

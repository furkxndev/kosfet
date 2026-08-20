import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';

/** Normalises a value to a trimmed lowercase string, leaving non-strings alone. */
const toLowerTrimmed = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const toTrimmed = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @ApiProperty({
    example: 'ahmet@kosfet.app',
    maxLength: 255,
    description: 'E-posta adresi (küçük harfe çevrilerek saklanır)',
  })
  @Transform(toLowerTrimmed)
  @IsEmail({}, { message: 'Geçerli bir e-posta adresi giriniz' })
  @Length(5, 255, { message: 'E-posta 5 ile 255 karakter arasında olmalıdır' })
  email: string;

  @ApiProperty({
    example: 'ahmet',
    minLength: 3,
    maxLength: 32,
    description: 'Küçük harf, rakam, alt çizgi ve nokta içerebilir',
  })
  @Transform(toLowerTrimmed)
  @IsString({ message: 'Kullanıcı adı metin olmalıdır' })
  @Length(3, 32, {
    message: 'Kullanıcı adı 3 ile 32 karakter arasında olmalıdır',
  })
  @Matches(/^[a-z0-9_.]+$/, {
    message:
      'Kullanıcı adı yalnızca küçük harf, rakam, alt çizgi ve nokta içerebilir',
  })
  username: string;

  @ApiProperty({
    example: 'Ahmet Yılmaz',
    minLength: 2,
    maxLength: 64,
  })
  @Transform(toTrimmed)
  @IsString({ message: 'Görünen ad metin olmalıdır' })
  @Length(2, 64, { message: 'Görünen ad 2 ile 64 karakter arasında olmalıdır' })
  displayName: string;

  @ApiProperty({
    example: 'kosfet2024',
    minLength: 8,
    maxLength: 72,
    description: 'En az bir harf ve bir rakam içermelidir',
  })
  @IsString({ message: 'Şifre metin olmalıdır' })
  @Length(8, 72, { message: 'Şifre 8 ile 72 karakter arasında olmalıdır' })
  @Matches(/^(?=.*[A-Za-zÇĞİÖŞÜçğıöşü])(?=.*\d).+$/, {
    message: 'Şifre en az bir harf ve bir rakam içermelidir',
  })
  password: string;

  @ApiPropertyOptional({ example: 'İstanbul', maxLength: 120 })
  @IsOptional()
  @Transform(toTrimmed)
  @IsString({ message: 'Şehir metin olmalıdır' })
  @Length(2, 120, { message: 'Şehir 2 ile 120 karakter arasında olmalıdır' })
  city?: string;

  @ApiPropertyOptional({
    example: 'TR',
    minLength: 2,
    maxLength: 2,
    description: 'ISO 3166-1 alpha-2 ülke kodu',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: 'Ülke kodu metin olmalıdır' })
  @Length(2, 2, { message: 'Ülke kodu 2 karakter olmalıdır' })
  @Matches(/^[A-Z]{2}$/, {
    message: 'Ülke kodu iki büyük harften oluşmalıdır',
  })
  country?: string;
}

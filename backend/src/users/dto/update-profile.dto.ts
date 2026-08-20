import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Length, Matches } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** Partial profile update — every field is optional, `null` clears the value. */
export class UpdateProfileDto {
  @ApiPropertyOptional({
    example: 'Ahmet Yılmaz',
    minLength: 2,
    maxLength: 64,
    description: 'Görünen ad',
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Görünen ad metin olmalıdır.' })
  @Length(2, 64, {
    message: 'Görünen ad 2 ile 64 karakter arasında olmalıdır.',
  })
  displayName?: string;

  @ApiPropertyOptional({
    example: 'Kadıköy sokaklarının fatihi.',
    maxLength: 280,
    nullable: true,
    description: 'Kısa biyografi',
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Biyografi metin olmalıdır.' })
  @Length(0, 280, { message: 'Biyografi en fazla 280 karakter olabilir.' })
  bio?: string | null;

  @ApiPropertyOptional({
    example: 'İstanbul',
    maxLength: 120,
    nullable: true,
    description: 'Şehir',
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Şehir metin olmalıdır.' })
  @Length(0, 120, { message: 'Şehir en fazla 120 karakter olabilir.' })
  city?: string | null;

  @ApiPropertyOptional({
    example: 'TR',
    minLength: 2,
    maxLength: 2,
    nullable: true,
    description: 'ISO 3166-1 alpha-2 ülke kodu',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString({ message: 'Ülke kodu metin olmalıdır.' })
  @Length(2, 2, { message: 'Ülke kodu 2 harfli olmalıdır (örn. TR).' })
  country?: string | null;

  @ApiPropertyOptional({
    example: 'https://cdn.kosfet.app/avatars/ahmet.png',
    maxLength: 512,
    nullable: true,
    description: 'Profil fotoğrafı adresi',
  })
  @IsOptional()
  @Transform(trim)
  @IsUrl(
    { require_protocol: true },
    { message: 'Geçerli bir profil fotoğrafı adresi giriniz.' },
  )
  @Length(0, 512, {
    message: 'Profil fotoğrafı adresi en fazla 512 karakter olabilir.',
  })
  avatarUrl?: string | null;

  @ApiPropertyOptional({
    example: '#22D3A8',
    description: 'Bölge rengi (hex, #RRGGBB)',
  })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Renk metin olmalıdır.' })
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'Renk #RRGGBB biçiminde bir hex değeri olmalıdır.',
  })
  color?: string;
}

import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

export class LoginDto {
  @ApiProperty({
    example: 'ahmet@kosfet.app',
    description: 'E-posta adresi veya kullanıcı adı',
    minLength: 3,
    maxLength: 255,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: 'E-posta veya kullanıcı adı metin olmalıdır' })
  @Length(3, 255, {
    message: 'E-posta veya kullanıcı adı 3 ile 255 karakter arasında olmalıdır',
  })
  emailOrUsername: string;

  @ApiProperty({ example: 'kosfet2024', minLength: 1 })
  @IsString({ message: 'Şifre metin olmalıdır' })
  @Length(1, 72, { message: 'Şifre 1 ile 72 karakter arasında olmalıdır' })
  password: string;
}

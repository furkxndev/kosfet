import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

/**
 * `DELETE /users/me` body. The current password is required so that a stolen
 * access token cannot wipe an account, and so that an accidental tap can never
 * reach the irreversible path.
 */
export class DeleteAccountDto {
  @ApiProperty({
    example: 'kosfet2024',
    minLength: 1,
    maxLength: 72,
    description: 'Hesabı silmek için mevcut şifre',
  })
  @IsString({ message: 'Şifre metin olmalıdır' })
  @Length(1, 72, { message: 'Şifre 1 ile 72 karakter arasında olmalıdır' })
  password: string;
}

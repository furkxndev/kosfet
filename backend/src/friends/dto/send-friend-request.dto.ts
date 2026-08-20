import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, Length } from 'class-validator';

/**
 * Target of a friend request. Exactly one of `userId` / `username` must be
 * supplied — the "exactly one" rule is enforced in `FriendsService.sendRequest`
 * because class-validator cannot express it without a custom validator.
 */
export class SendFriendRequestDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Davet edilecek kullanıcının kimliği.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'userId geçerli bir UUID olmalı.' })
  userId?: string;

  @ApiPropertyOptional({
    minLength: 3,
    maxLength: 32,
    example: 'ahmet',
    description: 'Davet edilecek kullanıcının kullanıcı adı.',
  })
  @IsOptional()
  @IsString({ message: 'username metin olmalı.' })
  @Length(3, 32, { message: 'username 3 ile 32 karakter arasında olmalı.' })
  username?: string;
}

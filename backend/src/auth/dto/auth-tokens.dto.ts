import { ApiProperty } from '@nestjs/swagger';
import { UserProfileDto } from '../../users/dto/user-profile.dto';

/** Payload returned by register / login / refresh. */
export class AuthTokensDto {
  @ApiProperty({
    description: 'Kısa ömürlü erişim jetonu (Authorization: Bearer)',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  accessToken: string;

  @ApiProperty({
    description: 'Uzun ömürlü yenileme jetonu',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  refreshToken: string;

  @ApiProperty({
    description: 'Erişim jetonunun saniye cinsinden ömrü',
    example: 900,
  })
  expiresIn: number;

  @ApiProperty({ type: () => UserProfileDto })
  user: UserProfileDto;
}

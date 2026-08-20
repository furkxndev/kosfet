import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { FriendshipStatus } from '../entities/friendship.entity';

/** Direction of a friend request relative to the authenticated user. */
export type FriendRequestDirection = 'incoming' | 'outgoing';

export const FRIEND_REQUEST_DIRECTIONS: readonly FriendRequestDirection[] = [
  'incoming',
  'outgoing',
];

/** The other party of a friend request (never the authenticated user). */
export class FriendRequestUserDto {
  @ApiProperty({ format: 'uuid' })
  userId: string;

  @ApiProperty({ example: 'ahmet' })
  username: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  displayName: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  avatarUrl: string | null;

  @ApiProperty({ example: '#22D3A8' })
  color: string;

  @ApiProperty({ example: 7 })
  level: number;
}

export class FriendRequestDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: FriendshipStatus, enumName: 'FriendshipStatus' })
  status: FriendshipStatus;

  @ApiProperty({
    enum: [...FRIEND_REQUEST_DIRECTIONS],
    example: 'incoming',
    description:
      '`incoming` — the other user invited you. `outgoing` — you invited them.',
  })
  direction: FriendRequestDirection;

  @ApiProperty({ type: () => FriendRequestUserDto })
  user: FriendRequestUserDto;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  respondedAt: string | null;
}

/** `GET /friends/requests?direction=` query object. */
export class ListFriendRequestsQueryDto {
  @ApiPropertyOptional({
    enum: [...FRIEND_REQUEST_DIRECTIONS],
    default: 'incoming',
    description: 'Hangi yöndeki bekleyen istekler listelensin.',
  })
  @IsOptional()
  @IsIn(FRIEND_REQUEST_DIRECTIONS, {
    message: 'direction yalnızca "incoming" veya "outgoing" olabilir.',
  })
  direction: FriendRequestDirection = 'incoming';
}

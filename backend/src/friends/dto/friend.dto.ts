import { ApiProperty } from '@nestjs/swagger';

/**
 * A confirmed (ACCEPTED) friend, flattened with the denormalised
 * `user_stats` aggregates the friends list renders.
 */
export class FriendDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Id of the underlying friendship row.',
  })
  friendshipId: string;

  @ApiProperty({ format: 'uuid', description: "The friend's user id." })
  userId: string;

  @ApiProperty({ example: 'ahmet' })
  username: string;

  @ApiProperty({ example: 'Ahmet Yılmaz' })
  displayName: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  avatarUrl: string | null;

  @ApiProperty({ example: '#22D3A8', description: 'Territory colour (hex).' })
  color: string;

  @ApiProperty({ type: String, nullable: true, example: 'İstanbul' })
  city: string | null;

  @ApiProperty({ example: 7 })
  level: number;

  @ApiProperty({ example: 128, description: 'Currently owned H3 cells.' })
  ownedCells: number;

  @ApiProperty({ example: 1925816.4, description: 'Owned area in m².' })
  ownedAreaM2: number;

  @ApiProperty({ example: 14320 })
  totalXp: number;

  @ApiProperty({ example: 184300.5, description: 'Lifetime distance in m.' })
  totalDistanceM: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When the friendship was accepted (ISO-8601).',
  })
  friendsSince: string;
}

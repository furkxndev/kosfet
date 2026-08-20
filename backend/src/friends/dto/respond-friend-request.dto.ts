import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

/** Actions the recipient (or, for `block`, either party) can take. */
export type FriendRequestAction = 'accept' | 'decline' | 'block';

export const FRIEND_REQUEST_ACTIONS: readonly FriendRequestAction[] = [
  'accept',
  'decline',
  'block',
];

export class RespondFriendRequestDto {
  @ApiProperty({
    enum: [...FRIEND_REQUEST_ACTIONS],
    example: 'accept',
    description:
      '`accept` / `decline` yalnızca isteğin alıcısı tarafından, `block` iki taraftan biri tarafından kullanılabilir.',
  })
  @IsIn(FRIEND_REQUEST_ACTIONS, {
    message: 'action yalnızca "accept", "decline" veya "block" olabilir.',
  })
  action: FriendRequestAction;
}

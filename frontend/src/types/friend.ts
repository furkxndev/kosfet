export type FriendshipStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'BLOCKED';

/** Row of GET /friends (accepted friendships). */
export interface Friend {
  /** Friendship row id. */
  friendshipId: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  color: string;
  city?: string | null;
  level: number;
  totalXp: number;
  ownedCells: number;
  ownedAreaM2: number;
  lastRunAt?: string | null;
  friendsSince: string;
}

/** Row of GET /friends/requests. */
export interface FriendRequest {
  id: string;
  status: FriendshipStatus;
  direction: 'incoming' | 'outgoing';
  createdAt: string;
  respondedAt?: string | null;
  /** The other party of the request. */
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  color: string;
}

/** Body of POST /friends/requests. */
export interface SendFriendRequestPayload {
  /** Either the target user id or username must be provided. */
  userId?: string;
  username?: string;
}

/** Body of PATCH /friends/requests/:id. */
export type FriendRequestAction = 'accept' | 'decline' | 'block';

export interface RespondFriendRequestPayload {
  action: FriendRequestAction;
}

import { api } from '@/src/services/api/client';
import type { SuccessResponse } from '@/src/types/api';
import type {
  Friend,
  FriendRequest,
  FriendRequestAction,
  SendFriendRequestPayload,
} from '@/src/types/friend';

/** Direction filter of GET /friends/requests. */
export type FriendRequestDirection = 'incoming' | 'outgoing';

/** Body of PATCH /friends/requests/:id (backend `RespondFriendRequestDto`). */
export type { FriendRequestAction };

/** GET /friends */
export function listFriends(): Promise<Friend[]> {
  return api.get<Friend[]>('/friends').then((r) => r.data);
}

/** GET /friends/requests?direction= */
export function listRequests(direction: FriendRequestDirection): Promise<FriendRequest[]> {
  return api
    .get<FriendRequest[]>('/friends/requests', { params: { direction } })
    .then((r) => r.data);
}

/** POST /friends/requests */
export function sendFriendRequest(input: SendFriendRequestPayload): Promise<FriendRequest> {
  return api.post<FriendRequest>('/friends/requests', input).then((r) => r.data);
}

/** PATCH /friends/requests/:id */
export function respondToRequest(id: string, action: FriendRequestAction): Promise<FriendRequest> {
  return api
    .patch<FriendRequest>(`/friends/requests/${encodeURIComponent(id)}`, { action })
    .then((r) => r.data);
}

/** DELETE /friends/:userId */
export function removeFriend(userId: string): Promise<SuccessResponse> {
  return api
    .delete<SuccessResponse>(`/friends/${encodeURIComponent(userId)}`)
    .then((r) => r.data);
}

export const friendsApi = {
  listFriends,
  listRequests,
  sendFriendRequest,
  respondToRequest,
  removeFriend,
};

export default friendsApi;

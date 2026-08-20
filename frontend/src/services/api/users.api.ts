import { api } from '@/src/services/api/client';
import type { UpdateProfilePayload, UserProfile } from '@/src/types/user';

/** Alias kept for the name used in CONTRACTS §"Frontend API layer". */
export type UpdateProfileInput = UpdateProfilePayload;

/** GET /users/me */
export function getMe(): Promise<UserProfile> {
  return api.get<UserProfile>('/users/me').then((r) => r.data);
}

/** PATCH /users/me */
export function updateMe(dto: Partial<UpdateProfileInput>): Promise<UserProfile> {
  return api.patch<UserProfile>('/users/me', dto).then((r) => r.data);
}

/**
 * DELETE /users/me
 *
 * Irreversible: takes the account, its runs, its territory and its friendships
 * with it. The current password travels in the body because the server
 * re-verifies it — an access token alone is not enough to erase an account.
 */
export function deleteMe(password: string): Promise<void> {
  return api.delete<void>('/users/me', { data: { password } }).then(() => undefined);
}

/** GET /users/search?q=&limit= */
export function searchUsers(q: string, limit = 20): Promise<UserProfile[]> {
  return api
    .get<UserProfile[]>('/users/search', { params: { q, limit } })
    .then((r) => r.data);
}

/** GET /users/:id */
export function getUser(id: string): Promise<UserProfile> {
  return api.get<UserProfile>(`/users/${encodeURIComponent(id)}`).then((r) => r.data);
}

export const usersApi = { getMe, updateMe, deleteMe, searchUsers, getUser };

export default usersApi;

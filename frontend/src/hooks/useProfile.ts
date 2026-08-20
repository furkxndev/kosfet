import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';

import { qk } from '@/src/services/api/queryKeys';
import * as usersApi from '@/src/services/api/users.api';
import { useAuthStore } from '@/src/store/authStore';
import type { UpdateProfilePayload, UserProfile } from '@/src/types/user';

const PROFILE_STALE_TIME_MS = 60_000;

/** The authenticated user's profile; kept in sync with the auth store. */
export function useMe(): UseQueryResult<UserProfile, Error> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  return useQuery({
    queryKey: qk.me(),
    queryFn: () => usersApi.getMe(),
    enabled: isAuthenticated,
    staleTime: PROFILE_STALE_TIME_MS,
  });
}

/** Alias kept for screens that read "profile" rather than "me". */
export const useProfile = useMe;

/** Any other user's public profile. */
export function useUser(userId: string | null | undefined): UseQueryResult<UserProfile, Error> {
  return useQuery({
    queryKey: qk.user(userId ?? 'unknown'),
    queryFn: () => {
      if (!userId) throw new Error('Kullanıcı bulunamadı.');
      return usersApi.getUser(userId);
    },
    enabled: typeof userId === 'string' && userId.length > 0,
    staleTime: PROFILE_STALE_TIME_MS,
  });
}

/** Debounce-free user search; call with a already-debounced query string. */
export function useUserSearch(
  query: string,
  limit = 20,
): UseQueryResult<UserProfile[], Error> {
  const trimmed = query.trim();
  return useQuery({
    queryKey: qk.userSearch(trimmed),
    queryFn: () => usersApi.searchUsers(trimmed, limit),
    enabled: trimmed.length >= 2,
    staleTime: 15_000,
  });
}

/**
 * Deletes the account and tears the session down locally.
 *
 * `logout()` is deliberately not reused: it calls the revoke endpoint, and by
 * then the user row — and every refresh token hanging off it — is already
 * gone. Dropping the tokens straight into the store leaves the app anonymous
 * without a request that is guaranteed to fail. The whole query cache is
 * cleared too, so no stale profile survives into the next session.
 */
export function useDeleteAccount(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  const setTokens = useAuthStore((s) => s.setTokens);

  return useMutation({
    mutationFn: (password: string) => usersApi.deleteMe(password),
    onSuccess: async () => {
      await setTokens(null);
      queryClient.clear();
    },
  });
}

export function useUpdateProfile(): UseMutationResult<UserProfile, Error, UpdateProfilePayload> {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);

  return useMutation({
    mutationFn: (payload: UpdateProfilePayload) => usersApi.updateMe(payload),
    onSuccess: (user: UserProfile) => {
      queryClient.setQueryData<UserProfile>(qk.me(), user);
      queryClient.setQueryData<UserProfile>(qk.user(user.id), user);
      setUser(user);
      void queryClient.invalidateQueries({ queryKey: qk.me() });
    },
  });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { useCallback } from 'react';

import { qk } from '@/src/services/api/queryKeys';
import * as friendsApi from '@/src/services/api/friends.api';
import type {
  FriendRequestAction,
  FriendRequestDirection,
} from '@/src/services/api/friends.api';
import type { SuccessResponse } from '@/src/types/api';
import type { Friend, FriendRequest, SendFriendRequestPayload } from '@/src/types/friend';

const FRIENDS_STALE_TIME_MS = 60_000;

export type { FriendRequestAction, FriendRequestDirection };

/** Accepted friendships. */
export function useFriends(): UseQueryResult<Friend[], Error> {
  return useQuery({
    queryKey: qk.friends(),
    queryFn: () => friendsApi.listFriends(),
    staleTime: FRIENDS_STALE_TIME_MS,
  });
}

/** Pending friend requests in one direction. */
export function useFriendRequests(
  direction: FriendRequestDirection = 'incoming',
): UseQueryResult<FriendRequest[], Error> {
  return useQuery({
    queryKey: qk.friendRequests(direction),
    queryFn: () => friendsApi.listRequests(direction),
    staleTime: FRIENDS_STALE_TIME_MS,
  });
}

/** Invalidate every friendship-derived cache after a mutation. */
export function useInvalidateFriends(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: qk.friends() }),
      queryClient.invalidateQueries({ queryKey: qk.friendRequests('incoming') }),
      queryClient.invalidateQueries({ queryKey: qk.friendRequests('outgoing') }),
    ]);
  }, [queryClient]);
}

export function useSendFriendRequest(): UseMutationResult<
  FriendRequest,
  Error,
  SendFriendRequestPayload
> {
  const invalidate = useInvalidateFriends();
  return useMutation({
    mutationFn: (input: SendFriendRequestPayload) => friendsApi.sendFriendRequest(input),
    onSuccess: () => {
      void invalidate();
    },
  });
}

export interface RespondFriendRequestVariables {
  requestId: string;
  action: FriendRequestAction;
}

export function useRespondFriendRequest(): UseMutationResult<
  FriendRequest,
  Error,
  RespondFriendRequestVariables
> {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateFriends();

  return useMutation({
    mutationFn: ({ requestId, action }: RespondFriendRequestVariables) =>
      friendsApi.respondToRequest(requestId, action),
    // Optimistically drop the answered row from both request lists.
    onMutate: async ({ requestId }: RespondFriendRequestVariables) => {
      const directions: FriendRequestDirection[] = ['incoming', 'outgoing'];
      await Promise.all(
        directions.map((d) => queryClient.cancelQueries({ queryKey: qk.friendRequests(d) })),
      );
      const snapshots = directions.map((d) => {
        const key = qk.friendRequests(d);
        const previous = queryClient.getQueryData<FriendRequest[]>(key);
        if (previous) {
          queryClient.setQueryData<FriendRequest[]>(
            key,
            previous.filter((r) => r.id !== requestId),
          );
        }
        return { key, previous };
      });
      return { snapshots };
    },
    onError: (_error, _variables, context) => {
      context?.snapshots.forEach(({ key, previous }) => {
        if (previous) queryClient.setQueryData<FriendRequest[]>(key, previous);
      });
    },
    onSettled: () => {
      void invalidate();
    },
  });
}

export function useRemoveFriend(): UseMutationResult<SuccessResponse, Error, string> {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateFriends();

  return useMutation({
    mutationFn: (userId: string) => friendsApi.removeFriend(userId),
    onMutate: async (userId: string) => {
      await queryClient.cancelQueries({ queryKey: qk.friends() });
      const previous = queryClient.getQueryData<Friend[]>(qk.friends());
      if (previous) {
        queryClient.setQueryData<Friend[]>(
          qk.friends(),
          previous.filter((f) => f.userId !== userId),
        );
      }
      return { previous };
    },
    onError: (_error, _userId, context) => {
      if (context?.previous) queryClient.setQueryData<Friend[]>(qk.friends(), context.previous);
    },
    onSettled: () => {
      void invalidate();
    },
  });
}

import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { UseInfiniteQueryResult, UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';

import { qk } from '@/src/services/api/queryKeys';
import * as runsApi from '@/src/services/api/runs.api';
import { useAuthStore } from '@/src/store/authStore';
import type { Paginated } from '@/src/types/api';
import type { Run, RunListItem, RunSummary, RunsQuery } from '@/src/types/run';

const RUNS_PAGE_SIZE = 20;
const RUNS_STALE_TIME_MS = 30_000;

export interface UseRunHistoryResult {
  runs: RunListItem[];
  total: number;
  isLoading: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isRefetching: boolean;
  hasNextPage: boolean;
  isError: boolean;
  error: Error | null;
  fetchNextPage: () => void;
  refetch: () => void;
}

/** Paginated run history, infinite-scroll flavoured. */
export function useRunHistory(params: Omit<RunsQuery, 'page'> = {}): UseRunHistoryResult {
  const limit = params.limit ?? RUNS_PAGE_SIZE;
  const status = params.status;
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  const query: UseInfiniteQueryResult<
    { pages: Paginated<RunListItem>[]; pageParams: number[] },
    Error
  > = useInfiniteQuery({
    queryKey: qk.runs({ limit, status }),
    queryFn: ({ pageParam }: { pageParam: number }) =>
      runsApi.listRuns({ page: pageParam, limit, status }),
    initialPageParam: 1,
    getNextPageParam: (lastPage: Paginated<RunListItem>) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
    enabled: isAuthenticated,
    staleTime: RUNS_STALE_TIME_MS,
  });

  const runs = useMemo(
    () => (query.data?.pages ?? []).flatMap((page) => page.items),
    [query.data],
  );

  const total = query.data?.pages[0]?.total ?? 0;

  return {
    runs,
    total,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isFetchingNextPage: query.isFetchingNextPage,
    isRefetching: query.isRefetching,
    hasNextPage: query.hasNextPage,
    isError: query.isError,
    error: query.error ?? null,
    fetchNextPage: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
    },
    refetch: () => {
      void query.refetch();
    },
  };
}

/** A single finished run, as shown on the summary screen. */
export function useRun(runId: string | null | undefined): UseQueryResult<RunSummary, Error> {
  return useQuery({
    queryKey: qk.run(runId ?? 'unknown'),
    queryFn: () => {
      if (!runId) throw new Error('Koşu bulunamadı.');
      return runsApi.getRun(runId);
    },
    enabled: typeof runId === 'string' && runId.length > 0,
    staleTime: Infinity,
  });
}

/** The run left ACTIVE on the server, if any — used to offer "devam et". */
export function useActiveRun(): UseQueryResult<Run | null, Error> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  return useQuery({
    queryKey: qk.activeRun(),
    queryFn: () => runsApi.getActiveRun(),
    enabled: isAuthenticated,
    staleTime: 10_000,
  });
}

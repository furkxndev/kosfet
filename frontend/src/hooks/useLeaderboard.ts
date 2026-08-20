import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';

import { qk } from '@/src/services/api/queryKeys';
import * as leaderboardApi from '@/src/services/api/leaderboard.api';
import type {
  LeaderboardEntry,
  LeaderboardMetric,
  LeaderboardPeriod,
  LeaderboardQuery,
  LeaderboardResponse,
  LeaderboardScope,
} from '@/src/types/leaderboard';

const LEADERBOARD_STALE_TIME_MS = 60_000;

export const LEADERBOARD_SCOPES: readonly LeaderboardScope[] = ['global', 'city', 'friends'];
export const LEADERBOARD_METRICS: readonly LeaderboardMetric[] = ['area', 'xp', 'distance', 'cells'];
export const LEADERBOARD_PERIODS: readonly LeaderboardPeriod[] = ['all', 'week', 'month'];

/** Turkish labels for the segmented controls. */
export const SCOPE_LABELS: Record<LeaderboardScope, string> = {
  global: 'Global',
  city: 'Şehir',
  friends: 'Arkadaşlar',
};

export const METRIC_LABELS: Record<LeaderboardMetric, string> = {
  area: 'Alan',
  xp: 'XP',
  distance: 'Mesafe',
  cells: 'Bölge',
};

export const PERIOD_LABELS: Record<LeaderboardPeriod, string> = {
  all: 'Tüm zamanlar',
  week: 'Bu hafta',
  month: 'Bu ay',
};

export interface UseLeaderboardResult {
  data: LeaderboardResponse | undefined;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  total: number;
  isLoading: boolean;
  isFetching: boolean;
  isRefetching: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useLeaderboard(query: LeaderboardQuery = {}): UseLeaderboardResult {
  const normalized: LeaderboardQuery = {
    scope: query.scope ?? 'global',
    metric: query.metric ?? 'area',
    period: query.period ?? 'all',
    city: query.city,
    page: query.page ?? 1,
    limit: query.limit ?? 50,
  };

  const result: UseQueryResult<LeaderboardResponse, Error> = useQuery({
    queryKey: qk.leaderboard(normalized),
    queryFn: () => leaderboardApi.getLeaderboard(normalized),
    staleTime: LEADERBOARD_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });

  return {
    data: result.data,
    entries: result.data?.entries ?? [],
    me: result.data?.me ?? null,
    total: result.data?.total ?? 0,
    isLoading: result.isLoading,
    isFetching: result.isFetching,
    isRefetching: result.isRefetching,
    isError: result.isError,
    error: result.error ?? null,
    refetch: () => {
      void result.refetch();
    },
  };
}

export default useLeaderboard;

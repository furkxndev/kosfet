import { api } from '@/src/services/api/client';
import type { LeaderboardQuery, LeaderboardResponse } from '@/src/types/leaderboard';

/** GET /leaderboard?scope=&metric=&period=&city=&page=&limit= */
export function getLeaderboard(query: LeaderboardQuery = {}): Promise<LeaderboardResponse> {
  const params: Record<string, string | number> = {
    scope: query.scope ?? 'global',
    metric: query.metric ?? 'area',
    period: query.period ?? 'all',
  };
  if (query.city) params.city = query.city;
  if (typeof query.page === 'number' && Number.isFinite(query.page)) params.page = query.page;
  if (typeof query.limit === 'number' && Number.isFinite(query.limit)) params.limit = query.limit;

  return api.get<LeaderboardResponse>('/leaderboard', { params }).then((r) => r.data);
}

export const leaderboardApi = { getLeaderboard };

export default leaderboardApi;

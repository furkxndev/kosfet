import type { LeaderboardQuery } from '@/src/types/leaderboard';
import type { RunsQuery } from '@/src/types/run';

/**
 * Canonical React Query key factory.
 *
 * Every key is an `as const` tuple so `useQuery` infers a narrow, literal key
 * type and `invalidateQueries({ queryKey: qk.runs() })` prefix-matches correctly.
 */
export const qk = {
  /** Root prefix — `invalidateQueries({ queryKey: qk.all })` nukes everything. */
  all: ['kosfet'] as const,

  me: () => ['kosfet', 'me'] as const,
  user: (id: string) => ['kosfet', 'user', id] as const,
  userSearch: (q: string) => ['kosfet', 'user', 'search', q] as const,

  runs: (params?: RunsQuery) => ['kosfet', 'runs', 'list', params ?? {}] as const,
  run: (id: string) => ['kosfet', 'runs', 'detail', id] as const,
  activeRun: () => ['kosfet', 'runs', 'active'] as const,

  territories: (bboxKey: string, ownerId?: string) =>
    ['kosfet', 'territories', 'bbox', bboxKey, ownerId ?? 'all'] as const,
  territorySummary: (userId: string) => ['kosfet', 'territories', 'summary', userId] as const,
  captures: (limit?: number) => ['kosfet', 'territories', 'captures', limit ?? 20] as const,

  friends: () => ['kosfet', 'friends', 'list'] as const,
  friendRequests: (dir: 'incoming' | 'outgoing') => ['kosfet', 'friends', 'requests', dir] as const,

  leaderboard: (query: LeaderboardQuery) => ['kosfet', 'leaderboard', query] as const,
} as const;

export type QueryKeys = typeof qk;

export default qk;

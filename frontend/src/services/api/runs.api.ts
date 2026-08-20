import { api } from '@/src/services/api/client';
import type { Paginated, SuccessResponse } from '@/src/types/api';
import type {
  AppendTrackResponse,
  FinishRunPayload,
  Run,
  RunListItem,
  RunSummary,
  RunsQuery,
  StartRunPayload,
  StartRunResponse,
  TrackPoint,
} from '@/src/types/run';
import type { DeviceMeta } from '@/src/services/location/locationService';

/** POST /runs/start body — the domain payload plus optional device fingerprint. */
export type StartRunInput = StartRunPayload & { deviceMeta?: DeviceMeta };

/** POST /runs/:id/finish body — trailing points plus optional device fingerprint. */
export type FinishRunInput = FinishRunPayload & { deviceMeta?: DeviceMeta };

/** POST /runs/start */
export function startRun(input: StartRunInput = {}): Promise<StartRunResponse> {
  return api.post<StartRunResponse>('/runs/start', input).then((r) => r.data);
}

/** POST /runs/:id/track */
export function appendTrack(runId: string, points: TrackPoint[]): Promise<AppendTrackResponse> {
  return api
    .post<AppendTrackResponse>(`/runs/${encodeURIComponent(runId)}/track`, { points })
    .then((r) => r.data);
}

/** POST /runs/:id/finish */
export function finishRun(runId: string, input: FinishRunInput = {}): Promise<RunSummary> {
  return api
    .post<RunSummary>(`/runs/${encodeURIComponent(runId)}/finish`, input)
    .then((r) => r.data);
}

/** POST /runs/:id/cancel */
export function cancelRun(runId: string): Promise<SuccessResponse> {
  return api
    .post<SuccessResponse>(`/runs/${encodeURIComponent(runId)}/cancel`, {})
    .then((r) => r.data);
}

/** GET /runs?page=&limit=&status= */
export function listRuns(params: RunsQuery = {}): Promise<Paginated<RunListItem>> {
  return api.get<Paginated<RunListItem>>('/runs', { params }).then((r) => r.data);
}

/** GET /runs/active — resolves to `null` when no run is in progress. */
export function getActiveRun(): Promise<Run | null> {
  return api.get<Run | null>('/runs/active').then((r) => r.data ?? null);
}

/** GET /runs/:id */
export function getRun(id: string): Promise<RunSummary> {
  return api.get<RunSummary>(`/runs/${encodeURIComponent(id)}`).then((r) => r.data);
}

export const runsApi = {
  startRun,
  appendTrack,
  finishRun,
  cancelRun,
  listRuns,
  getActiveRun,
  getRun,
};

export default runsApi;

import { isDeepStrictEqual } from "node:util";

export interface StoredJobRequest {
  project_id: string;
  job_type: string;
  payload: Record<string, unknown>;
  callback_url: string | null;
}

export interface RequestedJobRequest {
  project_id: string;
  job_type: string;
  payload: Record<string, unknown>;
  callback_url?: string;
}

export function matchesIdempotentJobRequest(
  stored: StoredJobRequest,
  requested: RequestedJobRequest
): boolean {
  return stored.project_id === requested.project_id &&
    stored.job_type === requested.job_type &&
    isDeepStrictEqual(stored.payload, requested.payload) &&
    (stored.callback_url ?? null) === (requested.callback_url ?? null);
}

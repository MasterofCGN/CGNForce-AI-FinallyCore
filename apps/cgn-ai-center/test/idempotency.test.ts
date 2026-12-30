import { describe, expect, it } from "vitest";
import { matchesIdempotentJobRequest } from "../src/idempotency.js";

const stored = {
  project_id: "00000000-0000-4000-8000-000000000001",
  job_type: "render",
  payload: { prompt: "hello", options: { width: 1080, height: 1920 } },
  callback_url: null
};

describe("idempotent job request matching", () => {
  it("accepts an identical request even when JSON object key order differs", () => {
    expect(matchesIdempotentJobRequest(stored, {
      project_id: stored.project_id,
      job_type: "render",
      payload: { options: { height: 1920, width: 1080 }, prompt: "hello" }
    })).toBe(true);
  });

  it("rejects a reused key when the project, job type, payload or callback changes", () => {
    expect(matchesIdempotentJobRequest(stored, { ...stored, project_id: "00000000-0000-4000-8000-000000000002" })).toBe(false);
    expect(matchesIdempotentJobRequest(stored, { ...stored, job_type: "transcode" })).toBe(false);
    expect(matchesIdempotentJobRequest(stored, { ...stored, payload: { prompt: "different" } })).toBe(false);
    expect(matchesIdempotentJobRequest(stored, { ...stored, callback_url: "https://example.test/callback" })).toBe(false);
  });

  it("treats an omitted callback URL as the database null value", () => {
    expect(matchesIdempotentJobRequest(stored, {
      project_id: stored.project_id,
      job_type: stored.job_type,
      payload: stored.payload
    })).toBe(true);
  });
});

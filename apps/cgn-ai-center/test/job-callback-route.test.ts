import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const jobId = "00000000-0000-4000-8000-000000000002";
const projectId = "00000000-0000-4000-8000-000000000001";
const secret = "callback-test-secret-value-0123456789";

function createSupabaseMock(initialStatus: string) {
  const state = { status: initialStatus };
  const supabase = {
    auth: { getUser: vi.fn(async () => ({ data: { user: null }, error: new Error("unused") })) },
    from: vi.fn((table: string) => {
      let operation = "select";
      let selectedStatuses: string[] = [];
      const query: Record<string, unknown> = {};
      query.update = vi.fn(() => { operation = "update"; return query; });
      query.select = vi.fn(() => query);
      query.eq = vi.fn(() => query);
      query.in = vi.fn((_column: string, values: string[]) => { selectedStatuses = values; return query; });
      query.insert = vi.fn(async () => ({ error: null }));
      query.maybeSingle = vi.fn(async () => {
        if (table !== "jobs") return { data: null, error: null };
        if (operation === "update") {
          if (!selectedStatuses.includes(state.status)) return { data: null, error: null };
          state.status = "succeeded";
          return { data: { id: jobId, project_id: projectId }, error: null };
        }
        return { data: { id: jobId, status: state.status }, error: null };
      });
      return query;
    })
  };
  return { supabase, state };
}

function signedHeaders(body: string) {
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  return { "content-type": "application/json", "x-cgn-signature": signature };
}

afterEach(() => vi.restoreAllMocks());

describe("POST /api/v1/webhooks/job-callback terminal-state contract", () => {
  it("does not overwrite a terminal job with a conflicting callback", async () => {
    const { supabase, state } = createSupabaseMock("succeeded");
    const app = createApp({
      supabase: supabase as never,
      webhookSecret: secret,
      n8nWebhookUrl: "https://n8n.example.test/webhook/cgn-job",
      n8nWebhookSecret: "n8n-webhook-secret-value-0123456789"
    });
    const body = JSON.stringify({ job_id: jobId, status: "failed", error_message: "late failure callback" });
    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/webhooks/job-callback",
        headers: signedHeaders(body),
        payload: body
      });
      expect(response.statusCode).toBe(409);
      expect(response.json().current_status).toBe("succeeded");
      expect(state.status).toBe("succeeded");
    } finally {
      await app.close();
    }
  });

  it("treats a repeated callback with the same terminal outcome as idempotent", async () => {
    const { supabase, state } = createSupabaseMock("succeeded");
    const app = createApp({
      supabase: supabase as never,
      webhookSecret: secret,
      n8nWebhookUrl: "https://n8n.example.test/webhook/cgn-job",
      n8nWebhookSecret: "n8n-webhook-secret-value-0123456789"
    });
    const body = JSON.stringify({ job_id: jobId, status: "succeeded", result: { artifact_id: "artifact-1" } });
    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/webhooks/job-callback",
        headers: signedHeaders(body),
        payload: body
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ job_id: jobId, status: "succeeded", already_applied: true });
      expect(state.status).toBe("succeeded");
    } finally {
      await app.close();
    }
  });
});

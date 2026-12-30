import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const project = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "sample-project"
};
const storedJob = {
  id: "00000000-0000-4000-8000-000000000002",
  status: "queued",
  idempotency_key: "same-request-key-0001",
  project_id: project.id,
  job_type: "render",
  payload: { prompt: "original prompt", settings: { width: 1080 } },
  callback_url: null
};
const user = {
  id: "00000000-0000-4000-8000-000000000003",
  email: "operator@example.test",
  app_metadata: { role: "admin" }
};

function createSupabaseMock() {
  const supabase = {
    auth: {
      getUser: vi.fn(async (token: string) => ({
        data: { user: token === "valid-token" ? user : null },
        error: token === "valid-token" ? null : new Error("Invalid token")
      }))
    },
    from: vi.fn((table: string) => {
      let operation = "select";
      const query: Record<string, unknown> = {};
      query.select = vi.fn(() => query);
      query.eq = vi.fn(() => query);
      query.insert = vi.fn(() => {
        operation = "insert";
        return query;
      });
      query.maybeSingle = vi.fn(async () => {
        if (table === "projects") return { data: project, error: null };
        if (table === "jobs" && operation === "insert") {
          return { data: null, error: { code: "23505" } };
        }
        if (table === "jobs") return { data: storedJob, error: null };
        return { data: null, error: null };
      });
      return query;
    })
  };
  return supabase;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/v1/jobs idempotency contract", () => {
  it("rejects a reused key with a changed payload before dispatch", async () => {
    const supabase = createSupabaseMock();
    const dispatch = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", dispatch);
    const app = createApp({
      supabase: supabase as never,
      webhookSecret: "webhook-secret-test-value-0123456789",
      n8nWebhookUrl: "https://n8n.example.test/webhook/cgn-job",
      n8nWebhookSecret: "n8n-webhook-secret-test-value-0123456789"
    });

    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/jobs",
        headers: { authorization: "Bearer valid-token" },
        payload: {
          project_slug: project.slug,
          job_type: storedJob.job_type,
          idempotency_key: storedJob.idempotency_key,
          payload: { prompt: "different prompt" }
        }
      });
      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({
        error: "Idempotency key is already bound to a different project or job payload"
      });
      expect(dispatch).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it("re-dispatches the same queued job when the repeated request is identical", async () => {
    const supabase = createSupabaseMock();
    const dispatch = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", dispatch);
    const app = createApp({
      supabase: supabase as never,
      webhookSecret: "webhook-secret-test-value-0123456789",
      n8nWebhookUrl: "https://n8n.example.test/webhook/cgn-job",
      n8nWebhookSecret: "n8n-webhook-secret-test-value-0123456789"
    });

    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/jobs",
        headers: { authorization: "Bearer valid-token" },
        payload: {
          project_slug: project.slug,
          job_type: storedJob.job_type,
          idempotency_key: storedJob.idempotency_key,
          payload: storedJob.payload
        }
      });
      expect(response.statusCode).toBe(202);
      expect(response.json()).toEqual({
        job_id: storedJob.id,
        status: "queued",
        idempotency_key: storedJob.idempotency_key
      });
      expect(dispatch).toHaveBeenCalledOnce();
      const sent = JSON.parse(String(dispatch.mock.calls[0][1]?.body));
      expect(sent.job_id).toBe(storedJob.id);
      expect(sent.payload).toEqual(storedJob.payload);
    } finally {
      await app.close();
    }
  });
});

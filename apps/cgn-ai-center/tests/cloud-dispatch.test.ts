import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { matchesCloudJob, workerUrl, type CloudEnvelope } from "../src/cloud-dispatch.js";
import { signWebhookBody, verifyWebhookSignature } from "../src/security.js";

const secret = "dispatch-test-secret-value-0123456789-abcdef";
const workerSecret = "worker-test-secret-value-0123456789-abcdef";
const envelope: CloudEnvelope = {
  job_id: "11111111-1111-4111-8111-111111111111",
  project_id: "22222222-2222-4222-8222-222222222222",
  project_slug: "cgnflow-auto-gen",
  job_type: "cgnflow.create_film",
  idempotency_key: "film-001",
  payload: { brief: "A short film" }
};

const stored = {
  project_id: envelope.project_id,
  project_slug: envelope.project_slug,
  job_type: envelope.job_type,
  idempotency_key: envelope.idempotency_key,
  payload: envelope.payload,
  callback_url: null
};

function createSupabaseMock(initialStatus = "queued") {
  const state = { status: initialStatus, claims: 0 };
  const supabase = {
    auth: { getUser: vi.fn(async () => ({ data: { user: null }, error: new Error("unused") })) },
    from: vi.fn((table: string) => {
      let operation = "select";
      let columns = "";
      const filters: Record<string, string> = {};
      const query: Record<string, any> = {};
      query.select = vi.fn((value: string) => { columns = value; return query; });
      query.update = vi.fn(() => { operation = "update"; return query; });
      query.eq = vi.fn((key: string, value: string) => { filters[key] = value; return query; });
      query.maybeSingle = vi.fn(async () => {
        if (table !== "jobs") return { data: null, error: null };
        if (operation === "update") {
          if (filters.id === envelope.job_id && filters.status === "queued" && state.status === "queued") {
            state.status = "running";
            state.claims += 1;
            return { data: { id: envelope.job_id }, error: null };
          }
          return { data: null, error: null };
        }
        if (columns.includes("projects!inner(slug)")) {
          return {
            data: {
              ...stored,
              status: state.status,
              projects: { slug: envelope.project_slug }
            },
            error: null
          };
        }
        return { data: { status: state.status }, error: null };
      });
      return query;
    })
  };
  return { supabase, state };
}

function signedRequest() {
  const body = JSON.stringify(envelope);
  return {
    method: "POST" as const,
    url: "/api/v1/workers/dispatch",
    headers: {
      "content-type": "application/json",
      "x-cgn-signature": createHmac("sha256", secret).update(body).digest("hex")
    },
    payload: body
  };
}

function createDispatchApp(supabase: unknown) {
  return createApp({
    supabase: supabase as never,
    webhookSecret: "callback-secret-value-0123456789-abcdef",
    n8nWebhookUrl: "https://n8n.example.test/webhook/cgn-job",
    n8nWebhookSecret: secret,
    cloudWorkers: {
      signature: workerSecret,
      urls: { flow: "https://worker.example.test/jobs" }
    }
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("cloud dispatch", () => {
  it("routes only known job types to configured worker endpoints", () => {
    const config = { signature: "a".repeat(32), urls: { flow: "http://worker:8080/jobs" } };
    expect(workerUrl("cgnflow.create_film", config)).toBe("http://worker:8080/jobs");
    expect(workerUrl("unknown", config)).toBeUndefined();
    expect(workerUrl("cgnmeta.sync_products", config)).toBeUndefined();
    expect(workerUrl("cgnflow.create_film", {
      ...config, urls: { flow: "file:///etc/passwd" }
    })).toBeUndefined();
    expect(workerUrl("cgnflow.create_film", {
      ...config, urls: { flow: "https://user:secret@example.com/jobs" }
    })).toBeUndefined();
  });

  it("rejects altered stored job fields", () => {
    expect(matchesCloudJob(stored, envelope)).toBe(true);
    expect(matchesCloudJob(stored, { ...envelope, payload: { brief: "changed" } })).toBe(false);
    expect(matchesCloudJob(stored, { ...envelope, project_id: envelope.job_id })).toBe(false);
    expect(matchesCloudJob(stored, { ...envelope, project_slug: "different-project" })).toBe(false);
    expect(matchesCloudJob(stored, { ...envelope, callback_url: "https://example.com" })).toBe(false);
    expect(matchesCloudJob(stored, { ...envelope, idempotency_key: "other" })).toBe(false);
  });

  it("requires an authentic unchanged webhook body", () => {
    const body = JSON.stringify(envelope);
    const signature = signWebhookBody(body, secret);
    expect(verifyWebhookSignature(body, signature, secret)).toBe(true);
    expect(verifyWebhookSignature(body + " ", signature, secret)).toBe(false);
    expect(verifyWebhookSignature(body, signature, "b".repeat(32))).toBe(false);
    expect(verifyWebhookSignature(body, undefined, secret)).toBe(false);
  });

  it("atomically claims a queued job before contacting the worker", async () => {
    const { supabase, state } = createSupabaseMock();
    const workerFetch = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", workerFetch);
    const app = createDispatchApp(supabase);
    try {
      const response = await app.inject(signedRequest());
      expect(response.statusCode).toBe(202);
      expect(response.json()).toMatchObject({ job_id: envelope.job_id, status: "running", accepted: true });
      expect(state.status).toBe("running");
      expect(state.claims).toBe(1);
      expect(workerFetch).toHaveBeenCalledTimes(1);
      expect(workerFetch.mock.calls[0]?.[1]?.headers).toMatchObject({
        "idempotency-key": envelope.idempotency_key,
        "x-cgn-job-id": envelope.job_id
      });
    } finally {
      await app.close();
    }
  });

  it("allows only one worker call for concurrent dispatch requests", async () => {
    const { supabase, state } = createSupabaseMock();
    const workerFetch = vi.fn(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
      return new Response(null, { status: 202 });
    });
    vi.stubGlobal("fetch", workerFetch);
    const app = createDispatchApp(supabase);
    try {
      const [first, second] = await Promise.all([
        app.inject(signedRequest()),
        app.inject(signedRequest())
      ]);
      expect([first.statusCode, second.statusCode].sort()).toEqual([200, 202]);
      expect(state.claims).toBe(1);
      expect(workerFetch).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });

  it("keeps an ambiguous worker dispatch running instead of risking duplicate side effects", async () => {
    const { supabase, state } = createSupabaseMock();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("socket closed"); }));
    const app = createDispatchApp(supabase);
    try {
      const response = await app.inject(signedRequest());
      expect(response.statusCode).toBe(502);
      expect(response.json()).toMatchObject({ job_id: envelope.job_id, status: "running" });
      expect(state.status).toBe("running");
      expect(state.claims).toBe(1);
    } finally {
      await app.close();
    }
  });

  it("does not dispatch a job that was already claimed", async () => {
    const { supabase } = createSupabaseMock("running");
    const workerFetch = vi.fn();
    vi.stubGlobal("fetch", workerFetch);
    const app = createDispatchApp(supabase);
    try {
      const response = await app.inject(signedRequest());
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ job_id: envelope.job_id, status: "running" });
      expect(workerFetch).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });
});

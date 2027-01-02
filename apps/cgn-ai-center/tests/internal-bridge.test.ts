import { createHash, createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

const bridgeSecret = "cgn-internal-bridge-test-secret-0123456789";
const user = {
  id: "b3d2cf5e-13b7-4b3c-9f05-13025c0a1aa1",
  email: "operator@example.test",
  app_metadata: { role: "admin" }
};

function buildApp() {
  const supabase = {
    auth: {
      getUser: vi.fn(async (token: string) => ({
        data: { user: token === "supabase-access-token" ? user : null },
        error: token === "supabase-access-token" ? null : new Error("Invalid token")
      }))
    }
  };
  return createApp({
    supabase: supabase as never,
    webhookSecret: "webhook-secret-test-value-0123456789",
    n8nWebhookUrl: "https://n8n.example.test/webhook/cgn-job",
    n8nWebhookSecret: "n8n-webhook-secret-test-value-0123456789",
    artifactHubUrl: "http://artifact-hub:3001",
    internalAuthSecret: bridgeSecret,
    cloudWorkers: {
      signature: "worker-signature-test-value-0123456789",
      urls: {
        meta: "http://cgnmeta-auto-bot:8080/jobs",
        flow: "http://cgnflow-auto-gen:8080/jobs",
        reel: "http://cgnreel-auto-bot:8080/jobs",
        feline: "http://feline-universe:8080/jobs"
      }
    }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Command Deck to Artifact Hub identity bridge", () => {
  it("signs the verified Supabase identity, request path, body hash and one-time nonce", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(JSON.stringify({ items: [], total: 0 }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }));

    const app = buildApp();
    try {
      const response = await app.inject({
        method: "GET",
        url: "/api/v1/agents",
        headers: { authorization: "Bearer supabase-access-token" }
      });
      expect(response.statusCode).toBe(200);
      expect(capturedUrl).toBe("http://artifact-hub:3001/api/agents");

      const headers = capturedInit?.headers as Record<string, string>;
      const bodyHash = createHash("sha256").update("").digest("hex");
      expect(headers["x-cgn-internal-subject"]).toBe(user.id);
      expect(headers["x-cgn-internal-email"]).toBe(user.email);
      expect(headers["x-cgn-internal-role"]).toBe("admin");
      expect(headers["x-cgn-internal-body-sha256"]).toBe(bodyHash);
      expect(headers["x-cgn-internal-nonce"]).toMatch(/^[0-9a-f-]{36}$/i);

      const signedPayload = [
        headers["x-cgn-internal-timestamp"],
        "GET",
        "/api/agents",
        bodyHash,
        user.id,
        user.email,
        "admin",
        headers["x-cgn-internal-nonce"]
      ].join("\n");
      const expected = createHmac("sha256", bridgeSecret).update(signedPayload).digest("hex");
      expect(headers["x-cgn-internal-signature"]).toBe(expected);
    } finally {
      await app.close();
    }
  });

  it("signs the exact JSON body forwarded to Artifact Hub", async () => {
    let capturedInit: RequestInit | undefined;
    vi.stubGlobal("fetch", vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      capturedInit = init;
      return new Response(JSON.stringify({ workforce_run_id: "run-123", status: "queued" }), {
        status: 202,
        headers: { "content-type": "application/json" }
      });
    }));

    const app = buildApp();
    try {
      const requestBody = {
        task: "Review the API authentication boundaries",
        context: { repository: "CGNForce" },
        tags: ["security", "backend"],
        max_agents: 2,
        idempotency_key: "bridge-test-request-0001"
      };
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/workforce/runs",
        headers: { authorization: "Bearer supabase-access-token" },
        payload: requestBody
      });
      expect(response.statusCode).toBe(202);
      const bodyText = JSON.stringify(requestBody);
      expect(capturedInit?.body).toBe(bodyText);
      const headers = capturedInit?.headers as Record<string, string>;
      const bodyHash = createHash("sha256").update(bodyText).digest("hex");
      expect(headers["x-cgn-internal-body-sha256"]).toBe(bodyHash);
      const signedPayload = [
        headers["x-cgn-internal-timestamp"],
        "POST",
        "/api/workforce/runs",
        bodyHash,
        user.id,
        user.email,
        "admin",
        headers["x-cgn-internal-nonce"]
      ].join("\n");
      expect(headers["x-cgn-internal-signature"]).toBe(
        createHmac("sha256", bridgeSecret).update(signedPayload).digest("hex")
      );
    } finally {
      await app.close();
    }
  });

  it("does not trust a static service bearer as an end-user identity", async () => {
    const app = createApp({
      supabase: { auth: { getUser: vi.fn() } } as never,
      webhookSecret: "webhook-secret-test-value-0123456789",
      n8nWebhookUrl: "https://n8n.example.test/webhook/cgn-job",
      n8nWebhookSecret: "n8n-webhook-secret-test-value-0123456789",
      bearerToken: "static-service-token",
      artifactHubUrl: "http://artifact-hub:3001",
      internalAuthSecret: bridgeSecret
    });
    try {
      const response = await app.inject({
        method: "GET",
        url: "/api/v1/workforce/me",
        headers: { authorization: "Bearer static-service-token" }
      });
      expect(response.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });
});


describe("AI Workforce bulk activation proxy", () => {
  it("forwards the owner/admin activation route through the signed internal bridge", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(JSON.stringify({ status: "enabled", enabled_count: 19 }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }));
    const app = buildApp();
    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/agents/enable-all-approved",
        headers: { authorization: "Bearer supabase-access-token" },
        payload: {}
      });
      expect(response.statusCode).toBe(200);
      expect(capturedUrl).toBe("http://artifact-hub:3001/api/agents/enable-all-approved");
      const headers = capturedInit?.headers as Record<string, string>;
      expect(headers["x-cgn-internal-role"]).toBe("admin");
      expect(headers["x-cgn-internal-signature"]).toMatch(/^[0-9a-f]{64}$/);
      expect(response.json()).toMatchObject({ status: "enabled", enabled_count: 19 });
    } finally {
      await app.close();
    }
  });
});


describe("authenticated domain worker health", () => {
  it("checks all configured worker health endpoints without exposing internal URLs", async () => {
    const requested: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      requested.push(String(input));
      return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    }));
    const app = buildApp();
    try {
      const response = await app.inject({
        method: "GET",
        url: "/api/v1/workers/health",
        headers: { authorization: "Bearer supabase-access-token" }
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        status: "healthy",
        configured_count: 4,
        healthy_count: 4,
        workers: [
          { name: "CGNMeta", status: "healthy" },
          { name: "CGNFlow", status: "healthy" },
          { name: "CGNReel", status: "healthy" },
          { name: "Feline Universe", status: "healthy" }
        ]
      });
      expect(requested.sort()).toEqual([
        "http://cgnflow-auto-gen:8080/health",
        "http://cgnmeta-auto-bot:8080/health",
        "http://cgnreel-auto-bot:8080/health",
        "http://feline-universe:8080/health"
      ]);
      expect(response.body).not.toContain("http://");
    } finally {
      await app.close();
    }
  });
});

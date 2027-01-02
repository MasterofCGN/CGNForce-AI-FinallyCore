import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ArtifactSchema,
  JobCallbackSchema,
  JobCreateSchema
} from "@cgn/shared-types";
import { registerArtifact, searchArtifacts } from "@cgn/artifact-hub";
import { verifyWebhookSignature } from "./security.js";
import { matchesIdempotentJobRequest } from "./idempotency.js";
import { registerCloudDispatch, type CloudWorkerConfig } from "./cloud-dispatch.js";

declare module "fastify" {
  interface FastifyRequest {
    rawBody: Buffer;
    cgnUser?: { id: string; email: string; role: string };
  }
}

interface AppOptions {
  supabase: SupabaseClient;
  webhookSecret: string;
  n8nWebhookUrl: string;
  n8nWebhookSecret: string;
  lineChannelAccessToken?: string;
  lineUserId?: string;
  bearerToken?: string;
  artifactHubUrl?: string;
  internalAuthSecret?: string;
  cloudWorkers?: CloudWorkerConfig;
}

function isEqualSecret(supplied: string, expected: string): boolean {
  const suppliedBytes = Buffer.from(supplied);
  const expectedBytes = Buffer.from(expected);
  return suppliedBytes.length === expectedBytes.length &&
    timingSafeEqual(suppliedBytes, expectedBytes);
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function parseMetadataFilter(value: string | undefined): Record<string, unknown> | undefined {
  if (!value) return undefined;
  const parsed: unknown = JSON.parse(value);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("metadata must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

const controlPanelRoot = new URL("../../control-panel/public/", import.meta.url);

export function createApp(options: AppOptions): FastifyInstance {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL ?? "info" }
  });

  app.removeContentTypeParser("application/json");
  app.addContentTypeParser(
    "application/json",
    { parseAs: "buffer" },
    (request, body, done) => {
      request.rawBody = Buffer.isBuffer(body) ? body : Buffer.from(body);
      try {
        done(null, JSON.parse(body.toString("utf8")) as unknown);
      } catch (error) {
        done(error as Error);
      }
    }
  );

  app.addContentTypeParser("application/octet-stream", { parseAs: "buffer", bodyLimit: 100_000_000 }, (request, body, done) => {
    request.rawBody = Buffer.isBuffer(body) ? body : Buffer.from(body);
    done(null, request.rawBody);
  });

  if (options.cloudWorkers) {
    registerCloudDispatch(app, options.supabase, options.n8nWebhookSecret, options.cloudWorkers);
  }

  app.get("/", async (_request, reply) => {
    const html = await readFile(new URL("index.html", controlPanelRoot));
    return reply.type("text/html; charset=utf-8").send(html);
  });
  app.get("/assets/control-panel.css", async (_request, reply) => {
    const css = await readFile(new URL("control-panel.css", controlPanelRoot));
    return reply.type("text/css; charset=utf-8").send(css);
  });
  app.get("/assets/control-panel.js", async (_request, reply) => {
    const javascript = await readFile(new URL("control-panel.js", controlPanelRoot));
    return reply.type("application/javascript; charset=utf-8").send(javascript);
  });
  app.get("/assets/cgn-neon.css", async (_request, reply) => {
    const css = await readFile(new URL("cgn-neon.css", controlPanelRoot));
    return reply.type("text/css; charset=utf-8").send(css);
  });
  app.get("/assets/cgn-logo.jpg", async (_request, reply) => {
    const logo = await readFile(new URL("cgn-logo.jpg", controlPanelRoot));
    return reply.type("image/jpeg").send(logo);
  });
  app.get("/assets/workflow-architecture.jpg", async (_request, reply) => {
    const image = await readFile(new URL("workflow-architecture.jpg", controlPanelRoot));
    return reply.type("image/jpeg").send(image);
  });
  app.get("/docs/UPLOAD_GUIDE_TH.md", async (_request, reply) => {
    const guide = await readFile(new URL("../../../docs/UPLOAD_GUIDE_TH.md", import.meta.url));
    return reply.type("text/markdown; charset=utf-8").send(guide);
  });

  const proxyArtifactHub = async (
    request: FastifyRequest,
    reply: FastifyReply,
    artifactPath: string
  ): Promise<unknown> => {
    const internalSecret = options.internalAuthSecret ?? "";
    const artifactHubUrl = options.artifactHubUrl ?? "";
    if (internalSecret.length < 32 || !artifactHubUrl) {
      return reply.code(503).send({ error: "Artifact Hub internal bridge is not configured" });
    }
    const identity = request.cgnUser;
    if (!identity) {
      return reply.code(403).send({ error: "A verified Supabase user identity is required for AI Workforce access" });
    }

    const queryStart = request.url.indexOf("?");
    const query = queryStart >= 0 ? request.url.slice(queryStart) : "";
    const target = new URL(artifactPath + query, artifactHubUrl);
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const bodyText = hasBody ? JSON.stringify(request.body ?? {}) : "";
    const bodyHash = createHash("sha256").update(bodyText).digest("hex");
    const timestamp = String(Date.now());
    const nonce = randomUUID();
    const signedPayload = [
      timestamp,
      request.method.toUpperCase(),
      target.pathname + target.search,
      bodyHash,
      identity.id,
      identity.email,
      identity.role,
      nonce
    ].join("\n");
    const signature = createHmac("sha256", internalSecret).update(signedPayload).digest("hex");

    try {
      const upstream = await fetch(target, {
        method: request.method,
        redirect: "error",
        signal: AbortSignal.timeout(artifactPath.startsWith("/api/baemoo/") ? 210000 : 10000),
        headers: {
          "content-type": "application/json",
          "x-cgn-internal-subject": identity.id,
          "x-cgn-internal-email": identity.email,
          "x-cgn-internal-role": identity.role,
          "x-cgn-internal-timestamp": timestamp,
          "x-cgn-internal-body-sha256": bodyHash,
          "x-cgn-internal-signature": signature,
          "x-cgn-internal-nonce": nonce
        },
        body: hasBody ? bodyText : undefined
      });
      const responseText = await upstream.text();
      const contentType = upstream.headers.get("content-type") ?? "";
      if (responseText.length > 2_000_000) {
        return reply.code(502).send({ error: "Artifact Hub response exceeded the proxy limit" });
      }
      if (contentType.includes("application/json")) {
        try {
          return reply.code(upstream.status).send(JSON.parse(responseText) as unknown);
        } catch {
          return reply.code(502).send({ error: "Artifact Hub returned invalid JSON" });
        }
      }
      return reply.code(upstream.status).type(contentType || "text/plain").send(responseText);
    } catch {
      return reply.code(502).send({ error: "Artifact Hub is unavailable or timed out" });
    }
  };

  const requireBearerAuth = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const authorization = request.headers.authorization;
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) {
      await reply.code(401).send({ error: "Bearer token required" });
      return;
    }

    if (options.bearerToken && isEqualSecret(token, options.bearerToken)) return;
    const { data, error } = await options.supabase.auth.getUser(token);
    if (error || !data.user || !data.user.email) {
      await reply.code(401).send({ error: "Invalid bearer token" });
      return;
    }
    const requestedRole = data.user.app_metadata?.role;
    const allowedRoles = new Set(["owner", "admin", "editor", "viewer"]);
    request.cgnUser = {
      id: data.user.id,
      email: data.user.email.toLowerCase(),
      role: typeof requestedRole === "string" && allowedRoles.has(requestedRole) ? requestedRole : "viewer"
    };
  };

  const requireWriteAuth = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await requireBearerAuth(request, reply);
    if (reply.sent) return;
    // The configured static bearer is reserved for trusted service clients.
    if (request.cgnUser && !["owner", "admin", "editor"].includes(request.cgnUser.role)) {
      await reply.code(403).send({ error: "Write access requires an editor, admin or owner role" });
    }
  };

  app.post<{ Body: Buffer }>("/api/v1/media/upload", {
    preHandler: requireBearerAuth,
    bodyLimit: 100_000_000
  }, async (request, reply) => {
    const identity = request.cgnUser;
    const bytes = request.body;
    if (!identity || !Buffer.isBuffer(bytes)) return reply.code(400).send({ error: "A binary PNG or MP4 body is required" });
    if (bytes.length < 100 || bytes.length > 100_000_000) return reply.code(413).send({ error: "Media upload must be between 100 bytes and 100 MB" });
    const isPng = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
    const isMp4 = bytes.length >= 12 && bytes.subarray(4, 8).toString("ascii") === "ftyp";
    if (!isPng && !isMp4) return reply.code(415).send({ error: "Only valid PNG images or MP4 videos are accepted" });
    const internalSecret = options.internalAuthSecret ?? "";
    const artifactHubUrl = options.artifactHubUrl ?? "";
    if (internalSecret.length < 32 || !artifactHubUrl) return reply.code(503).send({ error: "Authenticated media storage is not configured" });
    const uploadId = randomUUID();
    const artifactPath = "/api/media/upload/" + encodeURIComponent(uploadId);
    const target = new URL(artifactPath, artifactHubUrl);
    const timestamp = String(Date.now());
    const nonce = randomUUID();
    const bodyHash = createHash("sha256").update(bytes).digest("hex");
    const signedPayload = [timestamp, "POST", target.pathname, bodyHash, identity.id, identity.email, identity.role, nonce].join("\n");
    const signature = createHmac("sha256", internalSecret).update(signedPayload).digest("hex");
    try {
      const upstream = await fetch(target, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
        headers: {
          "content-type": "application/octet-stream",
          "content-length": String(bytes.length),
          "x-cgn-internal-subject": identity.id,
          "x-cgn-internal-email": identity.email,
          "x-cgn-internal-role": identity.role,
          "x-cgn-internal-timestamp": timestamp,
          "x-cgn-internal-body-sha256": bodyHash,
          "x-cgn-internal-signature": signature,
          "x-cgn-internal-nonce": nonce
        },
        body: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
      });
      const responseText = await upstream.text();
      if (!upstream.ok) return reply.code(upstream.status).send({ error: responseText.slice(0, 500) || "Media upload failed" });
      let result: unknown;
      try { result = JSON.parse(responseText) as unknown; } catch { return reply.code(502).send({ error: "Media storage returned invalid JSON" }); }
      return reply.code(201).send(result);
    } catch (error) {
      request.log.error({ err: error }, "Authenticated media upload proxy failed");
      return reply.code(502).send({ error: "Media storage unavailable or timed out" });
    }
  });

  app.get<{ Params: { jobId: string; filename: string } }>("/api/v1/media/:jobId/:filename", { preHandler: requireBearerAuth }, async (request, reply) => {
    const { jobId, filename } = request.params;
    if (!/^[0-9a-f-]{36}$/i.test(jobId) || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,120}\.(?:png|mp4)$/i.test(filename)) {
      return reply.code(400).send({ error: "Invalid media identifier" });
    }
    const internalSecret = options.internalAuthSecret ?? "";
    const artifactHubUrl = options.artifactHubUrl ?? "";
    const identity = request.cgnUser;
    if (internalSecret.length < 32 || !artifactHubUrl || !identity) {
      return reply.code(503).send({ error: "Authenticated media delivery is not configured" });
    }
    const download = new URL(request.url, "http://localhost").searchParams.get("download") === "1";
    const artifactPath = "/api/media/" + encodeURIComponent(jobId) + "/" + encodeURIComponent(filename) + (download ? "?download=1" : "");
    const target = new URL(artifactPath, artifactHubUrl);
    const timestamp = String(Date.now());
    const nonce = randomUUID();
    const bodyHash = createHash("sha256").update("").digest("hex");
    const signedPayload = [timestamp, "GET", target.pathname + target.search, bodyHash, identity.id, identity.email, identity.role, nonce].join("\n");
    const signature = createHmac("sha256", internalSecret).update(signedPayload).digest("hex");
    try {
      const upstream = await fetch(target, {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
        headers: {
          "x-cgn-internal-subject": identity.id,
          "x-cgn-internal-email": identity.email,
          "x-cgn-internal-role": identity.role,
          "x-cgn-internal-timestamp": timestamp,
          "x-cgn-internal-body-sha256": bodyHash,
          "x-cgn-internal-signature": signature,
          "x-cgn-internal-nonce": nonce
        }
      });
      if (!upstream.ok) {
        const detail = await upstream.text();
        return reply.code(upstream.status).send({ error: detail.slice(0, 500) || "Media unavailable" });
      }
      const declaredLength = Number(upstream.headers.get("content-length") ?? 0);
      if (declaredLength > 250_000_000) return reply.code(413).send({ error: "Media exceeds the 250 MB delivery limit" });
      const bytes = Buffer.from(await upstream.arrayBuffer());
      if (bytes.length < 1 || bytes.length > 250_000_000) return reply.code(413).send({ error: "Media has an invalid size" });
      reply.header("content-type", upstream.headers.get("content-type") ?? "application/octet-stream");
      reply.header("content-length", String(bytes.length));
      reply.header("cache-control", "private, no-store");
      reply.header("x-content-type-options", "nosniff");
      reply.header("content-disposition", upstream.headers.get("content-disposition") ?? "inline");
      return reply.send(bytes);
    } catch (error) {
      request.log.error({ err: error, jobId }, "Authenticated media proxy failed");
      return reply.code(502).send({ error: "Media service unavailable or timed out" });
    }
  });

  app.get("/api/v1/workforce/me", { preHandler: requireBearerAuth }, async (request, reply) => {
    const identity = request.cgnUser;
    if (!identity) return reply.code(403).send({ error: "A verified Supabase identity is required" });
    return {
      id: identity.id,
      email: identity.email,
      role: identity.role,
      can_run: ["owner", "admin", "editor"].includes(identity.role),
      can_manage: ["owner", "admin"].includes(identity.role)
    };
  });

  app.get("/api/v1/workforce/status", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/workforce/status")
  );

  app.get("/api/v1/agents", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/agents")
  );
  app.get<{ Params: { slug: string } }>("/api/v1/agents/:slug", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/agents/" + encodeURIComponent(request.params.slug))
  );
  app.post("/api/v1/agents/route", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/agents/route")
  );
  app.post("/api/v1/agents/enable-all-approved", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/agents/enable-all-approved")
  );
  app.post<{ Params: { slug: string } }>("/api/v1/agents/:slug/enable", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/agents/" + encodeURIComponent(request.params.slug) + "/enable")
  );
  app.post<{ Params: { slug: string } }>("/api/v1/agents/:slug/disable", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/agents/" + encodeURIComponent(request.params.slug) + "/disable")
  );
  app.post<{ Params: { slug: string } }>("/api/v1/agents/:slug/runs", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/agents/" + encodeURIComponent(request.params.slug) + "/runs")
  );
  app.get<{ Params: { id: string } }>("/api/v1/agent-runs/:id", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/agent-runs/" + encodeURIComponent(request.params.id))
  );
  app.post("/api/v1/workforce/runs", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/workforce/runs")
  );
  app.get<{ Params: { id: string } }>("/api/v1/workforce/runs/:id", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/workforce/runs/" + encodeURIComponent(request.params.id))
  );
  app.post<{ Params: { id: string } }>("/api/v1/workforce/runs/:id/cancel", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/workforce/runs/" + encodeURIComponent(request.params.id) + "/cancel")
  );

  app.get("/api/v1/baemoo/conversations", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/baemoo/conversations")
  );
  app.post("/api/v1/baemoo/conversations", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/baemoo/conversations")
  );
  app.get<{ Params: { id: string } }>("/api/v1/baemoo/conversations/:id/messages", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/baemoo/conversations/" + encodeURIComponent(request.params.id) + "/messages")
  );
  app.post<{ Params: { id: string } }>("/api/v1/baemoo/conversations/:id/messages", { preHandler: requireBearerAuth }, async (request, reply) =>
    proxyArtifactHub(request, reply, "/api/baemoo/conversations/" + encodeURIComponent(request.params.id) + "/messages")
  );

  app.get("/health/live", async () => ({ status: "ok", service: "cgn-ai-center" }));

  app.get("/api/v1/workers/health", { preHandler: requireBearerAuth }, async (_request, reply) => {
    const configured = options.cloudWorkers?.urls ?? {};
    const entries = [
      ["CGNMeta", configured.meta],
      ["CGNFlow", configured.flow],
      ["CGNReel", configured.reel],
      ["Feline Universe", configured.feline]
    ] as const;
    const results = await Promise.all(entries.map(async ([name, configuredUrl]) => {
      if (!configuredUrl) return { name, configured: false, healthy: false, status: "not_configured" };
      let healthUrl: URL;
      try {
        const target = new URL(configuredUrl);
        if (!["http:", "https:"].includes(target.protocol) || target.username || target.password) {
          throw new Error("Unsupported worker URL");
        }
        target.pathname = target.pathname.replace(/\/jobs\/?$/, "/health");
        healthUrl = target;
      } catch {
        return { name, configured: true, healthy: false, status: "invalid_configuration" };
      }
      try {
        const response = await fetch(healthUrl, {
          method: "GET",
          redirect: "error",
          signal: AbortSignal.timeout(2500)
        });
        return { name, configured: true, healthy: response.ok, status: response.ok ? "healthy" : "unhealthy", http_status: response.status };
      } catch {
        return { name, configured: true, healthy: false, status: "unreachable" };
      }
    }));
    const configuredCount = results.filter((worker) => worker.configured).length;
    const healthyCount = results.filter((worker) => worker.healthy).length;
    return reply.send({
      status: configuredCount === results.length && healthyCount === results.length ? "healthy" : "degraded",
      configured_count: configuredCount,
      healthy_count: healthyCount,
      workers: results
    });
  });

  app.get("/api/v1/integrations/n8n/health", { preHandler: requireBearerAuth }, async (_request, reply) => {
    if (!options.n8nWebhookUrl) return reply.send({ configured: false, healthy: false, status: "not_configured" });
    let healthUrl: URL;
    try {
      const webhook = new URL(options.n8nWebhookUrl);
      if (!["http:", "https:"].includes(webhook.protocol) || webhook.username || webhook.password) throw new Error("Invalid n8n URL");
      healthUrl = new URL("/healthz", webhook.origin);
    } catch {
      return reply.send({ configured: true, healthy: false, status: "invalid_configuration" });
    }
    try {
      const response = await fetch(healthUrl, { method: "GET", redirect: "error", signal: AbortSignal.timeout(3000) });
      return reply.send({ configured: true, healthy: response.ok, status: response.ok ? "healthy" : "unhealthy", http_status: response.status });
    } catch {
      return reply.send({ configured: true, healthy: false, status: "unreachable" });
    }
  });
  app.get("/health", async (_request, reply) => {
    const { error } = await options.supabase.from("projects").select("id").limit(1);
    if (error) {
      return reply.code(503).send({ status: "unavailable", database: "unavailable" });
    }
    return { status: "ok", database: "ok" };
  });

  app.get("/api/v1/projects", { preHandler: requireBearerAuth }, async (_request, reply) => {
    const { data, error } = await options.supabase
      .from("projects")
      .select("id,slug,name,status,config")
      .order("slug");
    if (error) {
      requestLogError(reply, "Could not list projects", error);
      return reply.code(500).send({ error: "Could not list projects" });
    }
    return { projects: data ?? [] };
  });

  app.get<{ Querystring: { status?: string; limit?: string } }>(
    "/api/v1/jobs",
    { preHandler: requireBearerAuth },
    async (request, reply) => {
      const requestedLimit = Number(request.query.limit ?? 20);
      if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 100) {
        return reply.code(400).send({ error: "limit must be an integer from 1 to 100" });
      }
      const allowedStatuses = ["queued", "running", "succeeded", "failed", "dead_letter"];
      if (request.query.status && !allowedStatuses.includes(request.query.status)) {
        return reply.code(400).send({ error: "Invalid job status filter" });
      }
      let query = options.supabase
        .from("jobs")
        .select("id,project_id,job_type,idempotency_key,status,result,error_message,retry_count,created_at,updated_at,projects(slug,name)")
        .order("created_at", { ascending: false })
        .limit(requestedLimit);
      if (request.query.status) query = query.eq("status", request.query.status);
      const { data, error } = await query;
      if (error) {
        request.log.error({ err: error }, "Could not list jobs");
        return reply.code(500).send({ error: "Could not list jobs" });
      }
      return { jobs: data ?? [] };
    }
  );

  app.post("/api/v1/jobs", { preHandler: requireWriteAuth }, async (request, reply) => {
    const parsed = JobCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid job", details: parsed.error.flatten() });
    }
    const input = parsed.data;
    const { data: project, error: projectError } = await options.supabase
      .from("projects")
      .select("id,slug")
      .eq("slug", input.project_slug)
      .maybeSingle();
    if (projectError) {
      request.log.error({ err: projectError }, "Could not load project");
      return reply.code(500).send({ error: "Could not load project" });
    }
    if (!project) return reply.code(404).send({ error: "Project not found" });

    const { data: inserted, error: insertError } = await options.supabase
      .from("jobs")
      .insert({
        project_id: project.id,
        job_type: input.job_type,
        idempotency_key: input.idempotency_key,
        status: "queued",
        payload: input.payload,
        callback_url: input.callback_url ?? null
      })
      .select("id,status,idempotency_key,project_id,job_type,payload,callback_url")
      .maybeSingle();

    let job = inserted;
    if (insertError?.code === "23505") {
      const { data: existing, error: lookupError } = await options.supabase
        .from("jobs")
        .select("id,status,idempotency_key,project_id,job_type,payload,callback_url")
        .eq("idempotency_key", input.idempotency_key)
        .maybeSingle();
      if (lookupError) {
        request.log.error({ err: lookupError }, "Could not load idempotent job");
        return reply.code(500).send({ error: "Could not load existing job" });
      }
      if (!existing) return reply.code(500).send({ error: "Existing idempotent job was not found" });
      if (!matchesIdempotentJobRequest(existing, {
        project_id: project.id,
        job_type: input.job_type,
        payload: input.payload,
        callback_url: input.callback_url
      })) {
        return reply.code(409).send({
          error: "Idempotency key is already bound to a different project or job payload"
        });
      }
      job = existing;
    } else if (insertError) {
      request.log.error({ err: insertError }, "Could not create job");
      return reply.code(500).send({ error: "Could not create job" });
    }

    if (!job) return reply.code(500).send({ error: "Job was not created or found" });

    if (job.status === "queued") {
      const webhookPayload = JSON.stringify({
        job_id: job.id,
        project_id: job.project_id,
        project_slug: input.project_slug,
        job_type: input.job_type,
        idempotency_key: job.idempotency_key,
        payload: input.payload,
        callback_url: input.callback_url
      });
      let response: Response;
      try {
        response = await fetch(options.n8nWebhookUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-cgn-signature": signPayload(webhookPayload, options.n8nWebhookSecret)
          },
          body: webhookPayload,
          signal: AbortSignal.timeout(15_000)
        });
      } catch (error) {
        request.log.error({ err: error, jobId: job.id }, "n8n dispatch timed out or could not be reached");
        return reply.code(502).send({
          error: "Job was queued but n8n dispatch failed; retry with the same idempotency_key"
        });
      }
      if (!response.ok) {
        request.log.error({ statusCode: response.status, jobId: job.id }, "n8n dispatch failed");
        return reply.code(502).send({ error: "Job was queued but n8n dispatch failed; retry with the same idempotency_key" });
      }
    }

    if (inserted) {
      const { error: auditError } = await options.supabase.from("audit_logs").insert({
        project_id: project.id,
        actor: "base44",
        action: "job.queued",
        entity_type: "job",
        entity_id: job.id,
        details: { idempotency_key: job.idempotency_key, job_type: input.job_type }
      });
      if (auditError) request.log.error({ err: auditError, jobId: job.id }, "Could not write job audit log");
    }

    return reply.code(202).send({
      job_id: job.id,
      status: job.status,
      idempotency_key: job.idempotency_key
    });
  });

  app.post<{ Params: { id: string } }>(
    "/api/v1/jobs/:id/retry",
    { preHandler: requireWriteAuth },
    async (request, reply) => {
      const jobId = request.params.id;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
        return reply.code(400).send({ error: "Invalid job ID" });
      }
      const { data: current, error: lookupError } = await options.supabase
        .from("jobs")
        .select("id,project_id,job_type,idempotency_key,status,payload,callback_url,retry_count,projects(slug)")
        .eq("id", jobId)
        .maybeSingle();
      if (lookupError) {
        request.log.error({ err: lookupError, jobId }, "Could not load job for retry");
        return reply.code(500).send({ error: "Could not load job for retry" });
      }
      if (!current) return reply.code(404).send({ error: "Job not found" });
      if (current.status !== "failed" && current.status !== "dead_letter") {
        return reply.code(409).send({ error: "Only failed or dead-letter jobs can be retried" });
      }
      const projectRelation = current.projects as unknown as { slug?: string } | Array<{ slug?: string }> | null;
      const projectSlug = (Array.isArray(projectRelation) ? projectRelation[0] : projectRelation)?.slug;
      if (!projectSlug) return reply.code(409).send({ error: "Job project is unavailable; retry is blocked" });
      const previousRetryCount = Number(current.retry_count || 0);
      if (!Number.isInteger(previousRetryCount) || previousRetryCount < 0) {
        return reply.code(409).send({ error: "Job retry metadata is invalid; manual database review is required" });
      }
      if (previousRetryCount >= 10) {
        return reply.code(409).send({ error: "Manual retry limit reached (10); inspect the job before further action" });
      }
      const nextRetryCount = previousRetryCount + 1;
      const { data: queued, error: updateError } = await options.supabase
        .from("jobs")
        .update({ status: "queued", retry_count: nextRetryCount, error_message: null, result: null })
        .eq("id", jobId)
        .in("status", ["failed", "dead_letter"])
        .select("id,status,retry_count")
        .maybeSingle();
      if (updateError) {
        request.log.error({ err: updateError, jobId }, "Could not queue job retry");
        return reply.code(500).send({ error: "Could not queue job retry" });
      }
      if (!queued) return reply.code(409).send({ error: "Job status changed; refresh before retrying" });
      const webhookPayload = JSON.stringify({
        job_id: current.id,
        project_id: current.project_id,
        project_slug: projectSlug,
        job_type: current.job_type,
        idempotency_key: current.idempotency_key,
        payload: current.payload,
        callback_url: current.callback_url,
        retry_count: nextRetryCount
      });
      try {
        const response = await fetch(options.n8nWebhookUrl, {
          method: "POST",
          headers: { "content-type": "application/json", "x-cgn-signature": signPayload(webhookPayload, options.n8nWebhookSecret) },
          body: webhookPayload,
          signal: AbortSignal.timeout(15000),
          redirect: "error"
        });
        if (!response.ok) throw new Error("n8n returned HTTP " + response.status);
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 500) : "n8n dispatch failed";
        const { error: rollbackError } = await options.supabase.from("jobs")
          .update({ status: "failed", error_message: "Retry dispatch failed: " + message })
          .eq("id", jobId).eq("status", "queued");
        if (rollbackError) request.log.error({ err: rollbackError, jobId }, "Could not restore failed job after retry dispatch failure");
        request.log.error({ err: error, jobId }, "Could not dispatch retried job");
        return reply.code(502).send({ error: "Retry dispatch failed; job remains failed and can be retried again" });
      }
      const { error: auditError } = await options.supabase.from("audit_logs").insert({
        project_id: current.project_id,
        actor: request.cgnUser?.id || "operator",
        action: "job.retry_requested",
        entity_type: "job",
        entity_id: jobId,
        details: { retry_count: nextRetryCount, previous_status: current.status }
      });
      if (auditError) request.log.error({ err: auditError, jobId }, "Could not write retry audit log");
      return reply.code(202).send({ job_id: jobId, status: "queued", retry_count: nextRetryCount });
    }
  );

  app.get<{ Params: { id: string } }>(
    "/api/v1/jobs/:id",
    { preHandler: requireBearerAuth },
    async (request, reply) => {
      const { data, error } = await options.supabase
        .from("jobs")
        .select("id,project_id,job_type,idempotency_key,status,payload,result,error_message,retry_count,callback_url,created_at,updated_at")
        .eq("id", request.params.id)
        .maybeSingle();
      if (error) {
        request.log.error({ err: error, jobId: request.params.id }, "Could not load job");
        return reply.code(500).send({ error: "Could not load job" });
      }
      if (!data) return reply.code(404).send({ error: "Job not found" });
      return data;
    }
  );

  app.post("/api/v1/webhooks/job-callback", async (request, reply) => {
    if (!verifyWebhookSignature(
      request.rawBody,
      Array.isArray(request.headers["x-cgn-signature"])
        ? request.headers["x-cgn-signature"][0]
        : request.headers["x-cgn-signature"],
      options.webhookSecret
    )) {
      return reply.code(401).send({ error: "Invalid webhook signature" });
    }

    const parsed = JobCallbackSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid callback", details: parsed.error.flatten() });
    }

    const callback = parsed.data;
    const { data: job, error: jobError } = await options.supabase
      .from("jobs")
      .update({
        status: callback.status,
        result: callback.status === "succeeded" ? callback.result ?? {} : null,
        error_message: callback.status === "failed" ? callback.error_message : null
      })
      .eq("id", callback.job_id)
      .in("status", ["queued", "running"])
      .select("id,project_id")
      .maybeSingle();
    if (jobError) {
      request.log.error({ err: jobError, jobId: callback.job_id }, "Could not update job from callback");
      return reply.code(500).send({ error: "Could not update job" });
    }
    if (!job) {
      const { data: current, error: lookupError } = await options.supabase
        .from("jobs")
        .select("id,status")
        .eq("id", callback.job_id)
        .maybeSingle();
      if (lookupError) {
        request.log.error({ err: lookupError, jobId: callback.job_id }, "Could not verify callback replay");
        return reply.code(503).send({ error: "Could not verify callback state" });
      }
      if (!current) return reply.code(404).send({ error: "Job not found" });
      if (current.status === callback.status) {
        return reply.code(200).send({
          job_id: callback.job_id,
          status: current.status,
          already_applied: true
        });
      }
      return reply.code(409).send({
        error: "Job is already terminal; callback cannot change its outcome",
        job_id: callback.job_id,
        current_status: current.status
      });
    }

    const { error: auditError } = await options.supabase.from("audit_logs").insert({
      project_id: job.project_id,
      actor: "worker",
      action: `job.${callback.status}`,
      entity_type: "job",
      entity_id: job.id,
      details: {
        error_message: callback.error_message,
        result: callback.result
      }
    });
    if (auditError) {
      request.log.error({ err: auditError, jobId: job.id }, "Could not write callback audit log");
      return reply.code(500).send({ error: "Job updated but audit log write failed" });
    }

    if (callback.status === "failed" && options.lineChannelAccessToken && options.lineUserId) {
      const lineResponse = await fetch("https://api.line.me/v2/bot/message/push", {
        method: "POST",
        headers: {
          authorization: `Bearer ${options.lineChannelAccessToken}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          to: options.lineUserId,
          messages: [{ type: "text", text: `CGN job ${job.id} failed: ${callback.error_message}` }]
        })
      });
      if (!lineResponse.ok) {
        request.log.error({ statusCode: lineResponse.status, jobId: job.id }, "LINE notification failed");
        return reply.code(502).send({ error: "Job callback saved but LINE notification failed" });
      }
    }

    return { job_id: job.id, status: callback.status };
  });

  app.get<{ Querystring: { project_id?: string; key?: string; metadata?: string; limit?: string } }>(
    "/api/v1/artifacts",
    { preHandler: requireBearerAuth },
    async (request, reply) => {
      let metadataFilter: Record<string, unknown> | undefined;
      try {
        metadataFilter = parseMetadataFilter(request.query.metadata);
      } catch (error) {
        return reply.code(400).send({ error: (error as Error).message });
      }
      const requestedLimit = Number(request.query.limit ?? 50);
      if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 100) {
        return reply.code(400).send({ error: "limit must be an integer from 1 to 100" });
      }
      const { data, error } = await searchArtifacts(options.supabase, {
        projectId: request.query.project_id,
        key: request.query.key,
        metadata: metadataFilter,
        limit: requestedLimit
      });
      if (error) {
        request.log.error({ err: error }, "Could not search artifacts");
        return reply.code(500).send({ error: "Could not search artifacts" });
      }
      return { artifacts: data ?? [] };
    }
  );

  app.post("/api/v1/artifacts", { preHandler: requireWriteAuth }, async (request, reply) => {
    const parsed = ArtifactSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid artifact", details: parsed.error.flatten() });
    }
    const artifact = parsed.data;
    const { data, error } = await registerArtifact(options.supabase, artifact);
    if (error) {
      request.log.error({ err: error }, "Could not register versioned artifact");
      return reply.code(error.code === "23505" ? 409 : 500).send({ error: "Could not register artifact; retry if a concurrent version was created" });
    }
    return reply.code(201).send(data);
  });

  return app;
}

function requestLogError(
  reply: FastifyReply,
  message: string,
  error: unknown
): void {
  reply.request.log.error({ err: error }, message);
}

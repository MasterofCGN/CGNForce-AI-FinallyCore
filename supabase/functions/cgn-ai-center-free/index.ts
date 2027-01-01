import { canonical, isObject, isUuid, jobTypes, runJob, validJob, type JsonObject, type JobType } from "./logic.ts";

const base = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const webhook = Deno.env.get("CGN_FREE_EDGE_N8N_WEBHOOK_URL") ?? "";
const allowedOrigins = new Set([
  "https://masterofcgn.github.io", "https://localhost", "http://localhost", "capacitor://localhost"
]);
const encoder = new TextEncoder();

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

function headers(origin: string | null): Headers {
  const h = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "vary": "Origin" });
  if (origin && allowedOrigins.has(origin)) {
    h.set("access-control-allow-origin", origin);
    h.set("access-control-allow-methods", "GET, POST, OPTIONS");
    h.set("access-control-allow-headers", "authorization, apikey, content-type, x-cgn-signature");
  }
  return h;
}

function json(data: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(data), { status, headers: headers(origin) });
}

async function readBody(req: Request): Promise<string> {
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > 65536) throw new HttpError(413, "Request too large");
  const reader = req.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const item = await reader.read();
    if (item.done) break;
    size += item.value.length;
    if (size > 65536) { await reader.cancel(); throw new HttpError(413, "Request too large"); }
    chunks.push(item.value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { throw new HttpError(400, "Invalid UTF-8"); }
}

function parse(raw: string): JsonObject {
  try {
    const value: unknown = JSON.parse(raw);
    if (isObject(value)) return value;
  } catch { /* Return a bounded client error. */ }
  throw new HttpError(400, "Expected a JSON object");
}

async function db(table: string, query: Record<string, string>, init: RequestInit = {}): Promise<unknown> {
  const url = new URL(base + "/rest/v1/" + table);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const h = new Headers(init.headers);
  h.set("apikey", serviceKey);
  h.set("authorization", "Bearer " + serviceKey);
  h.set("content-type", "application/json");
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers: h, redirect: "error", signal: AbortSignal.timeout(8000) });
  } catch { throw new HttpError(503, "Database unavailable"); }
  if (!response.ok) throw new HttpError(503, "Database request failed");
  return await response.json();
}

async function rows(table: string, query: Record<string, string>): Promise<JsonObject[]> {
  const data = await db(table, query);
  if (!Array.isArray(data) || !data.every(isObject)) throw new HttpError(503, "Invalid database response");
  return data;
}

async function identity(req: Request, write: boolean): Promise<void> {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  if (!token || token === serviceKey) throw new HttpError(401, "User access token required");
  let response: Response;
  try {
    response = await fetch(base + "/auth/v1/user", {
      headers: { apikey: serviceKey, authorization: "Bearer " + token },
      redirect: "error", signal: AbortSignal.timeout(8000)
    });
  } catch { throw new HttpError(503, "Authentication unavailable"); }
  if (!response.ok) throw new HttpError(401, "Invalid user access token");
  const user: unknown = await response.json();
  const meta = isObject(user) && isObject(user.app_metadata) ? user.app_metadata : {};
  const roles = write ? ["owner", "admin", "editor"] : ["owner", "admin", "editor", "viewer"];
  if (typeof meta.role !== "string" || !roles.includes(meta.role)) throw new HttpError(403, "CGN role required");
}

async function signingKey(): Promise<CryptoKey> {
  const root = await crypto.subtle.importKey("raw", encoder.encode(serviceKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const derived = await crypto.subtle.sign("HMAC", root, encoder.encode("cgn-free-dispatch-v1"));
  return await crypto.subtle.importKey("raw", derived, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function sign(raw: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(), encoder.encode(raw)));
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

async function verify(raw: string, signature: string | null): Promise<boolean> {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], s => parseInt(s, 16));
  return await crypto.subtle.verify("HMAC", await signingKey(), bytes, encoder.encode(raw));
}

async function dispatch(raw: string, signature: string | null): Promise<JsonObject> {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature)) throw new HttpError(401, "Invalid dispatch signature");
  const input = parse(raw);
  if (!await verify(raw, signature)) {
    throw new HttpError(401, "Invalid dispatch signature");
  }
  if (typeof input.job_id !== "string" || !isUuid(input.job_id) ||
      typeof input.project_id !== "string" || !isUuid(input.project_id) ||
      typeof input.idempotency_key !== "string" || !validJob(input.job_type, input.payload)) {
    throw new HttpError(400, "Invalid dispatch envelope");
  }
  const found = await rows("jobs", { id: "eq." + input.job_id, select: "id,project_id,job_type,idempotency_key,payload,status,callback_url", limit: "1" });
  const job = found[0];
  if (!job || job.project_id !== input.project_id || job.job_type !== input.job_type ||
      job.idempotency_key !== input.idempotency_key || job.callback_url != null || canonical(job.payload) !== canonical(input.payload)) {
    throw new HttpError(409, "Dispatch does not match stored job");
  }
  if (job.status !== "queued") return { job_id: job.id, status: job.status };
  const result = runJob(input.job_type as JobType, input.payload as JsonObject, new Date().toISOString());
  const updated = await db("jobs", { id: "eq." + input.job_id, status: "eq.queued", select: "id,status" }, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ status: "succeeded", result, updated_at: new Date().toISOString() })
  });
  if (!Array.isArray(updated) || updated.length === 0) return { job_id: job.id, status: "already_claimed" };
  return { job_id: job.id, status: "succeeded" };
}

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get("origin");
  try {
    if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed" }, 403, origin);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
    if (!base || !serviceKey) throw new HttpError(503, "Service configuration unavailable");
    const pathname = new URL(req.url).pathname;
    const marker = "/cgn-ai-center-free";
    const pos = pathname.indexOf(marker);
    const path = pos < 0 ? "" : pathname.slice(pos + marker.length);
    if (req.method === "GET" && (path === "/health" || path === "/health/live")) {
      await rows("projects", { select: "id", limit: "1" });
      return json({ status: "ok", service: "cgn-ai-center-free", database: "ok", mode: "edge" }, 200, origin);
    }
    if (req.method === "POST" && path === "/api/v1/workers/dispatch") {
      return json(await dispatch(await readBody(req), req.headers.get("x-cgn-signature")), 200, origin);
    }
    if (req.method === "GET" && path === "/api/v1/projects") {
      await identity(req, false);
      return json({ projects: await rows("projects", { select: "id,slug,name,status", order: "slug.asc" }) }, 200, origin);
    }
    if (req.method === "GET" && path === "/api/v1/jobs") {
      await identity(req, false);
      const url = new URL(req.url);
      const limit = Number(url.searchParams.get("limit") ?? 20);
      const status = url.searchParams.get("status");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100 ||
          (status && !["queued", "running", "succeeded", "failed", "dead_letter"].includes(status))) {
        throw new HttpError(400, "Invalid filter");
      }
      const query: Record<string, string> = { select: "id,project_id,job_type,idempotency_key,status,result,error_message,created_at,updated_at", order: "created_at.desc", limit: String(limit) };
      if (status) query.status = "eq." + status;
      return json({ jobs: await rows("jobs", query) }, 200, origin);
    }
    if (req.method === "GET" && path.startsWith("/api/v1/jobs/")) {
      await identity(req, false);
      const id = path.slice("/api/v1/jobs/".length);
      if (!isUuid(id)) throw new HttpError(400, "Invalid job ID");
      const found = await rows("jobs", { id: "eq." + id, select: "id,project_id,job_type,idempotency_key,status,result,error_message,created_at,updated_at", limit: "1" });
      if (!found[0]) throw new HttpError(404, "Job not found");
      return json(found[0], 200, origin);
    }
    if (req.method === "POST" && path === "/api/v1/jobs") {
      await identity(req, true);
      const input = parse(await readBody(req));
      if (typeof input.project_slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.project_slug) ||
          input.project_slug.length > 100 || typeof input.idempotency_key !== "string" ||
          !/^[a-zA-Z0-9._:-]{1,200}$/.test(input.idempotency_key) ||
          !validJob(input.job_type, input.payload) || input.callback_url !== undefined) {
        throw new HttpError(400, "Invalid or unsupported free-mode job");
      }
      const projects = await rows("projects", { slug: "eq." + input.project_slug, select: "id,slug,status", limit: "1" });
      const project = projects[0];
      if (!project || project.status !== "active") throw new HttpError(404, "Active project not found");
      const inserted = await db("jobs", { on_conflict: "idempotency_key", select: "id,project_id,job_type,idempotency_key,payload,status,callback_url" }, {
        method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
        body: JSON.stringify({ project_id: project.id, job_type: input.job_type, idempotency_key: input.idempotency_key, payload: input.payload, status: "queued" })
      });
      if (!Array.isArray(inserted)) throw new HttpError(503, "Invalid database response");
      const job = isObject(inserted[0]) ? inserted[0] : (await rows("jobs", {
        idempotency_key: "eq." + input.idempotency_key, select: "id,project_id,job_type,idempotency_key,payload,status,callback_url", limit: "1"
      }))[0];
      if (!job || job.project_id !== project.id || job.job_type !== input.job_type || job.callback_url != null || canonical(job.payload) !== canonical(input.payload)) {
        throw new HttpError(409, "Idempotency key belongs to a different job");
      }
      if (job.status !== "queued") return json({ job_id: job.id, status: job.status }, 200, origin);
      const raw = JSON.stringify({ job_id: job.id, project_id: project.id, project_slug: project.slug,
        job_type: input.job_type, idempotency_key: input.idempotency_key, payload: input.payload });
      if (!webhook) throw new HttpError(503, "n8n Free Edge relay is not configured");
      let webhookTarget: URL;
      try { webhookTarget = new URL(webhook); }
      catch { throw new HttpError(503, "n8n Free Edge webhook URL is invalid"); }
      if (webhookTarget.protocol !== "https:" || webhookTarget.username || webhookTarget.password) {
        throw new HttpError(503, "n8n Free Edge webhook must use HTTPS");
      }
      try {
        const response = await fetch(webhookTarget, { method: "POST", redirect: "error", signal: AbortSignal.timeout(25000),
          headers: { "content-type": "application/json", "x-cgn-signature": await sign(raw) }, body: raw });
        if (!response.ok) throw new Error("Webhook rejected");
      } catch {
        return json({ job_id: job.id, status: "queued", error: "n8n Free Edge relay unavailable; retry with the same idempotency_key" }, 503, origin);
      }
      const current = await rows("jobs", { id: "eq." + job.id, select: "id,status", limit: "1" });
      return json({ job_id: job.id, status: current[0]?.status ?? "queued" }, 202, origin);
    }
    if (req.method === "GET" && path === "/api/v1/capabilities") {
      await identity(req, false);
      return json({ mode: "free-edge", job_types: jobTypes, media_workers: false }, 200, origin);
    }
    return json({ error: "Not found" }, 404, origin);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status, origin);
    return json({ error: "Internal service error" }, 500, origin);
  }
});

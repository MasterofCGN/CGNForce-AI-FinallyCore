import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { postJobCallback } from "./index.js";
import { SupabaseDurableWorkerStore, type DurableWorkerStore } from "./durable-store.js";

type JobCallback = { job_id: string; status: "succeeded" | "failed"; result?: Record<string, unknown>; error_message?: string };

export interface WorkerEnvelope {
  job_id: string;
  project_id?: string;
  project_slug?: string;
  job_type: string;
  idempotency_key?: string;
  payload: Record<string, unknown>;
  callback_url?: string | null;
}

interface StoredJob {
  envelope: WorkerEnvelope;
  phase: "queued" | "callback_pending";
  callback?: JobCallback;
  callback_attempts: number;
  created_at: string;
  updated_at: string;
}

export interface WorkerServiceOptions {
  serviceName: string;
  jobTypes: string[];
  processor: (job: WorkerEnvelope) => Promise<Record<string, unknown>>;
  readiness?: () => boolean;
  port?: number;
  pollMs?: number;
  dataDir?: string;
  durableStore?: DurableWorkerStore;
}

function sendJson(response: ServerResponse, status: number, body: Record<string, unknown>): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify(body));
}

function equalSecret(supplied: string, expected: string): boolean {
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 1_048_576) throw new Error("Request body exceeds 1 MB");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseEnvelope(value: unknown, allowedTypes: Set<string>): WorkerEnvelope {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("Job envelope must be a JSON object");
  }
  const item = value as Record<string, unknown>;
  if (typeof item.job_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.job_id)) {
    throw new TypeError("job_id must be a UUID");
  }
  if (typeof item.job_type !== "string" || !allowedTypes.has(item.job_type)) {
    throw new TypeError("job_type is not supported by this worker");
  }
  if (typeof item.payload !== "object" || item.payload === null || Array.isArray(item.payload)) {
    throw new TypeError("payload must be a JSON object");
  }
  return {
    job_id: item.job_id,
    project_id: typeof item.project_id === "string" ? item.project_id : undefined,
    project_slug: typeof item.project_slug === "string" ? item.project_slug : undefined,
    job_type: item.job_type,
    idempotency_key: typeof item.idempotency_key === "string" ? item.idempotency_key : undefined,
    payload: item.payload as Record<string, unknown>,
    callback_url: typeof item.callback_url === "string" ? item.callback_url : null
  };
}

async function atomicWrite(filePath: string, data: StoredJob): Promise<void> {
  const temporary = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(data), { encoding: "utf8", mode: 0o600, flag: "wx" });
  await rename(temporary, filePath);
}

export async function startWorkerService(options: WorkerServiceOptions): Promise<void> {
  const signature = process.env.CGN_WORKER_SIGNATURE?.trim() ?? "";
  const webhookSecret = process.env.CGN_WEBHOOK_SECRET?.trim() ?? "";
  if (signature.length < 24 || signature.startsWith("CHANGE_ME")) {
    throw new Error("CGN_WORKER_SIGNATURE must contain at least 24 private characters");
  }
  if (webhookSecret.length < 24 || webhookSecret.startsWith("CHANGE_ME")) {
    throw new Error("CGN_WEBHOOK_SECRET must contain at least 24 private characters");
  }
  const callbackUrl = process.env.CGN_CALLBACK_URL ??
    `${(process.env.CGN_AI_CENTER_URL ?? "http://cgn-ai-center:3000").replace(/\/$/, "")}/api/v1/webhooks/job-callback`;
  const parsedCallback = new URL(callbackUrl);
  if (!["http:", "https:"].includes(parsedCallback.protocol) || parsedCallback.username || parsedCallback.password) {
    throw new Error("CGN_CALLBACK_URL must be an HTTP(S) URL without embedded credentials");
  }

  const durableStore = options.durableStore ?? new SupabaseDurableWorkerStore(
    process.env.CGN_SUPABASE_URL ?? "",
    process.env.CGN_SUPABASE_SERVICE_ROLE_KEY ?? ""
  );
  const dataDir = path.resolve(options.dataDir ?? process.env.WORKER_DATA_DIR ?? "/data/queue");
  const queueDir = path.join(dataDir, "queued");
  const deadDir = path.join(dataDir, "dead-letter");
  const completedDir = path.join(dataDir, "completed");
  await mkdir(queueDir, { recursive: true, mode: 0o700 });
  await mkdir(deadDir, { recursive: true, mode: 0o700 });
  await mkdir(completedDir, { recursive: true, mode: 0o700 });
  const allowedTypes = new Set(options.jobTypes);
  const pollMs = options.pollMs ?? Number(process.env.CGN_WORKER_POLL_MS ?? 1000);
  if (!Number.isInteger(pollMs) || pollMs < 250 || pollMs > 15000) {
    throw new Error("CGN_WORKER_POLL_MS must be an integer from 250 to 15000");
  }

  let stopping = false;
  let processing = false;
  let completed = 0;
  let failed = 0;
  let lastError: string | null = null;

  const processQueue = async (): Promise<void> => {
    if (processing || stopping) return;
    processing = true;
    try {
      const names = (await readdir(queueDir)).filter((name) => name.endsWith(".json") && !name.endsWith(".dead.json"));
      names.sort();
      const name = names[0];
      if (!name) return;
      const filePath = path.join(queueDir, name);
      let job: StoredJob;
      try {
        job = JSON.parse(await readFile(filePath, "utf8")) as StoredJob;
      } catch (error) {
        const quarantine = path.join(deadDir, `${name}.corrupt-${Date.now()}`);
        await rename(filePath, quarantine).catch(() => undefined);
        failed += 1;
        lastError = error instanceof Error ? error.message : "Corrupt queue item";
        return;
      }

      if (job.phase === "queued") {
        const idempotencyKey = job.envelope.idempotency_key?.trim() || job.envelope.job_id;
        const claim = await durableStore.claim(job.envelope.job_id, idempotencyKey, options.serviceName);

        if (claim.outcome === "processing") {
          lastError = `Job ${job.envelope.job_id} is already claimed by another worker instance`;
          return;
        }
        if (claim.outcome === "manual_reconciliation") {
          lastError = `Job ${job.envelope.job_id} has an expired processing claim and requires operator reconciliation`;
          await rename(filePath, path.join(deadDir, `${job.envelope.job_id}.manual-reconciliation.json`));
          failed += 1;
          return;
        }
        if (claim.outcome === "conflict") {
          lastError = `Job ${job.envelope.job_id} conflicts with an existing idempotency record`;
          await rename(filePath, path.join(deadDir, `${job.envelope.job_id}.idempotency-conflict.json`));
          failed += 1;
          return;
        }

        if (claim.outcome === "completed") {
          job.callback = claim.callback as unknown as JobCallback;
        } else {
          try {
            const result = await options.processor(job.envelope);
            job.callback = { job_id: job.envelope.job_id, status: "succeeded", result };
          } catch (error) {
            const message = error instanceof Error ? error.message : "Worker processor failed";
            job.callback = { job_id: job.envelope.job_id, status: "failed", error_message: message.slice(0, 4000) };
            lastError = message.slice(0, 500);
          }
          await durableStore.complete(job.envelope.job_id, idempotencyKey, options.serviceName, job.callback);
        }
        job.phase = "callback_pending";
        job.updated_at = new Date().toISOString();
        await atomicWrite(filePath, job);
      }

      if (!job.callback) {
        lastError = "Queue item has no callback payload";
        await rename(filePath, path.join(deadDir, `${name}.invalid`));
        failed += 1;
        return;
      }

      try {
        await postJobCallback(callbackUrl, job.callback, webhookSecret);
        await writeFile(path.join(completedDir, `${job.envelope.job_id}.json`), JSON.stringify({
          job_id: job.envelope.job_id,
          status: job.callback.status,
          completed_at: new Date().toISOString()
        }), { encoding: "utf8", mode: 0o600 });
        await rm(filePath, { force: true });
        if (job.callback.status === "succeeded") completed += 1;
        else failed += 1;
        lastError = null;
      } catch (error) {
        job.callback_attempts += 1;
        job.updated_at = new Date().toISOString();
        lastError = error instanceof Error ? error.message.slice(0, 500) : "Callback delivery failed";
        if (job.callback_attempts >= 8) {
          await atomicWrite(filePath, job);
          await rename(filePath, path.join(deadDir, `${job.envelope.job_id}.json`));
          failed += 1;
        } else {
          await atomicWrite(filePath, job);
        }
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message.slice(0, 500) : "Worker queue error";
    } finally {
      processing = false;
    }
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (request.method === "GET" && url.pathname === "/health") {
      const queued = (await readdir(queueDir)).filter((name) => name.endsWith(".json")).length;
      const deadLetter = (await readdir(deadDir)).length;
      const completedStored = (await readdir(completedDir)).length;
      const configured = options.readiness?.() ?? true;
      return sendJson(response, configured ? 200 : 503, {
        service: options.serviceName,
        status: configured ? "ready" : "degraded",
        accepting_jobs: configured,
        queue_depth: queued,
        dead_letter_count: deadLetter,
        completed_since_start: completed,
        completed_dedup_records: completedStored,
        failed_since_start: failed,
        processing,
        last_error: lastError
      });
    }
    if (request.method === "POST" && url.pathname.startsWith("/dead-letter/") && url.pathname.endsWith("/replay")) {
      if (!equalSecret(String(request.headers["x-cgn-signature"] ?? ""), signature)) {
        return sendJson(response, 401, { error: "Invalid worker signature" });
      }
      const jobId = url.pathname.slice("/dead-letter/".length, -"/replay".length);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId)) {
        return sendJson(response, 400, { error: "job_id must be a UUID" });
      }
      const deadPath = path.join(deadDir, `${jobId}.json`);
      const queuePath = path.join(queueDir, `${jobId}.json`);
      try {
        const stored = JSON.parse(await readFile(deadPath, "utf8")) as StoredJob;
        stored.callback_attempts = 0;
        stored.updated_at = new Date().toISOString();
        await atomicWrite(queuePath, stored);
        await rm(deadPath, { force: true });
        void processQueue();
        return sendJson(response, 202, { job_id: jobId, status: "replay_queued" });
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        return sendJson(response, code === "ENOENT" ? 404 : 409, {
          error: code === "ENOENT" ? "Dead-letter job not found" : "Dead-letter job could not be replayed"
        });
      }
    }
    if (request.method !== "POST" || url.pathname !== "/jobs") {
      return sendJson(response, 404, { error: "Route not found" });
    }
    if (!equalSecret(String(request.headers["x-cgn-signature"] ?? ""), signature)) {
      return sendJson(response, 401, { error: "Invalid worker signature" });
    }
    if (!(options.readiness?.() ?? true)) {
      return sendJson(response, 503, { error: "Worker integrations are not configured" });
    }

    try {
      const body = await readBody(request);
      const envelope = parseEnvelope(JSON.parse(body) as unknown, allowedTypes);
      const filePath = path.join(queueDir, `${envelope.job_id}.json`);
      const completedPath = path.join(completedDir, `${envelope.job_id}.json`);
      const item: StoredJob = {
        envelope,
        phase: "queued",
        callback_attempts: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      try {
        await readFile(completedPath, "utf8");
        sendJson(response, 202, { job_id: envelope.job_id, status: "already_completed", duplicate_safe: true });
        return;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      try {
        await writeFile(filePath, JSON.stringify(item), { encoding: "utf8", mode: 0o600, flag: "wx" });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
      sendJson(response, 202, { job_id: envelope.job_id, status: "accepted", duplicate_safe: true });
      void processQueue();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid worker request";
      sendJson(response, 400, { error: message.slice(0, 500) });
    }
  });

  const port = options.port ?? Number(process.env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Worker PORT must be a valid TCP port");
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "0.0.0.0", resolve);
  });

  const timer = setInterval(() => void processQueue(), pollMs);
  const shutdown = (): void => {
    stopping = true;
    clearInterval(timer);
    server.close();
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  console.info(`${options.serviceName} worker listening on port ${port}; queue directory ${queueDir}`);
}

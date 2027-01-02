import { isDeepStrictEqual } from "node:util";
import type { FastifyInstance } from "fastify";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { verifyWebhookSignature } from "./security.js";

const envelopeSchema = z.object({
  job_id: z.string().uuid(),
  project_id: z.string().uuid(),
  project_slug: z.string().min(1).max(100),
  job_type: z.string().min(1).max(100),
  idempotency_key: z.string().min(1).max(500),
  payload: z.record(z.unknown()),
  callback_url: z.string().url().optional()
}).strict();

export type CloudEnvelope = z.infer<typeof envelopeSchema>;
export interface CloudWorkerConfig {
  signature: string;
  urls: {
    meta?: string;
    flow?: string;
    reel?: string;
    feline?: string;
  };
}

export function workerUrl(type: string, config: CloudWorkerConfig): string | undefined {
  const routes = new Map<string, string | undefined>([
    ["cgnmeta.sync_products", config.urls.meta],
    ["cgnmeta.create_affiliate_links", config.urls.meta],
    ["cgnmeta.draft_campaign", config.urls.meta],
    ["cgnflow.create_film", config.urls.flow],
    ["ai_image.generate", config.urls.flow],
    ["ai_image.edit", config.urls.flow],
    ["pet_transform.image", config.urls.flow],
    ["cgnreel.render_reel", config.urls.reel],
    ["feline.create_episode", config.urls.feline]
  ]);
  const value = routes.get(type);
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

export function matchesCloudJob(stored: {
  project_id: string;
  project_slug: string;
  job_type: string;
  idempotency_key: string;
  payload: unknown;
  callback_url: string | null;
}, envelope: CloudEnvelope): boolean {
  return stored.project_id === envelope.project_id &&
    stored.project_slug === envelope.project_slug &&
    stored.job_type === envelope.job_type &&
    stored.idempotency_key === envelope.idempotency_key &&
    isDeepStrictEqual(stored.payload, envelope.payload) &&
    (stored.callback_url ?? null) === (envelope.callback_url ?? null);
}

export function registerCloudDispatch(
  app: FastifyInstance,
  supabase: SupabaseClient,
  signingSecret: string,
  config: CloudWorkerConfig
): void {
  app.post("/api/v1/workers/dispatch", async (request, reply) => {
    const header = request.headers["x-cgn-signature"];
    const signature = Array.isArray(header) ? header[0] : header;
    if (signingSecret.length < 32 ||
        !verifyWebhookSignature(request.rawBody, signature, signingSecret)) {
      return reply.code(401).send({ error: "Invalid dispatch signature" });
    }
    const parsed = envelopeSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "Invalid dispatch envelope" });
    const envelope = parsed.data;
    const target = workerUrl(envelope.job_type, config);
    if (!target) return reply.code(422).send({ error: "Unsupported or unconfigured worker" });
    if (config.signature.length < 32) {
      return reply.code(503).send({ error: "Worker signing is not configured" });
    }

    const { data: job, error } = await supabase.from("jobs")
      .select("project_id,job_type,idempotency_key,payload,callback_url,status,projects!inner(slug)")
      .eq("id", envelope.job_id).maybeSingle();
    if (error) {
      request.log.error({ jobId: envelope.job_id }, "Could not load dispatch job");
      return reply.code(503).send({ error: "Job store unavailable" });
    }
    const projectRelation = job?.projects;
    const project = Array.isArray(projectRelation) ? projectRelation[0] : projectRelation;
    const storedJob = job && project
      ? { ...job, project_slug: project.slug }
      : null;
    if (!storedJob || !matchesCloudJob(storedJob, envelope)) {
      return reply.code(409).send({ error: "Dispatch does not match stored job" });
    }

    if (storedJob.status !== "queued") {
      return reply.code(200).send({ job_id: envelope.job_id, status: storedJob.status });
    }

    // The conditional UPDATE is the cross-instance mutex: only one request can
    // transition this job from queued to running and therefore contact the worker.
    const { data: claimed, error: claimError } = await supabase.from("jobs")
      .update({ status: "running" })
      .eq("id", envelope.job_id)
      .eq("status", "queued")
      .select("id")
      .maybeSingle();

    if (claimError) {
      request.log.error({ err: claimError, jobId: envelope.job_id }, "Could not atomically claim dispatch job");
      return reply.code(503).send({ error: "Could not claim job for dispatch" });
    }

    if (!claimed) {
      const { data: current, error: currentError } = await supabase.from("jobs")
        .select("status")
        .eq("id", envelope.job_id)
        .maybeSingle();
      if (currentError) {
        request.log.error({ err: currentError, jobId: envelope.job_id }, "Could not read dispatch state after lost claim");
        return reply.code(503).send({ error: "Could not verify dispatch state" });
      }
      if (!current) return reply.code(404).send({ error: "Job not found" });
      return reply.code(200).send({ job_id: envelope.job_id, status: current.status, already_claimed: true });
    }

    try {
      const response = await fetch(target, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          "content-type": "application/json",
          "x-cgn-signature": config.signature,
          "idempotency-key": envelope.idempotency_key,
          "x-cgn-job-id": envelope.job_id
        },
        body: request.rawBody.toString("utf8")
      });
      if (!response.ok) {
        request.log.warn({ jobId: envelope.job_id, status: response.status }, "Worker dispatch response was not successful; job remains running for reconciliation");
        return reply.code(502).send({
          error: "Worker dispatch outcome requires reconciliation; job remains running to prevent duplicate side effects",
          job_id: envelope.job_id,
          status: "running"
        });
      }
      return reply.code(202).send({ job_id: envelope.job_id, status: "running", accepted: true });
    } catch (error) {
      request.log.warn({ err: error, jobId: envelope.job_id }, "Worker dispatch outcome is unknown; job remains running for reconciliation");
      return reply.code(502).send({
        error: "Worker dispatch outcome is unknown; job remains running to prevent duplicate side effects",
        job_id: envelope.job_id,
        status: "running"
      });
    }
  });
}

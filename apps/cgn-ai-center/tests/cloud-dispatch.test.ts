import { describe, expect, it } from "vitest";
import { matchesCloudJob, workerUrl, type CloudEnvelope } from "../src/cloud-dispatch.js";
import { signWebhookBody, verifyWebhookSignature } from "../src/security.js";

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
    const secret = "a".repeat(32);
    const signature = signWebhookBody(body, secret);
    expect(verifyWebhookSignature(body, signature, secret)).toBe(true);
    expect(verifyWebhookSignature(body + " ", signature, secret)).toBe(false);
    expect(verifyWebhookSignature(body, signature, "b".repeat(32))).toBe(false);
    expect(verifyWebhookSignature(body, undefined, secret)).toBe(false);
  });
});

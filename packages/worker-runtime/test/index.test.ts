import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CallbackDeliveryError, runJob } from "../src/index.js";

const jobId = "00000000-0000-4000-8000-000000000001";
const callbackUrl = "http://127.0.0.1:3000/api/v1/webhooks/job-callback";
const webhookSecret = "unit-test-webhook-secret";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("worker callback lifecycle", () => {
  it("posts a signed succeeded callback after successful processing", async () => {
    const requests: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(input), init: init ?? {} });
      return new Response(null, { status: 200 });
    });

    const result = await runJob(
      jobId,
      { prompt: "render" },
      async (payload) => ({ output: payload.prompt }),
      { callbackUrl, webhookSecret }
    );

    expect(result).toEqual({ output: "render" });
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(callbackUrl);
    const body = String(requests[0].init.body);
    const headers = new Headers(requests[0].init.headers);
    expect(JSON.parse(body)).toEqual({
      job_id: jobId,
      status: "succeeded",
      result: { output: "render" }
    });
    expect(headers.get("x-cgn-signature")).toBe(
      createHmac("sha256", webhookSecret).update(body).digest("hex")
    );
  });

  it("posts a failed callback only when the processor itself throws", async () => {
    const requests: Array<{ body: string }> = [];
    vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ body: String(init?.body) });
      return new Response(null, { status: 202 });
    });

    const processorError = new Error("render engine unavailable");
    await expect(
      runJob(jobId, { prompt: "render" }, async () => {
        throw processorError;
      }, { callbackUrl, webhookSecret })
    ).rejects.toBe(processorError);

    expect(requests).toHaveLength(1);
    expect(JSON.parse(requests[0].body)).toEqual({
      job_id: jobId,
      status: "failed",
      error_message: "render engine unavailable"
    });
  });

  it("does not turn successful processing into a failed callback when delivery is rejected", async () => {
    const callbackStatuses: string[] = [];
    vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
      callbackStatuses.push(JSON.parse(String(init?.body)).status);
      return new Response(null, { status: 400 });
    });

    await expect(
      runJob(jobId, { prompt: "render" }, async () => ({ output: "complete" }), {
        callbackUrl,
        webhookSecret
      })
    ).rejects.toBeInstanceOf(CallbackDeliveryError);

    expect(callbackStatuses).toEqual(["succeeded"]);
  });
});

import { createHmac } from "node:crypto";
import type { JobCallback } from "@cgn/shared-types";

const CALLBACK_MAX_ATTEMPTS = 3;
const CALLBACK_TIMEOUT_MS = 10_000;
const CALLBACK_RETRY_BASE_MS = 250;
const RETRYABLE_HTTP_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

export class CallbackDeliveryError extends Error {
  constructor(callbackUrl: string, cause: unknown) {
    super(`Job callback could not be delivered to ${callbackUrl}`, { cause });
    this.name = "CallbackDeliveryError";
  }
}

function assertCallbackUrl(callbackUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(callbackUrl);
  } catch {
    throw new TypeError("callbackUrl must be an absolute HTTP or HTTPS URL");
  }
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username.length > 0 ||
    parsed.password.length > 0
  ) {
    throw new TypeError("callbackUrl must use HTTP(S) and must not contain URL credentials");
  }
}

export async function runJob<
  TPayload extends Record<string, unknown>,
  TResult extends Record<string, unknown>
>(
  jobId: string,
  payload: TPayload,
  processor: (payload: TPayload) => Promise<TResult>,
  options: {
    callbackUrl: string;
    webhookSecret: string;
  }
): Promise<TResult> {
  assertCallbackUrl(options.callbackUrl);

  let result: TResult;
  try {
    result = await processor(payload);
  } catch (processingError) {
    const message = processingError instanceof Error
      ? processingError.message
      : "Worker failed with a non-Error value";
    const callback: JobCallback = {
      job_id: jobId,
      status: "failed",
      error_message: message.slice(0, 4000)
    };

    try {
      await postJobCallback(options.callbackUrl, callback, options.webhookSecret);
    } catch (callbackError) {
      throw new AggregateError(
        [processingError, callbackError],
        "Worker processing failed and its failure callback could not be delivered"
      );
    }
    throw processingError;
  }

  const callback: JobCallback = {
    job_id: jobId,
    status: "succeeded",
    result
  };
  await postJobCallback(options.callbackUrl, callback, options.webhookSecret);
  return result;
}

export async function postJobCallback(
  callbackUrl: string,
  payload: JobCallback,
  secret: string
): Promise<void> {
  const body = JSON.stringify(payload);
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  let lastError: unknown = new Error("Callback request did not complete");

  for (let attempt = 1; attempt <= CALLBACK_MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(callbackUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-cgn-signature": signature
        },
        body,
        signal: AbortSignal.timeout(CALLBACK_TIMEOUT_MS)
      });

      if (response.ok) return;

      const responseError = new Error(`Job callback failed with HTTP ${response.status}`);
      if (!RETRYABLE_HTTP_STATUSES.has(response.status)) {
        throw new CallbackDeliveryError(callbackUrl, responseError);
      }
      lastError = responseError;
    } catch (error) {
      if (error instanceof CallbackDeliveryError) throw error;
      lastError = error;
    }

    if (attempt < CALLBACK_MAX_ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, CALLBACK_RETRY_BASE_MS * 2 ** (attempt - 1)));
    }
  }

  throw new CallbackDeliveryError(callbackUrl, lastError);
}

export { chatCompletion, chatJson, callApprovedJsonAdapter, editImageFile, generateImageFile, integrationConfigured, requestJson } from "./providers.js";
export { assertFfmpegAvailable, ensureMediaRoot, readMediaFile, renderVerticalReel, renderVerticalSlideshow, resolveMediaPath, runFfmpeg, writeMediaJson } from "./media.js";
export { startWorkerService, type WorkerEnvelope, type WorkerServiceOptions } from "./service.js";

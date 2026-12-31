import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { chatCompletion, chatJson, resolveMediaPath } from "../src/index.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("domain worker provider adapters", () => {
  it("calls the configured OpenAI-compatible chat endpoint and parses JSON output", async () => {
    vi.stubEnv("AI_PROVIDER_BASE_URL", "https://provider.example/v1");
    vi.stubEnv("AI_PROVIDER_API_KEY", "unit-test-token");
    vi.stubEnv("AI_PROVIDER_MODEL", "unit-test-model");
    const requests: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(input), init: init ?? {} });
      return Response.json({
        choices: [{ message: { content: "{\"headline\":\"Test campaign\"}" } }]
      });
    });

    const result = await chatJson<{ headline: string } & Record<string, unknown>>("Draft a campaign");
    expect(result.headline).toBe("Test campaign");
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe("https://provider.example/v1/chat/completions");
    expect(new Headers(requests[0].init.headers).get("authorization")).toBe("Bearer unit-test-token");
  });

  it("rejects insecure external provider endpoints", async () => {
    vi.stubEnv("AI_PROVIDER_BASE_URL", "http://provider.example/v1");
    vi.stubEnv("AI_PROVIDER_API_KEY", "unit-test-token");
    vi.stubEnv("AI_PROVIDER_MODEL", "unit-test-model");
    await expect(chatCompletion("hello")).rejects.toThrow("must use HTTPS");
  });

  it("rejects media paths outside the configured media root", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "cgn-worker-media-"));
    vi.stubEnv("WORKER_MEDIA_DIR", root);
    try {
      await expect(resolveMediaPath("../secrets.env")).rejects.toThrow("must stay inside WORKER_MEDIA_DIR");
      expect(await resolveMediaPath("incoming/clip.mp4")).toBe(path.join(root, "incoming", "clip.mp4"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

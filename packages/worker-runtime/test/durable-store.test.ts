import { afterEach, describe, expect, it, vi } from "vitest";
import { SupabaseDurableWorkerStore } from "../src/durable-store.js";

const url = "https://project.supabase.co";
const key = "service-role-key-with-more-than-thirty-two-characters";

afterEach(() => vi.unstubAllGlobals());

describe("SupabaseDurableWorkerStore", () => {
  it("rejects insecure remote endpoints and short credentials", () => {
    expect(() => new SupabaseDurableWorkerStore("http://project.supabase.co", key)).toThrow(/HTTPS/);
    expect(() => new SupabaseDurableWorkerStore(url, "short")).toThrow(/32 characters/);
  });

  it("sends a service-role authenticated atomic claim request", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("apikey")).toBe(key);
      expect(headers.get("authorization")).toBe(`Bearer ${key}`);
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({
        p_job_id: "00000000-0000-4000-8000-000000000001",
        p_idempotency_key: "idem-1",
        p_worker_name: "cgnflow-auto-gen"
      });
      return Response.json({ outcome: "claimed" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const store = new SupabaseDurableWorkerStore(url, key);
    await expect(store.claim(
      "00000000-0000-4000-8000-000000000001",
      "idem-1",
      "cgnflow-auto-gen"
    )).resolves.toEqual({ outcome: "claimed" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each([
    [{ outcome: "processing" }, { outcome: "processing" }],
    [{ outcome: "manual_reconciliation" }, { outcome: "manual_reconciliation" }],
    [{ outcome: "conflict" }, { outcome: "conflict" }],
    [{ outcome: "completed", callback: { job_id: "job", status: "succeeded", result: { ok: true } } },
      { outcome: "completed", callback: { job_id: "job", status: "succeeded", result: { ok: true } } }]
  ])("preserves the database claim outcome", async (response, expected) => {
    vi.stubGlobal("fetch", async () => Response.json(response));
    const store = new SupabaseDurableWorkerStore(url, key);
    await expect(store.claim("job", "idem", "worker")).resolves.toEqual(expected);
  });

  it("fails closed when the completion transaction is not committed", async () => {
    vi.stubGlobal("fetch", async () => Response.json(false));
    const store = new SupabaseDurableWorkerStore(url, key);
    await expect(store.complete("job", "idem", "worker", {
      job_id: "job",
      status: "succeeded",
      result: { ok: true }
    })).rejects.toThrow(/not committed/);
  });

  it("rejects an unsuccessful Supabase RPC response", async () => {
    vi.stubGlobal("fetch", async () => new Response("permission denied", { status: 403 }));
    const store = new SupabaseDurableWorkerStore(url, key);
    await expect(store.claim("job", "idem", "worker")).rejects.toThrow(/HTTP 403/);
  });
});

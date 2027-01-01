export type DurableClaim =
  | { outcome: "claimed" }
  | { outcome: "completed"; callback: Record<string, unknown> }
  | { outcome: "processing" | "manual_reconciliation" | "conflict" };

export interface DurableWorkerStore {
  claim(jobId: string, idempotencyKey: string, workerName: string): Promise<DurableClaim>;
  complete(
    jobId: string,
    idempotencyKey: string,
    workerName: string,
    callback: Record<string, unknown>
  ): Promise<void>;
}

export class SupabaseDurableWorkerStore implements DurableWorkerStore {
  private readonly endpoint: string;
  private readonly serviceRoleKey: string;

  constructor(url: string, serviceRoleKey: string) {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
      throw new TypeError("CGN_SUPABASE_URL must use HTTPS outside localhost");
    }
    if (serviceRoleKey.trim().length < 32) {
      throw new TypeError("CGN_SUPABASE_SERVICE_ROLE_KEY must contain at least 32 characters");
    }
    this.endpoint = parsed.toString().replace(/\/$/, "");
    this.serviceRoleKey = serviceRoleKey;
  }

  private async rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const response = await fetch(`${this.endpoint}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: {
        apikey: this.serviceRoleKey,
        authorization: `Bearer ${this.serviceRoleKey}`,
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new Error(`Supabase worker idempotency RPC ${name} failed with HTTP ${response.status}: ${detail}`);
    }
    return await response.json() as T;
  }

  async claim(jobId: string, idempotencyKey: string, workerName: string): Promise<DurableClaim> {
    const result = await this.rpc<{ outcome?: string; callback?: Record<string, unknown> }>(
      "cgn_claim_worker_job",
      {
        p_job_id: jobId,
        p_idempotency_key: idempotencyKey,
        p_worker_name: workerName
      }
    );
    if (result.outcome === "claimed") return { outcome: "claimed" };
    if (result.outcome === "completed" && result.callback && typeof result.callback === "object") {
      return { outcome: "completed", callback: result.callback };
    }
    if (
      result.outcome === "processing" ||
      result.outcome === "manual_reconciliation" ||
      result.outcome === "conflict"
    ) return { outcome: result.outcome };
    throw new Error("Supabase returned an invalid worker claim outcome");
  }

  async complete(
    jobId: string,
    idempotencyKey: string,
    workerName: string,
    callback: Record<string, unknown>
  ): Promise<void> {
    const completed = await this.rpc<boolean>("cgn_complete_worker_job", {
      p_job_id: jobId,
      p_idempotency_key: idempotencyKey,
      p_worker_name: workerName,
      p_callback_payload: callback
    });
    if (completed !== true) {
      throw new Error("Durable worker completion was not committed; manual reconciliation is required");
    }
  }
}

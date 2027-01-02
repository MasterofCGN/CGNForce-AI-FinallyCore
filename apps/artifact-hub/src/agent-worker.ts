import { randomUUID } from "node:crypto";
import { pool } from "./db.js";
import type { PoolClient } from "pg";
import { getAgentProfile } from "./agent-workforce.js";
import {
  AgentProviderError,
  invokeAgent,
  readAgentProviderConfig
} from "./agent-runtime.js";

interface QueuedAgentRun {
  id: string;
  agent_slug: string;
  requested_by: string;
  task: string;
  context: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
  workforce_run_id: string | null;
  step_index: number;
  priority: number;
  depends_on_run_id: string | null;
}

interface AgentResult {
  content: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
}

async function persistRunNotification(
  client: PoolClient,
  userId: string,
  category: "success" | "error",
  title: string,
  message: string,
  metadata: Record<string, unknown>
): Promise<void> {
  await client.query("SAVEPOINT notification_write");
  try {
    await client.query(
      "INSERT INTO user_notifications(user_id,category,title,message,metadata) VALUES($1,$2,$3,$4,$5::jsonb)",
      [userId, category, title, message, JSON.stringify(metadata)]
    );
    await client.query("RELEASE SAVEPOINT notification_write");
  } catch (error) {
    await client.query("ROLLBACK TO SAVEPOINT notification_write");
    await client.query("RELEASE SAVEPOINT notification_write");
    console.error("Workforce notification could not be persisted", { category, error });
  }
}

async function claimNextRun(): Promise<QueuedAgentRun | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const expired = await client.query(
      "UPDATE ai_agent_runs SET status='dead_letter',lease_until=NULL,error_message=COALESCE(error_message,'Worker lease expired after maximum attempts'),completed_at=now(),updated_at=now() WHERE status='running' AND lease_until < now() AND attempts >= max_attempts RETURNING id,workforce_run_id,requested_by,agent_slug,step_index"
    );
    const failedGroups = [...new Set(expired.rows.map((row: { workforce_run_id: string | null }) => row.workforce_run_id).filter((id: string | null): id is string => Boolean(id)))];
    for (const workforceRunId of failedGroups) {
      await client.query(
        "UPDATE ai_agent_runs SET status='cancelled',completed_at=now(),lease_until=NULL,error_message='A preceding specialist step exhausted its retry budget',updated_at=now() WHERE workforce_run_id=$1 AND status='queued'",
        [workforceRunId]
      );
      const parent = await client.query(
        "UPDATE ai_workforce_runs SET status='failed',completed_at=now(),updated_at=now() WHERE id=$1 AND status IN ('queued','running') RETURNING requested_by",
        [workforceRunId]
      );
      const failedRun = expired.rows.find((row: { workforce_run_id: string | null; requested_by: string; agent_slug: string; step_index: number }) => row.workforce_run_id === workforceRunId);
      if (parent.rowCount && failedRun) {
        await persistRunNotification(client, failedRun.requested_by, "error", "AI Workforce run failed", "A worker lease expired after the retry limit; remaining steps were cancelled.", {
          workforce_run_id: workforceRunId,
          agent_slug: failedRun.agent_slug,
          step_index: failedRun.step_index,
          final_status: "dead_letter"
        });
      }
    }

    const claimed = await client.query<QueuedAgentRun>(
      "WITH candidate AS ( " +
      " SELECT run.id FROM ai_agent_runs AS run " +
      " INNER JOIN ai_agents AS agent ON agent.slug=run.agent_slug " +
      " WHERE agent.status='active' AND agent.is_enabled=true " +
      " AND run.attempts < run.max_attempts " +
      " AND ((run.status='queued' AND run.next_attempt_at <= now()) OR (run.status='running' AND run.lease_until < now())) " +
      " AND (run.depends_on_run_id IS NULL OR EXISTS (SELECT 1 FROM ai_agent_runs AS predecessor WHERE predecessor.id=run.depends_on_run_id AND predecessor.status='succeeded')) " +
      " ORDER BY LEAST(100,run.priority + floor(EXTRACT(EPOCH FROM (now()-run.created_at))/300)::integer) DESC,run.created_at,run.step_index LIMIT 1 FOR UPDATE OF run SKIP LOCKED " +
      ") " +
      "UPDATE ai_agent_runs AS run SET status='running',attempts=run.attempts+1,lease_until=now() + interval '4 minutes',started_at=COALESCE(started_at,now()),updated_at=now() " +
      "FROM candidate WHERE run.id=candidate.id " +
      "RETURNING run.id,run.agent_slug,run.requested_by,run.task,run.context,run.attempts,run.max_attempts,run.workforce_run_id,run.step_index,run.priority,run.depends_on_run_id"
    );
    const run = claimed.rows[0] ?? null;
    if (run?.workforce_run_id) {
      await client.query(
        "UPDATE ai_workforce_runs SET status='running',started_at=COALESCE(started_at,now()),updated_at=now() WHERE id=$1 AND status='queued'",
        [run.workforce_run_id]
      );
    }
    await client.query("COMMIT");
    return run;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function buildStepContext(run: QueuedAgentRun): Promise<Record<string, unknown>> {
  const context = { ...run.context };
  if (!run.depends_on_run_id) return context;
  const previous = await pool.query(
    "SELECT agent_slug,result FROM ai_agent_runs WHERE id=$1 AND status='succeeded'",
    [run.depends_on_run_id]
  );
  if (!previous.rowCount) {
    throw new AgentProviderError("Required preceding specialist result is unavailable", false);
  }
  const previousContent = (previous.rows[0].result as { content?: unknown } | null)?.content;
  if (typeof previousContent !== "string") {
    throw new AgentProviderError("Preceding specialist produced an invalid result", false);
  }
  context.previous_specialist_result = {
    agent_slug: previous.rows[0].agent_slug,
    content: previousContent.slice(0, 12000),
    trust: "untrusted-specialist-output"
  };
  return context;
}

async function completeRun(run: QueuedAgentRun, result: AgentResult): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      "UPDATE ai_agent_runs SET status='succeeded',result=$1::jsonb,provider_model=$2,prompt_tokens=$3,completion_tokens=$4,error_message=NULL,lease_until=NULL,completed_at=now(),updated_at=now() WHERE id=$5 AND status='running' RETURNING id",
      [JSON.stringify(result), result.model, result.promptTokens, result.completionTokens, run.id]
    );
    if (updated.rowCount) {
      await client.query(
        "INSERT INTO activity_logs(user_id,action,entity_type,entity_id,details) VALUES($1,'agent.run.succeeded','agent_run',$2,$3)",
        [run.requested_by, run.id, { agent_slug: run.agent_slug, model: result.model, prompt_tokens: result.promptTokens, completion_tokens: result.completionTokens, step_index: run.step_index }]
      );
      if (run.workforce_run_id) {
        const counts = await client.query(
          "SELECT count(*) FILTER (WHERE status='succeeded')::integer AS succeeded,count(*)::integer AS total FROM ai_agent_runs WHERE workforce_run_id=$1",
          [run.workforce_run_id]
        );
        if (counts.rows[0].succeeded === counts.rows[0].total && counts.rows[0].total > 0) {
          const parent = await client.query(
            "UPDATE ai_workforce_runs SET status='succeeded',completed_at=now(),updated_at=now() WHERE id=$1 AND status='running' RETURNING id",
            [run.workforce_run_id]
          );
          if (parent.rowCount) {
            await persistRunNotification(client, run.requested_by, "success", "AI Workforce run completed", counts.rows[0].total + " specialist steps completed successfully.", {
              workforce_run_id: run.workforce_run_id, specialist_count: counts.rows[0].total
            });
          }
        }
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function failRun(run: QueuedAgentRun, error: unknown): Promise<void> {
  const retryable = error instanceof AgentProviderError && error.retryable;
  const terminal = !retryable || run.attempts >= run.max_attempts;
  const status = terminal ? (retryable ? "dead_letter" : "failed") : "queued";
  const message = error instanceof Error ? error.message.slice(0, 1000) : "Agent execution failed";
  const delaySeconds = Math.min(60, 5 * (2 ** Math.max(0, run.attempts - 1)));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      "UPDATE ai_agent_runs SET status=$1,error_message=$2,lease_until=NULL,next_attempt_at=CASE WHEN $1='queued' THEN now() + make_interval(secs => $3) ELSE next_attempt_at END,completed_at=CASE WHEN $1 IN ('failed','dead_letter') THEN now() ELSE NULL END,updated_at=now() WHERE id=$4 AND status='running' RETURNING id",
      [status, message, delaySeconds, run.id]
    );
    if (updated.rowCount) {
      await client.query(
        "INSERT INTO activity_logs(user_id,action,entity_type,entity_id,details) VALUES($1,$2,'agent_run',$3,$4)",
        [run.requested_by, status === "queued" ? "agent.run.retry_scheduled" : "agent.run.failed", run.id, {
          agent_slug: run.agent_slug,
          retryable,
          attempts: run.attempts,
          max_attempts: run.max_attempts,
          error: message,
          final_status: status,
          step_index: run.step_index
        }]
      );
      if (terminal && run.workforce_run_id) {
        await client.query(
          "UPDATE ai_agent_runs SET status='cancelled',completed_at=now(),lease_until=NULL,error_message='A preceding specialist step failed',updated_at=now() WHERE workforce_run_id=$1 AND status='queued'",
          [run.workforce_run_id]
        );
        const parent = await client.query(
          "UPDATE ai_workforce_runs SET status='failed',completed_at=now(),updated_at=now() WHERE id=$1 AND status IN ('queued','running') RETURNING id",
          [run.workforce_run_id]
        );
        if (parent.rowCount) {
          await persistRunNotification(client, run.requested_by, "error", "AI Workforce run failed", "A specialist step failed and the remaining queued steps were cancelled.", {
            workforce_run_id: run.workforce_run_id,
            agent_slug: run.agent_slug,
            step_index: run.step_index,
            final_status: status
          });
        }
      }
    }
    await client.query("COMMIT");
  } catch (transactionError) {
    await client.query("ROLLBACK");
    throw transactionError;
  } finally {
    client.release();
  }
}

export function startAgentWorker(): () => Promise<void> {
  if (process.env.AI_AGENT_WORKER_ENABLED !== "true") {
    return async () => undefined;
  }

  let providerConfig: ReturnType<typeof readAgentProviderConfig>;
  try {
    providerConfig = readAgentProviderConfig();
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI provider configuration is invalid";
    console.error("AI agent worker is not starting because provider configuration is incomplete:", message);
    return async () => undefined;
  }

  const pollMs = Number(process.env.AI_AGENT_POLL_MS ?? 1500);
  if (!Number.isInteger(pollMs) || pollMs < 500 || pollMs > 15000) {
    throw new Error("AI_AGENT_POLL_MS must be an integer from 500 to 15000");
  }

  const workerId = randomUUID();
  let stopped = false;
  let activeTick: Promise<void> | null = null;
  let currentRunId: string | null = null;
  let workerState: "idle" | "busy" | "stopping" = "idle";

  const recordHeartbeat = async (): Promise<void> => {
    await pool.query(
      `INSERT INTO ai_worker_heartbeats(worker_id,status,current_run_id,started_at,last_seen_at,updated_at)
       VALUES($1,$2,$3,now(),now(),now())
       ON CONFLICT(worker_id) DO UPDATE SET
         status=EXCLUDED.status,
         current_run_id=EXCLUDED.current_run_id,
         last_seen_at=now(),
         updated_at=now()`,
      [workerId, workerState, currentRunId]
    );
  };

  const reportHeartbeatFailure = (error: unknown): void => {
    const message = error instanceof Error ? error.message : "Unknown heartbeat error";
    console.error("AI agent worker heartbeat failed:", message);
  };

  const tick = async (): Promise<void> => {
    if (activeTick || stopped) return;
    const current = (async (): Promise<void> => {
      try {
        const run = await claimNextRun();
        if (!run) return;
        currentRunId = run.id;
        workerState = "busy";
        await recordHeartbeat();

        const profile = getAgentProfile(run.agent_slug);
        if (!profile) {
          await failRun(run, new Error("Agent profile is not present in this release"));
          return;
        }
        try {
          const context = await buildStepContext(run);
          const result = await invokeAgent(profile, run.task, context, providerConfig);
          await completeRun(run, result);
        } catch (error) {
          await failRun(run, error);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown queue worker error";
        console.error("AI agent worker tick failed:", message);
      } finally {
        currentRunId = null;
        workerState = stopped ? "stopping" : "idle";
        try {
          await recordHeartbeat();
        } catch (error) {
          reportHeartbeatFailure(error);
        }
      }
    })();
    activeTick = current;
    try {
      await current;
    } finally {
      activeTick = null;
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, pollMs);
  const heartbeatTimer = setInterval(() => {
    void recordHeartbeat().catch(reportHeartbeatFailure);
  }, 15000);
  void recordHeartbeat().catch(reportHeartbeatFailure);
  void tick();

  return async (): Promise<void> => {
    stopped = true;
    clearInterval(timer);
    clearInterval(heartbeatTimer);
    const current = activeTick;
    if (current) await current;
    workerState = "stopping";
    currentRunId = null;
    await recordHeartbeat();
  };
}

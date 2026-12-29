import { pool } from "./db.js";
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
}

async function claimNextRun(): Promise<QueuedAgentRun | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `UPDATE ai_agent_runs
       SET status='dead_letter',
           lease_until=NULL,
           error_message=COALESCE(error_message, 'Worker lease expired after maximum attempts'),
           completed_at=now(),
           updated_at=now()
       WHERE status='running'
         AND lease_until < now()
         AND attempts >= max_attempts`
    );
    const claimed = await client.query<QueuedAgentRun>(
      `WITH candidate AS (
         SELECT run.id
         FROM ai_agent_runs AS run
         INNER JOIN ai_agents AS agent ON agent.slug=run.agent_slug
         WHERE agent.status='active'
           AND agent.is_enabled=true
           AND run.attempts < run.max_attempts
           AND (
             (run.status='queued' AND run.next_attempt_at <= now())
             OR (run.status='running' AND run.lease_until < now())
           )
         ORDER BY run.created_at
         LIMIT 1
         FOR UPDATE OF run SKIP LOCKED
       )
       UPDATE ai_agent_runs AS run
       SET status='running',
           attempts=run.attempts+1,
           lease_until=now() + interval '4 minutes',
           started_at=COALESCE(run.started_at, now()),
           updated_at=now()
       FROM candidate
       WHERE run.id=candidate.id
       RETURNING run.id,run.agent_slug,run.requested_by,run.task,run.context,run.attempts,run.max_attempts`
    );
    await client.query("COMMIT");
    return claimed.rows[0] ?? null;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function completeRun(
  run: QueuedAgentRun,
  result: { content: string; model: string; promptTokens: number | null; completionTokens: number | null }
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE ai_agent_runs
       SET status='succeeded',
           result=$1::jsonb,
           provider_model=$2,
           prompt_tokens=$3,
           completion_tokens=$4,
           error_message=NULL,
           lease_until=NULL,
           completed_at=now(),
           updated_at=now()
       WHERE id=$5 AND status='running'
       RETURNING id`,
      [JSON.stringify(result), result.model, result.promptTokens, result.completionTokens, run.id]
    );
    if (updated.rowCount) {
      await client.query(
        "INSERT INTO activity_logs(user_id,action,entity_type,entity_id,details) VALUES($1,'agent.run.succeeded','agent_run',$2,$3)",
        [run.requested_by, run.id, { agent_slug: run.agent_slug, model: result.model, prompt_tokens: result.promptTokens, completion_tokens: result.completionTokens }]
      );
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
  const status = terminal
    ? (retryable ? "dead_letter" : "failed")
    : "queued";
  const message = error instanceof Error ? error.message.slice(0, 1000) : "Agent execution failed";
  const delaySeconds = Math.min(60, 5 * (2 ** Math.max(0, run.attempts - 1)));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE ai_agent_runs
       SET status=$1,
           error_message=$2,
           lease_until=NULL,
           next_attempt_at=CASE WHEN $1='queued' THEN now() + make_interval(secs => $3) ELSE next_attempt_at END,
           completed_at=CASE WHEN $1 IN ('failed','dead_letter') THEN now() ELSE NULL END,
           updated_at=now()
       WHERE id=$4 AND status='running'
       RETURNING id`,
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
          final_status: status
        }]
      );
    }
    await client.query("COMMIT");
  } catch (transactionError) {
    await client.query("ROLLBACK");
    throw transactionError;
  } finally {
    client.release();
  }
}

export function startAgentWorker(): () => void {
  if (process.env.AI_AGENT_WORKER_ENABLED !== "true") {
    return () => undefined;
  }
  const providerConfig = readAgentProviderConfig();
  const pollMs = Number(process.env.AI_AGENT_POLL_MS ?? 1500);
  if (!Number.isInteger(pollMs) || pollMs < 500 || pollMs > 15000) {
    throw new Error("AI_AGENT_POLL_MS must be an integer from 500 to 15000");
  }

  let busy = false;
  let stopped = false;
  const tick = async (): Promise<void> => {
    if (busy || stopped) return;
    busy = true;
    try {
      const run = await claimNextRun();
      if (run) {
        const profile = getAgentProfile(run.agent_slug);
        if (!profile) {
          await failRun(run, new Error("Agent profile is not present in this release"));
        } else {
          try {
            const result = await invokeAgent(profile, run.task, run.context, providerConfig);
            await completeRun(run, result);
          } catch (error) {
            await failRun(run, error);
          }
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown queue worker error";
      console.error("AI agent worker tick failed:", message);
    } finally {
      busy = false;
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, pollMs);
  void tick();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

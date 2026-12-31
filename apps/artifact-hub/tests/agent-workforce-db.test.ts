import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const databaseUrl = process.env.DATABASE_URL;
const integrationSuite = describe.skipIf(!databaseUrl);

integrationSuite("Artifact Hub workforce PostgreSQL schema", () => {
  let database: typeof import("../src/db.js") | undefined;
  let ownerId = "";
  const createdWorkflowIds: string[] = [];
  const heartbeatIds: string[] = [];

  beforeAll(async () => {
    if (!process.env.ADMIN_EMAIL) process.env.ADMIN_EMAIL = "cgn-workforce-ci@example.test";
    if (!process.env.ADMIN_PASSWORD) process.env.ADMIN_PASSWORD = "cgn-workforce-ci-password-12";
    database = await import("../src/db.js");
    await database.initDb();
    const owner = await database.pool.query(
      "SELECT id FROM users WHERE email=$1",
      [process.env.ADMIN_EMAIL.toLowerCase()]
    );
    expect(owner.rowCount).toBe(1);
    ownerId = owner.rows[0].id;
  }, 30000);

  afterAll(async () => {
    if (database) {
      for (const workflowId of createdWorkflowIds) {
        await database.pool.query("DELETE FROM ai_workforce_runs WHERE id=$1", [workflowId]);
      }
      for (const workerId of heartbeatIds) {
        await database.pool.query("DELETE FROM ai_worker_heartbeats WHERE worker_id=$1", [workerId]);
      }
      await database.pool.end();
    }
  });

  it("creates the one-time nonce store for internal HMAC replay prevention", async () => {
    const result = await database!.pool.query(
      "SELECT to_regclass('public.internal_auth_nonces') AS relation"
    );
    expect(result.rows[0].relation).toBe("internal_auth_nonces");
  });

  it("stores live worker heartbeats and active run references", async () => {
    const workerId = randomUUID();
    heartbeatIds.push(workerId);
    const inserted = await database!.pool.query(
      "INSERT INTO ai_worker_heartbeats(worker_id,status,current_run_id) VALUES($1,'idle',NULL) RETURNING worker_id,status,last_seen_at",
      [workerId]
    );
    expect(inserted.rowCount).toBe(1);
    expect(inserted.rows[0].worker_id).toBe(workerId);
    expect(inserted.rows[0].status).toBe("idle");

    const updated = await database!.pool.query(
      "UPDATE ai_worker_heartbeats SET status='busy',last_seen_at=now(),updated_at=now() WHERE worker_id=$1 RETURNING status",
      [workerId]
    );
    expect(updated.rows[0].status).toBe("busy");
  });

  it("seeds all nineteen Distinguished specialists disabled by default", async () => {
    const result = await database.pool.query(
      "SELECT count(*)::integer AS total,count(*) FILTER (WHERE seniority='distinguished')::integer AS distinguished,count(*) FILTER (WHERE status='ready' AND is_enabled=false)::integer AS disabled FROM ai_agents"
    );
    expect(result.rows[0]).toEqual({
      total: 19,
      distinguished: 19,
      disabled: 19
    });
  });

  it("creates a sequential team and blocks downstream steps until predecessor success", async () => {
    const workflowId = randomUUID();
    createdWorkflowIds.push(workflowId);
    const idempotencyKey = "ci-workforce-" + workflowId;
    const requestHash = "a".repeat(64);
    const parent = await database.pool.query(
      "INSERT INTO ai_workforce_runs(id,requested_by,idempotency_key,request_hash,task,context,requested_tags,planned_agents,status) VALUES($1,$2,$3,$4,$5,'{}'::jsonb,ARRAY['backend','qa'],2,'queued') RETURNING id",
      [workflowId, ownerId, idempotencyKey, requestHash, "Verify sequential specialist dependencies"]
    );
    expect(parent.rowCount).toBe(1);

    const firstId = randomUUID();
    const secondId = randomUUID();
    const first = await database.pool.query(
      "INSERT INTO ai_agent_runs(id,workforce_run_id,step_index,depends_on_run_id,agent_slug,requested_by,idempotency_key,request_hash,task,context,status) VALUES($1,$2,0,NULL,'backend-data-engineering',$3,$4,$5,$6,'{}'::jsonb,'queued') RETURNING id",
      [firstId, workflowId, ownerId, "wf:" + workflowId + ":0", "b".repeat(64), "Inspect backend schema dependencies"]
    );
    const second = await database.pool.query(
      "INSERT INTO ai_agent_runs(id,workforce_run_id,step_index,depends_on_run_id,agent_slug,requested_by,idempotency_key,request_hash,task,context,status) VALUES($1,$2,1,$3,'qa-sdet',$4,$5,$6,$7,'{}'::jsonb,'queued') RETURNING id",
      [secondId, workflowId, firstId, ownerId, "wf:" + workflowId + ":1", "c".repeat(64), "Verify backend schema changes"]
    );
    expect(first.rowCount).toBe(1);
    expect(second.rowCount).toBe(1);

    const blocked = await database.pool.query(
      "SELECT run.id FROM ai_agent_runs AS run WHERE run.id=$1 AND run.status='queued' AND EXISTS (SELECT 1 FROM ai_agent_runs AS predecessor WHERE predecessor.id=run.depends_on_run_id AND predecessor.status='succeeded')",
      [secondId]
    );
    expect(blocked.rowCount).toBe(0);

    await database.pool.query(
      "UPDATE ai_agent_runs SET status='succeeded',result=$1::jsonb,completed_at=now() WHERE id=$2",
      [JSON.stringify({ content: "Backend schema review passed." }), firstId]
    );
    const released = await database.pool.query(
      "SELECT run.id,predecessor.result->>'content' AS previous_result FROM ai_agent_runs AS run INNER JOIN ai_agent_runs AS predecessor ON predecessor.id=run.depends_on_run_id WHERE run.id=$1 AND run.status='queued' AND predecessor.status='succeeded'",
      [secondId]
    );
    expect(released.rowCount).toBe(1);
    expect(released.rows[0].previous_result).toBe("Backend schema review passed.");
  });

  it("rejects a duplicate requester idempotency key", async () => {
    const workflowId = randomUUID();
    createdWorkflowIds.push(workflowId);
    const key = "ci-idempotency-" + workflowId;
    const values = [workflowId, ownerId, key, "d".repeat(64), "Verify idempotency uniqueness"];
    await database.pool.query(
      "INSERT INTO ai_workforce_runs(id,requested_by,idempotency_key,request_hash,task,planned_agents,status) VALUES($1,$2,$3,$4,$5,1,'queued')",
      values
    );
    await expect(database.pool.query(
      "INSERT INTO ai_workforce_runs(requested_by,idempotency_key,request_hash,task,planned_agents,status) VALUES($1,$2,$3,$4,1,'queued')",
      [ownerId, key, "e".repeat(64), "Try to reuse the same requester key"]
    )).rejects.toMatchObject({ code: "23505" });
  });
});

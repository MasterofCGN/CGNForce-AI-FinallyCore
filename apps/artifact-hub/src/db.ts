import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { AGENT_CATALOG } from "./agent-workforce.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

export const pool = new Pool({
  connectionString: databaseUrl,
  max: Number(process.env.ARTIFACT_DB_POOL_MAX ?? 10),
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
  statement_timeout: 15_000,
  query_timeout: 20_000,
  application_name: "cgn-artifact-hub"
});

pool.on("error", (error) => {
  console.error("Artifact Hub PostgreSQL pool error", error);
});

export async function initDb(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('cgn-artifact-hub-schema-v1'))");
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'viewer'
          CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      ALTER TABLE users ADD COLUMN IF NOT EXISTS supabase_subject UUID;
      CREATE UNIQUE INDEX IF NOT EXISTS users_supabase_subject_idx
        ON users(supabase_subject) WHERE supabase_subject IS NOT NULL;

      CREATE TABLE IF NOT EXISTS internal_auth_nonces (
        nonce UUID PRIMARY KEY,
        expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS internal_auth_nonces_expiry_idx
        ON internal_auth_nonces(expires_at);

      CREATE TABLE IF NOT EXISTS mirin_action_approvals (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        action_digest CHAR(64) NOT NULL,
        action_type TEXT NOT NULL CHECK (length(action_type) BETWEEN 2 AND 100),
        target TEXT NOT NULL CHECK (length(target) BETWEEN 1 AND 240),
        environment TEXT NOT NULL CHECK (environment IN ('development','staging','production')),
        payload JSONB NOT NULL DEFAULT '{}'::jsonb,
        risk_tier TEXT NOT NULL CHECK (risk_tier IN ('L3')),
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','expired')),
        requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        reviewed_by UUID REFERENCES users(id) ON DELETE RESTRICT,
        review_note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 minutes'),
        reviewed_at TIMESTAMPTZ
      );
      ALTER TABLE mirin_action_approvals
        DROP CONSTRAINT IF EXISTS mirin_action_approvals_action_digest_requested_by_key;
      CREATE UNIQUE INDEX IF NOT EXISTS mirin_action_approvals_pending_digest_idx
        ON mirin_action_approvals(action_digest, requested_by)
        WHERE status = 'pending';
      CREATE INDEX IF NOT EXISTS mirin_action_approvals_queue_idx
        ON mirin_action_approvals(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS mirin_action_approvals_requester_idx
        ON mirin_action_approvals(requested_by, created_at DESC);

      CREATE TABLE IF NOT EXISTS artifacts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        slug TEXT NOT NULL,
        type TEXT NOT NULL
          CHECK (type IN ('agent', 'skill', 'prompt', 'workflow', 'model', 'tool', 'knowledge', 'template', 'output', 'shared')),
        description TEXT NOT NULL DEFAULT '',
        content JSONB NOT NULL DEFAULT '{}'::jsonb,
        tags TEXT[] NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft', 'ready', 'active', 'archived')),
        is_enabled BOOLEAN NOT NULL DEFAULT true,
        version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
        owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      ALTER TABLE artifacts
        ADD COLUMN IF NOT EXISTS is_enabled BOOLEAN NOT NULL DEFAULT true;

      CREATE INDEX IF NOT EXISTS artifacts_type_idx ON artifacts(type);
      CREATE INDEX IF NOT EXISTS artifacts_status_enabled_idx ON artifacts(status, is_enabled);
      CREATE INDEX IF NOT EXISTS artifacts_slug_idx ON artifacts(slug);
      CREATE INDEX IF NOT EXISTS artifacts_updated_at_idx ON artifacts(updated_at DESC);
      CREATE INDEX IF NOT EXISTS artifacts_search_idx
        ON artifacts USING GIN(to_tsvector('simple', name || ' ' || coalesce(description, '')));

      CREATE TABLE IF NOT EXISTS artifact_versions (
        id BIGSERIAL PRIMARY KEY,
        artifact_id UUID NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
        version INTEGER NOT NULL CHECK (version > 0),
        snapshot JSONB NOT NULL,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (artifact_id, version)
      );

      CREATE TABLE IF NOT EXISTS activity_logs (
        id BIGSERIAL PRIMARY KEY,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        action TEXT NOT NULL,
        entity_type TEXT,
        entity_id TEXT,
        details JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS activity_logs_created_at_idx ON activity_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS user_notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK (category IN ('info','success','warning','error')),
        title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
        message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 2000),
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        read_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '90 days')
      );
      CREATE INDEX IF NOT EXISTS user_notifications_user_created_idx
        ON user_notifications(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS user_notifications_unread_idx
        ON user_notifications(user_id, created_at DESC) WHERE read_at IS NULL;
      CREATE INDEX IF NOT EXISTS user_notifications_expiry_idx
        ON user_notifications(expires_at);

      CREATE TABLE IF NOT EXISTS ai_agents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        discipline TEXT NOT NULL,
        seniority TEXT NOT NULL CHECK (seniority = 'distinguished'),
        manifest JSONB NOT NULL,
        status TEXT NOT NULL DEFAULT 'ready'
          CHECK (status IN ('draft', 'ready', 'active', 'archived')),
        is_enabled BOOLEAN NOT NULL DEFAULT false,
        version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS ai_agents_status_enabled_idx
        ON ai_agents(status, is_enabled);
      CREATE INDEX IF NOT EXISTS ai_agents_discipline_idx
        ON ai_agents(discipline);

      CREATE TABLE IF NOT EXISTS ai_workforce_runs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 160),
        request_hash TEXT NOT NULL CHECK (length(request_hash) = 64),
        task TEXT NOT NULL CHECK (length(task) BETWEEN 8 AND 20000),
        context JSONB NOT NULL DEFAULT '{}'::jsonb,
        requested_tags TEXT[] NOT NULL DEFAULT '{}',
        planned_agents INTEGER NOT NULL CHECK (planned_agents BETWEEN 1 AND 5),
        status TEXT NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
        priority INTEGER NOT NULL DEFAULT 50 CHECK (priority BETWEEN 0 AND 100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (requested_by, idempotency_key)
      );
      CREATE INDEX IF NOT EXISTS ai_workforce_runs_owner_created_idx
        ON ai_workforce_runs(requested_by, created_at DESC);
      CREATE INDEX IF NOT EXISTS ai_workforce_runs_status_created_idx
        ON ai_workforce_runs(status, created_at);

      CREATE TABLE IF NOT EXISTS ai_agent_runs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        workforce_run_id UUID REFERENCES ai_workforce_runs(id) ON DELETE CASCADE,
        step_index INTEGER NOT NULL DEFAULT 0 CHECK (step_index >= 0),
        depends_on_run_id UUID REFERENCES ai_agent_runs(id) ON DELETE SET NULL,
        agent_slug TEXT NOT NULL REFERENCES ai_agents(slug) ON DELETE RESTRICT,
        requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 160),
        request_hash TEXT NOT NULL CHECK (length(request_hash) = 64),
        task TEXT NOT NULL CHECK (length(task) BETWEEN 8 AND 20000),
        context JSONB NOT NULL DEFAULT '{}'::jsonb,
        status TEXT NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'dead_letter', 'cancelled')),
        priority INTEGER NOT NULL DEFAULT 50 CHECK (priority BETWEEN 0 AND 100),
        attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
        max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
        next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        lease_until TIMESTAMPTZ,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        result JSONB,
        provider_model TEXT,
        prompt_tokens INTEGER CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
        completion_tokens INTEGER CHECK (completion_tokens IS NULL OR completion_tokens >= 0),
        error_message TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (requested_by, idempotency_key)
      );
      ALTER TABLE ai_workforce_runs ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 50 CHECK (priority BETWEEN 0 AND 100);
      ALTER TABLE ai_agent_runs ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 50 CHECK (priority BETWEEN 0 AND 100);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_queue_idx
        ON ai_agent_runs(status, next_attempt_at, priority DESC, created_at);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_priority_queue_idx
        ON ai_agent_runs(status, priority DESC, next_attempt_at, created_at, step_index);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_agent_created_idx
        ON ai_agent_runs(agent_slug, created_at DESC);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_owner_created_idx
        ON ai_agent_runs(requested_by, created_at DESC);
      ALTER TABLE ai_agent_runs
        ADD COLUMN IF NOT EXISTS workforce_run_id UUID REFERENCES ai_workforce_runs(id) ON DELETE CASCADE;
      ALTER TABLE ai_agent_runs
        ADD COLUMN IF NOT EXISTS step_index INTEGER NOT NULL DEFAULT 0 CHECK (step_index >= 0);
      ALTER TABLE ai_agent_runs
        ADD COLUMN IF NOT EXISTS depends_on_run_id UUID REFERENCES ai_agent_runs(id) ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS ai_agent_runs_workforce_order_idx
        ON ai_agent_runs(workforce_run_id, step_index);

      CREATE TABLE IF NOT EXISTS ai_worker_heartbeats (
        worker_id UUID PRIMARY KEY,
        status TEXT NOT NULL CHECK (status IN ('idle', 'busy', 'stopping')),
        current_run_id UUID REFERENCES ai_agent_runs(id) ON DELETE SET NULL,
        started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS ai_worker_heartbeats_last_seen_idx
        ON ai_worker_heartbeats(last_seen_at DESC);

      CREATE TABLE IF NOT EXISTS baemoo_conversations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL DEFAULT 'New conversation' CHECK (length(title) BETWEEN 1 AND 120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS baemoo_conversations_owner_updated_idx
        ON baemoo_conversations(user_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS baemoo_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        conversation_id UUID NOT NULL REFERENCES baemoo_conversations(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 50000),
        provider_model TEXT,
        prompt_tokens INTEGER CHECK (prompt_tokens IS NULL OR prompt_tokens >= 0),
        completion_tokens INTEGER CHECK (completion_tokens IS NULL OR completion_tokens >= 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS baemoo_messages_conversation_created_idx
        ON baemoo_messages(conversation_id, created_at);
    `);

    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password || password.length < 12) {
      throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) are required");
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      "INSERT INTO users(email, password_hash, role) VALUES($1, $2, 'owner') ON CONFLICT (email) DO NOTHING",
      [email, passwordHash]
    );

    for (const agent of AGENT_CATALOG) {
      await client.query(
        `INSERT INTO ai_agents(slug,name,discipline,seniority,manifest,status,is_enabled,version)
         VALUES($1,$2,$3,$4,$5::jsonb,'ready',false,1)
         ON CONFLICT(slug) DO UPDATE SET
           name=EXCLUDED.name,
           discipline=EXCLUDED.discipline,
           seniority=EXCLUDED.seniority,
           version=CASE
             WHEN ai_agents.manifest IS DISTINCT FROM EXCLUDED.manifest THEN ai_agents.version + 1
             ELSE ai_agents.version
           END,
           manifest=EXCLUDED.manifest,
           updated_at=now()`,
        [agent.slug, agent.name, agent.discipline, agent.seniority, JSON.stringify(agent)]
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

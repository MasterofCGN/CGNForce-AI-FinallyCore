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

      CREATE TABLE IF NOT EXISTS ai_agent_runs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        agent_slug TEXT NOT NULL REFERENCES ai_agents(slug) ON DELETE RESTRICT,
        requested_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 160),
        request_hash TEXT NOT NULL CHECK (length(request_hash) = 64),
        task TEXT NOT NULL CHECK (length(task) BETWEEN 8 AND 20000),
        context JSONB NOT NULL DEFAULT '{}'::jsonb,
        status TEXT NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'dead_letter', 'cancelled')),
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
      CREATE INDEX IF NOT EXISTS ai_agent_runs_queue_idx
        ON ai_agent_runs(status, next_attempt_at, created_at);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_agent_created_idx
        ON ai_agent_runs(agent_slug, created_at DESC);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_owner_created_idx
        ON ai_agent_runs(requested_by, created_at DESC);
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
),
        task TEXT NOT NULL CHECK (length(task) BETWEEN 8 AND 20000),
        context JSONB NOT NULL DEFAULT '{}'::jsonb,
        status TEXT NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'dead_letter', 'cancelled')),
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
      CREATE INDEX IF NOT EXISTS ai_agent_runs_queue_idx
        ON ai_agent_runs(status, next_attempt_at, created_at);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_agent_created_idx
        ON ai_agent_runs(agent_slug, created_at DESC);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_owner_created_idx
        ON ai_agent_runs(requested_by, created_at DESC);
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
),
        task TEXT NOT NULL CHECK (length(task) BETWEEN 8 AND 20000),
        context JSONB NOT NULL DEFAULT '{}'::jsonb,
        status TEXT NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'dead_letter', 'cancelled')),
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
      CREATE INDEX IF NOT EXISTS ai_agent_runs_queue_idx
        ON ai_agent_runs(status, next_attempt_at, created_at);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_agent_created_idx
        ON ai_agent_runs(agent_slug, created_at DESC);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_owner_created_idx
        ON ai_agent_runs(requested_by, created_at DESC);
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
),
        task TEXT NOT NULL CHECK (length(task) BETWEEN 8 AND 20000),
        context JSONB NOT NULL DEFAULT '{}'::jsonb,
        status TEXT NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'dead_letter', 'cancelled')),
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
      CREATE INDEX IF NOT EXISTS ai_agent_runs_queue_idx
        ON ai_agent_runs(status, next_attempt_at, created_at);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_agent_created_idx
        ON ai_agent_runs(agent_slug, created_at DESC);
      CREATE INDEX IF NOT EXISTS ai_agent_runs_owner_created_idx
        ON ai_agent_runs(requested_by, created_at DESC);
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

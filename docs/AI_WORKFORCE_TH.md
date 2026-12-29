# CGNForce Modular AI Workforce

## เป้าหมายและรูปแบบการทำงาน

CGNForce มี Specialist AI Workforce แบบ Modular แต่ละ Agent มีขอบเขตความเชี่ยวชาญ, system instruction, competencies, input/output contract, quality gate, autonomy boundary และ handoff targets เป็นของตนเอง ไม่มี Agent ใดเป็นผู้บังคับบัญชาของทุกงาน และไม่มีการบังคับให้ทุกคำสั่งต้องผ่าน Chief Agent ตัวเดียว

## สายงานผู้เชี่ยวชาญ 16 บทบาท

ทุกบทบาทกำหนดระดับ Distinguished และ Principal-practitioner standard

1. Product & Systems Architecture — ข้อกำหนด, domain boundary, architecture decision และ acceptance criteria
2. Application Security & Identity — threat model, authentication, authorization, secrets และ secure SDLC
3. Backend & Data Engineering — API, PostgreSQL/Supabase, schema, transactions, queue และ migration
4. AI/ML & Media Pipeline — model/provider adapters, multimodal inference, FFmpeg และ media quality
5. LLMOps & Model Serving — model gateway, quotas, telemetry, retries, circuit breaker และ token/cost accounting
6. RAG & Knowledge Engineering — ingestion, chunking, embedding, hybrid retrieval, ACL และ provenance
7. Prompt & Conversation Engineering — versioned instructions, structured output, conversation flow และ prompt regression
8. Frontend & Design Systems — React/TypeScript, design tokens, responsive UX และ accessibility
9. QA Automation & SDET — unit/integration/E2E, contract, performance, resilience และ release evidence
10. DevOps & Release Engineering — reproducible builds, CI/CD, SBOM, signing, EXE/APK และ rollback
11. SRE & Observability — SLI/SLO, logs, traces, metrics, incident response และ disaster recovery
12. Integrations & OAuth — consent, scopes, token lifecycle, provider adapter, webhook และ reconciliation
13. Windows & Android Platform QA — installers, Electron, PyInstaller, Gradle, ADB และ real-device matrix
14. Data Governance & Privacy — classification, minimization, retention, deletion, lineage และ vendor review
15. AI Evaluation & Red Team — eval sets, prompt injection, hallucination, adversarial tests และ release scorecard
16. Technical Writing & Support — versioned docs, operator runbooks, troubleshooting และ developer experience

## Architecture

- apps/artifact-hub/src/agent-workforce.ts: Specialist manifest catalog, prompt instructions, task capabilities and deterministic routing.
- apps/artifact-hub/src/agent-runtime.ts: OpenAI-compatible provider adapter, server-side credential handling, timeout, response validation and input safeguards.
- apps/artifact-hub/src/agent-worker.ts: durable PostgreSQL queue consumer, lease recovery, retry policy and run lifecycle.
- apps/artifact-hub/src/db.ts: creates ai_agents and ai_agent_runs tables, then idempotently seeds all specialist manifests.
- apps/artifact-hub/src/server.ts: authenticated registry, route planning, activation, enqueue and run-status APIs.
- apps/artifact-hub/tests: registry, routing and provider-boundary unit tests.

Manifest updates increment version only when profile content changes. Seed operations preserve admin-controlled status and is_enabled values.

## APIs

ทุก endpoint ใช้ Authorization: Bearer <Artifact Hub JWT>

### Registry
- GET /api/agents — list specialist roles, version, state and enable status.
- GET /api/agents/:slug — read the full profile and system instruction.
- POST /api/agents/route — plan a non-hierarchical specialist team. Requires owner/admin/editor.

Example routing request:

    {
      "task": "Review JWT authentication, RBAC and API secret rotation",
      "tags": ["security", "iam"],
      "max_agents": 4
    }

Routing returns capability-scored candidates and reasons. If no specialist matches, requiresHumanTriage is true. The routing API itself does not invoke a model.

### Activation and execution
- POST /api/agents/:slug/enable — owner/admin only. Requires AI_AGENT_WORKER_ENABLED=true and valid provider settings.
- POST /api/agents/:slug/disable — owner/admin only. Disables future runs and cancels queued runs. Already-running inference is allowed to finish.
- POST /api/agents/:slug/runs — owner/admin/editor. Queues a text-only specialist inference.
- GET /api/agent-runs/:id — reads run state; owner/admin can inspect all runs, other roles can inspect only their own.

Run request:

    {
      "task": "Review the API error handling and propose a safe improvement",
      "context": {
        "repository": "CGNForce-AI-FinallyCore",
        "scope": ["Artifact Hub", "API validation"]
      },
      "idempotency_key": "review-api-errors-2026-12-30-001"
    }

A new run returns HTTP 202 with run_id. Repeating the same user idempotency key and request returns the existing run; reusing that key for different content returns HTTP 409.

### Run states

queued → running → succeeded

Retryable provider/network failures return to queued with bounded backoff. Permanent failures become failed. Exhausting the configured attempt count becomes dead_letter. Disabling an agent cancels queued runs. Run metadata records model, token usage, attempts and timestamps.

## Provider configuration

The provider endpoint and key are server-side only. Add these to the private .env file; never commit real credentials. Set AI_PROVIDER_DATA_APPROVED=true only after the data owner approves sending the selected task/context classification to that provider. The default is false and activation fails closed until the approval flag is set:

    AI_AGENT_WORKER_ENABLED=true
    AI_PROVIDER_BASE_URL=https://api.openai.com/v1
    AI_PROVIDER_API_KEY=YOUR_PRIVATE_PROVIDER_KEY
    AI_PROVIDER_MODEL=YOUR_APPROVED_MODEL
    AI_PROVIDER_DATA_APPROVED=true
    AI_AGENT_DAILY_RUN_LIMIT=50
    AI_AGENT_TIMEOUT_MS=90000
    AI_AGENT_MAX_OUTPUT_TOKENS=3000
    AI_AGENT_POLL_MS=1500

Then rebuild/restart Artifact Hub. The default in .env.example is AI_AGENT_WORKER_ENABLED=false and blank provider key/model, so the runtime stays off until deliberately configured. Production provider URLs must use HTTPS. The configured provider must implement the OpenAI-compatible chat/completions endpoint.

## Runtime and safety controls

- Queue persistence: PostgreSQL ai_agent_runs; multiple workers may claim work safely with FOR UPDATE SKIP LOCKED.
- Idempotency: unique (requested_by, idempotency_key) plus a SHA-256 request fingerprint.
- Fair-use bound: maximum five queued/running runs per user and a configurable per-user rolling 24-hour run cap (default 50, AI_AGENT_DAILY_RUN_LIMIT).
- Retry: three total attempts; retryable HTTP/network errors use bounded exponential backoff.
- Timeout: default 90 seconds; worker lease: two minutes.
- Input bounds: task 8–20,000 characters; context at most 50,000 serialized characters, 8 nesting levels, and 100 items per array.
- Secret safeguards: credential-like context keys and common API/private-key patterns in task text are rejected.
- Tools: no function-calling or tool definitions are sent to the provider. Agents return text recommendations/drafts only; they cannot edit repository files, deploy, publish, purchase or mutate production systems.
- Audit: activation, deactivation, queue, completion, retries and failures are recorded in activity_logs.
- Provider privacy: task/context are sent to the configured external model endpoint. Do not submit personal data, customer secrets or regulated material unless that provider has been approved for the data classification.

## Rollout and verification

From the repository root:

    npm ci
    npm run build
    npm run typecheck
    npm test
    docker compose config --quiet
    docker compose up -d --build

Artifact Hub bootstraps the new tables and seeds manifests within its existing initDb transaction. After the service is healthy, authenticate and call GET /api/agents. Enable only the roles approved for the configured provider and data classification.

## Current completion boundary

This phase provides 16 specialist definitions, persistent registry, routing planner, secured run APIs, durable queue, OpenAI-compatible text inference, retries, audit logging and tests. It is not yet a general-purpose autonomous multi-agent tool system: there is no tool sandbox, automatic agent-to-agent delegation, browser/repository executor, human approval workflow for external side effects, per-tenant cost budget or production publishing connector. Those require separate design, credentials, security review and end-to-end release gates.

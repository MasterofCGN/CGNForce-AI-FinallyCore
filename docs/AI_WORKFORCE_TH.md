# CGNForce Modular AI Workforce

## Product and architecture intent

CGNForce uses a modular specialist workforce. Each specialist owns a bounded discipline, versioned system instruction, inputs, deliverables, quality gates and handoff contract. The design deliberately avoids a central pyramid in which every task must pass through one chief agent. Specialist selection is capability-scored; a team workflow is a bounded sequential chain whose intermediate outputs are treated as untrusted data.

The workforce includes 16 core discipline specialists plus three project roles that are executable through the same governed runtime (19 total profiles):

1. Product & Systems Architecture — requirements, domain boundaries, ADRs and acceptance criteria.
2. Application Security & Identity — threat model, authentication, authorization, secrets and secure SDLC.
3. Backend & Data Engineering — APIs, PostgreSQL/Supabase, schema, transactions, queue and migrations.
4. AI/ML & Media Pipeline — multimodal model adapters, image/video/audio processing, FFmpeg and media quality.
5. LLMOps & Model Serving — model gateway, provider selection, quota, tracing, retries and token/cost telemetry.
6. RAG & Knowledge Engineering — ingestion, chunking, embeddings, hybrid retrieval, ACL and provenance.
7. Prompt & Conversation Engineering — prompt versioning, structured output, conversation flows and regression.
8. Frontend & Design Systems — component architecture, design tokens, responsive UX and accessibility.
9. QA Automation & SDET — test strategy, unit/integration/E2E, contract, performance and resilience tests.
10. DevOps & Release Engineering — reproducible builds, CI/CD, SBOM, signing, EXE/APK and rollback.
11. SRE & Observability — SLI/SLO, logs, traces, metrics, incident response and disaster recovery.
12. Integrations & OAuth — consent, scopes, token lifecycle, adapters, webhooks and reconciliation.
13. Windows & Android Platform QA — installers, Electron, PyInstaller, Gradle, ADB and real-device matrix.
14. Data Governance & Privacy — classification, minimization, retention, deletion, lineage and vendor review.
15. AI Evaluation & Red Team — eval datasets, prompt injection, hallucination, adversarial testing and release scorecards.
16. Technical Writing & Support — versioned docs, runbooks, troubleshooting and developer experience.

### Additional project roles

17. Mirin — Chief of Staff: intake, P0/P1/P2 triage, work decomposition, peer-specialist coordination and consolidated reporting.
18. Chief Analyst Engineer: source-led deep research, data analysis, strategy, architecture decisions and technical audit.
19. Fullbuild Promax Agent: end-to-end production engineering, design systems, verification, CI and release planning.

These three profiles are part of the same `AGENT_CATALOG` and are seeded into `ai_agents` like the original 16. They remain disabled by default and can be enabled only after provider setup, data approval and authorized administrator action.

## Source of truth and free-tier runtime

- GitHub repository is the versioned source of truth for specialist manifests, system instructions, routing metadata, tests and release history. Do not create or maintain AI agents in Base44.
- Artifact Hub PostgreSQL is the operational registry and durable run ledger; idempotent seed keeps the database aligned with versioned manifests while preserving operator enable/disable state.
- The current catalog contains 19 profiles in `apps/artifact-hub/src/agent-workforce.ts`: 16 core discipline specialists plus Mirin Chief of Staff, Chief Analyst Engineer and Fullbuild Promax Agent. It is not a Base44-hosted agent fleet. All roles remain disabled until an administrator explicitly enables them.
- Cloudflare Workers AI is the preferred no-cost inference entry point for low-volume evaluation: it provides 10,000 Neurons/day on the Free plan, subject to model eligibility and per-model limits. The existing OpenAI-compatible adapter can call it by setting `AI_PROVIDER_BASE_URL` to `https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1`, `AI_PROVIDER_API_KEY` to a server-side API token, and `AI_PROVIDER_MODEL` to an available model ID. No Cloudflare credential belongs in Git or browser code.
- Supabase Free is the optional managed Postgres/Auth/Object Storage tier: currently 500 MB database, 1 GB file storage and 5 GB egress; free projects can pause after a week of low activity. It is not a guaranteed always-on production tier. The existing Artifact Hub schema uses PostgreSQL and can be pointed to a managed Postgres connection only after migration/connection tests.
- Cloudflare Workers + D1 are an alternative for a future edge-native gateway/registry, but this repository's current Express/PostgreSQL runtime is not a Cloudflare Worker deployment. Do not claim it is deployed there without a separate adapter and E2E verification.

## Implementation map

- apps/artifact-hub/src/agent-workforce.ts — specialist manifest catalog, role instructions, capability scoring and sequential plan contract.
- apps/artifact-hub/src/agent-runtime.ts — OpenAI-compatible Chat Completions adapter, provider config, data approval, input validation and bounded response parsing.
- apps/artifact-hub/src/agent-worker.ts — persistent queue consumer, dependency-aware claiming, untrusted-result handoff, retry/dead-letter and graceful drain.
- apps/artifact-hub/src/db.ts — ai_agents, ai_workforce_runs and ai_agent_runs schemas plus idempotent manifest seeding.
- apps/artifact-hub/src/server.ts — secured registry, enable/disable, single-agent runs, team runs, status and cancellation APIs.
- apps/artifact-hub/tests — catalog, routing, sequential dependency, secret detection and provider boundary tests.

Registry manifests are stored as JSONB. Seeding is idempotent, increments the version if the manifest changes and preserves admin-controlled enabled/status values. New specialist records start ready and disabled.

## API security

All endpoints below require Artifact Hub Bearer JWT authentication. Role requirements are stated per endpoint. User identity and role are taken from the verified token, never from request body fields.

### Specialist registry and routing

- GET /api/workforce/status — authenticated; reports registry readiness, worker state, provider configuration, provider data approval and active specialist counts.
- GET /api/agents — owner, admin, editor or viewer; lists the specialist catalogue and enable state.
- GET /api/agents/:slug — authenticated; returns the specialist manifest and system instruction.
- POST /api/agents/route — owner, admin or editor; returns a deterministic capability-scored plan only. It does not invoke the model or enqueue work.

Routing request:

    {
      "task": "Review JWT authentication, RBAC and API secret rotation",
      "tags": ["security", "iam"],
      "max_agents": 8
    }

The router evaluates up to all 19 profiles, returns matching roles with reasons and deliverables, and reports human triage when no capability matches.

### Explicit activation

- POST /api/agents/:slug/enable — owner/admin only. Requires AI_AGENT_WORKER_ENABLED=true, valid provider credentials and explicit provider data-processing approval.
- POST /api/agents/:slug/disable — owner/admin only. Cancels queued runs for the specialist and any dependent team workflow; a provider request already in flight is allowed to finish, but the cancelled parent workflow cannot proceed to later specialists.

No specialist is automatically enabled by routing.

### Single-specialist execution

- POST /api/agents/:slug/runs — owner/admin/editor. Requires the specialist to be active and enabled. Returns HTTP 202 with a run identifier.
- GET /api/agent-runs/:id — owner/admin or the requesting user.

### Sequential specialist team execution

- POST /api/workforce/runs — owner/admin/editor. Selects matching enabled specialists, creates one parent workflow and queues one child run per specialist in dependency order.
- GET /api/workforce/runs/:id — owner/admin or the requesting user. Returns parent state and ordered specialist steps.
- POST /api/workforce/runs/:id/cancel — owner/admin or the requesting user with an eligible role. Cancels queued steps. A currently executing provider request is not forcibly interrupted.

Team request:

    {
      "task": "Review the API authentication design and propose a hardened implementation",
      "context": {
        "repository": "CGNForce-AI-FinallyCore",
        "scope": ["Artifact Hub", "API security"]
      },
      "tags": ["security", "iam", "backend"],
      "max_agents": 4,
      "idempotency_key": "security-review-2026-12-30-001"
    }

The server filters the capability-ranked list to agents explicitly in active/enabled state. If none are active, it returns HTTP 409 and does not auto-enable any role. If no role matches the requested capability, it returns HTTP 422 and requests human triage.

The server constructs a sequential dependency graph. Step 0 has no predecessor; step N may be claimed only after step N-1 has succeeded. Each specialist receives the original task/context and a bounded excerpt of the immediately preceding specialist's result. Previous model output is marked untrusted. A failed or exhausted step cancels downstream queued steps and marks the parent failed. The parent becomes succeeded only after every child step succeeds.

Repeated requests with the same requester, idempotency key and payload return the existing workflow; reuse of that key with a different payload returns HTTP 409. Team workflows contain at most five specialists per request.

## Provider configuration

The browser Command Deck uses its existing Supabase user access token. CGN AI Center validates that token with Supabase, then signs the internal request to Artifact Hub with a shared HMAC-SHA256 secret, body hash, timestamp and one-time nonce. Artifact Hub verifies the signature, enforces a 60-second clock window, stores nonce IDs for replay prevention and maps the verified Supabase subject to its RBAC user record. The shared secret is server-to-server only and must never be placed in browser configuration.

Generate the shared internal secret once on the deployment host:

    openssl rand -hex 32

Copy that value into CGN_INTERNAL_AUTH_SECRET in the private .env file used by both cgn-ai-center and artifact-hub. Do not commit the generated value. The initial Artifact Hub owner account is mapped to Supabase when the email matches the seeded ARTIFACT_ADMIN_EMAIL; existing database roles are preserved. Other new Supabase users default to viewer unless a trusted administrator assigns a valid role in Supabase app_metadata.role or promotes the corresponding Artifact Hub user through the approved admin process. Never use user_metadata for authorization roles.

Provider credentials stay server-side in the private .env file and must never be committed:

    AI_AGENT_WORKER_ENABLED=false
    AI_PROVIDER_BASE_URL=https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1
    AI_PROVIDER_API_KEY=
    AI_PROVIDER_MODEL=
    AI_AGENT_MODEL_OVERRIDES_JSON={}
    AI_PROVIDER_DATA_APPROVED=false
    AI_AGENT_DAILY_RUN_LIMIT=50
    AI_AGENT_TIMEOUT_MS=90000
    AI_AGENT_MAX_OUTPUT_TOKENS=3000
    AI_AGENT_POLL_MS=1500

To activate Cloudflare Workers AI, the operator must set the Cloudflare account-scoped AI API base URL, a token with Workers AI invocation permission, and an available model ID. The existing OpenAI-compatible adapter appends `/chat/completions` to this base URL. The operator must set a valid API key and model, set AI_PROVIDER_DATA_APPROVED=true only after the data owner approves sending the selected data classification to that provider, set AI_AGENT_WORKER_ENABLED=true, then rebuild/restart Artifact Hub. Production provider URLs must use HTTPS and implement the OpenAI-compatible chat/completions endpoint. Optional AI_AGENT_MODEL_OVERRIDES_JSON maps known specialist slugs to provider model identifiers; all overrides use the same server-side provider endpoint and credential. The default configuration is fail-closed with the worker disabled and no provider key/model.

## Queue, quotas and reliability

- Queue persistence: PostgreSQL ai_agent_runs; team metadata and parent status live in ai_workforce_runs.
- Multi-worker claim: PostgreSQL row locks with SKIP LOCKED and predecessor-success gating.
- Idempotency: unique requester/key constraints plus SHA-256 request fingerprints.
- Per-user concurrency: maximum five queued/running child runs.
- Per-user rolling budget: default 50 runs in 24 hours; configurable from 1 to 500.
- Team size: one to five specialists; routing evaluates all 16 catalogue roles before filtering active agents.
- Retries: three total attempts; retryable provider/network responses use bounded exponential backoff. Permanent errors fail immediately; exhausted retryable work becomes dead_letter.
- Timeout: default provider timeout 90 seconds; queue lease is four minutes.
- Input bounds: task 8–20,000 characters; single-agent context at most 50,000 serialized characters; sequential-team context at most 35,000 characters to reserve handoff space; 8 nesting levels and 100 items per array.
- Secret safeguards: credential-like context keys, common API/private-key patterns in task text and context string values are rejected.
- Provider response bound: response body capped at 1 MB before JSON parsing; invalid or oversized responses are rejected.
- Tool boundary: no function calling or tool definitions are sent to the provider. Specialists return text analysis/recommendations/drafts only; they cannot edit repository files, deploy, publish, purchase or mutate production systems.
- Audit: activation, deactivation, queued work, completion, retry, failure and cancellation are recorded in activity_logs.
- Graceful shutdown: HTTP intake is closed, the active worker tick is drained and the database pool is then closed.

## Data protection

Tasks and context are sent to the configured external model provider. Do not submit customer secrets, credentials, personal data, regulated material or confidential source content unless the provider and data processing terms have been approved for that data classification. The approval flag is an operator acknowledgement; it is not a legal compliance certification.

## Build and verification

From the repository root:

    npm ci
    npm run build
    npm run typecheck
    npm test
    docker compose config --quiet
    docker compose build

Artifact Hub bootstraps the schemas and specialist manifests through its existing initDb transaction. After deployment, authenticate and call GET /api/agents. Activate only the specialists approved for the provider and data classification. Then use POST /api/workforce/runs and poll GET /api/workforce/runs/:id until the parent is succeeded, failed or cancelled.

## Completion boundary

Implemented in this phase: 16 Distinguished role manifests, persistent registry, deterministic capability routing, explicit enable/disable controls, secure text-only provider adapter, durable single-agent queue, sequential multi-specialist team orchestration, predecessor-result handoff, bounded retries, per-user quotas, audit logging, cancellation, graceful drain and tests.

Not implemented in this phase: repository/browser/tool execution, sandboxed tool plugins, direct external publishing, automatic approval of side effects, a fully permission-scoped tool runtime, vector-store ingestion/retrieval, provider-specific model routing/finetuning, human review UI for AI outputs, and production EXE/APK delivery. Those need separate contracts, credentials, threat review and release gates. The workforce is executable for bounded text inference only when the operator explicitly configures and enables the provider.
